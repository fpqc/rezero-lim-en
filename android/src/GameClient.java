package org.rezelos.story;

import android.net.Uri;
import android.webkit.*;
import android.content.res.AssetManager;
import java.io.*;
import java.net.URLConnection;
import java.util.*;
import java.util.zip.*;

/** Serve the packaged engine and verified private files without opening a socket. */
final class GameClient extends WebViewClient {
    static final String ORIGIN="https://appassets.androidplatform.net";
    static final String HOME=ORIGIN+"/?portrait=1";
    private final AssetManager assets;
    private final File root;
    final Hotfix updates;
    private volatile ZipFile pack;
    private boolean checked;
    private final boolean packedAtLaunch;

    boolean packed(){return pack!=null;}
    synchronized void activate(ZipFile verified) throws IOException {
        if(closed){verified.close();throw new IOException("Reopen the game to finish conversion.");}
        checked=true;
        pack=verified;
    }
    private boolean closed;
    synchronized void close(){
        checked=closed=true;
        if(pack!=null) try {pack.close();} catch(IOException ignored){}
        pack=null;
    }
    // WebView calls this on its resource threads. Never index on the UI thread.
    private synchronized ZipFile library(){
        if(!checked && packedAtLaunch){
            checked=true;
            try {
                pack=new Installer(root,name->assets.open(name),(label,n,total)->{}).openPack();
            } catch(Exception e){android.util.Log.e("Rezelos","Opening pack",e);}
        }
        return pack;
    }

    GameClient(AssetManager assets, File root) {
        this.assets=assets;
        this.root=root;
        updates=new Hotfix(assets,root);
        packedAtLaunch=new File(root,Pack.NAME).isFile();
    }

    @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
        // Permit the language switch to reload only the packaged entry page.
        return !req.isForMainFrame() || !HOME.equals(req.getUrl().toString());
    }

    private WebResourceResponse missing() {
        return new WebResourceResponse("text/plain","utf-8",404,"Not found",
            Collections.emptyMap(),new ByteArrayInputStream(new byte[0]));
    }

    static String mime(String path) {
        if (path.endsWith(".js") || path.endsWith(".mjs")) return "application/javascript";
        if (path.endsWith(".json")) return "application/json";
        if (path.endsWith(".css")) return "text/css";
        if (path.endsWith(".html")) return "text/html";
        if (path.endsWith(".ogg")) return "audio/ogg";
        if (path.endsWith(".mp4")) return "video/mp4";
        if (path.endsWith(".webm")) return "video/webm";
        if (path.endsWith(".fnt")) return "text/xml";
        String m=URLConnection.guessContentTypeFromName(path);
        return m==null?"application/octet-stream":m;
    }

    @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest req) {
        Uri uri=req.getUrl();
        if (!req.getMethod().equals("GET") || !uri.toString().startsWith(ORIGIN+"/")) return missing();
        String path=uri.getPath().substring(1);
        if (path.isEmpty()) path="index.html";
        if (path.contains("..") || path.contains("\\") || path.startsWith("/") || path.indexOf(0)>=0) return missing();
        String content=mime(path);
        try {
            if (path.equals("index.html") || path.startsWith("assets/") ||
                path.startsWith("locale-en/") || path.equals("game-captions-en.json")) {
                byte[] override=updates.get(path);
                InputStream data=override==null?assets.open("app/"+path):new ByteArrayInputStream(override);
                return new WebResourceResponse(content,null,200,"OK",
                    Collections.singletonMap("Cache-Control","no-store"),data);
            }
            File file=new File(path.startsWith("movie-hd/")?root:new File(root,Installer.BASE),path);
            ZipFile zip=path.startsWith("movie-hd/")?null:library();
            ZipEntry entry=zip==null?null:zip.getEntry(path);
            if (entry==null && !file.isFile()) return missing();
            long size=entry==null?file.length():entry.getSize(),start=0,end=size-1;
            String range=req.getRequestHeaders().get("Range");
            Map<String,String> headers=new HashMap<>();
            headers.put("Accept-Ranges","bytes");
            boolean partial=range!=null && range.matches("bytes=[0-9]+-[0-9]*");
            if (partial) {
                int dash=range.indexOf('-');
                start=Long.parseLong(range.substring(6,dash));
                if (dash+1<range.length()) end=Math.min(end,Long.parseLong(range.substring(dash+1)));
                if (start>end) return missing();
                headers.put("Content-Range","bytes "+start+"-"+end+"/"+size);
            }
            headers.put("Content-Length",Long.toString(end-start+1));
            InputStream in=entry==null?new FileInputStream(file):zip.getInputStream(entry);
            if(start>0) {
                if(in instanceof FileInputStream) ((FileInputStream)in).getChannel().position(start);
                else {
                    long left=start;
                    while(left>0){
                        long n=in.skip(left);
                        if(n<=0){in.close();return missing();}
                        left-=n;
                    }
                }
            }
            InputStream stream=in;
            if(end+1<size) stream=new BufferedInputStream(in) {
                long left=Long.parseLong(headers.get("Content-Length"));
                @Override public int read(byte[] b,int off,int len) throws IOException {
                    if(left<=0) return -1;
                    int n=super.read(b,off,(int)Math.min(left,len));
                    if(n>0) left-=n;
                    return n;
                }
                @Override public int read() throws IOException {return left-- > 0?super.read():-1;}
            };
            return new WebResourceResponse(content,null,partial?206:200,partial?"Partial Content":"OK",headers,stream);
        } catch (IOException | IllegalArgumentException e) { return missing(); }
    }
}
