package org.rezelos.story;

import android.content.res.AssetManager;
import android.util.Base64;
import android.util.Log;
import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.StandardCopyOption;
import java.security.*;
import java.security.spec.X509EncodedKeySpec;
import java.util.*;
import java.util.concurrent.Executors;
import java.util.zip.GZIPInputStream;
import org.json.*;

/** Signed, immutable viewer snapshots. No update request runs on the UI thread. */
final class Hotfix {
    private static final String CHANNEL="hotfix-v106";
    private static final String FEED="https://raw.githubusercontent.com/fpqc/rezero-lim-en/refs/heads/"+CHANNEL+"/";
    private static final int LIMIT=8*1024*1024;
    private static final java.util.concurrent.ExecutorService WORK=Executors.newSingleThreadExecutor();
    private final AssetManager assets;
    private final File dir;
    private final Map<String,byte[]> overlay=new HashMap<>();
    private boolean started,trial,checked,repair;
    private int high;

    Hotfix(AssetManager assets,File root) {
        this.assets=assets;
        dir=new File(root,CHANNEL);
    }

    private static byte[] read(InputStream in,int max) throws IOException {
        try(InputStream source=in; ByteArrayOutputStream out=new ByteArrayOutputStream()){
            byte[] buf=new byte[16384];
            for(int n;(n=source.read(buf))!=-1;){
                if(out.size()+n>max) throw new IOException("Oversized hotfix");
                out.write(buf,0,n);
            }
            return out.toByteArray();
        }
    }

    private static byte[] download(String name,int max) throws IOException {
        HttpURLConnection c=(HttpURLConnection)new URL(FEED+name).openConnection();
        try {
            c.setConnectTimeout(10000);
            c.setReadTimeout(20000);
            c.setInstanceFollowRedirects(false);
            c.setUseCaches(false);
            c.setRequestProperty("Accept-Encoding","identity");
            if(c.getResponseCode()!=200) throw new IOException("Hotfix HTTP "+c.getResponseCode());
            return read(c.getInputStream(),max);
        } finally {c.disconnect();}
    }

    private static final class Entry {
        final String name,sha;
        final int size;
        Entry(JSONArray row) throws JSONException {
            name=row.getString(0); sha=row.getString(1); size=row.getInt(2);
        }
        boolean valid(byte[] bytes) throws Exception {
            if(bytes.length!=size) return false;
            byte[] digest=MessageDigest.getInstance("SHA-256").digest(bytes);
            for(int i=0;i<digest.length;i++)
                if((digest[i]&255)!=Integer.parseInt(sha.substring(2*i,2*i+2),16)) return false;
            return true;
        }
    }

    private final class Manifest {
        final int revision;
        final List<Entry> files=new ArrayList<>();
        Manifest(byte[] bytes) throws Exception {
            int end=0;
            while(end<bytes.length && bytes[end]!='\n') end++;
            if(end==bytes.length) throw new IOException("Missing signature");
            String pem=new String(read(assets.open("hotfix.pem"),4096),StandardCharsets.US_ASCII)
                .replace("-----BEGIN PUBLIC KEY-----","").replace("-----END PUBLIC KEY-----","");
            Signature check=Signature.getInstance("SHA256withRSA");
            check.initVerify(KeyFactory.getInstance("RSA").generatePublic(
                new X509EncodedKeySpec(Base64.decode(pem,Base64.DEFAULT))));
            check.update(bytes,end+1,bytes.length-end-1);
            if(!check.verify(Base64.decode(bytes,0,end,Base64.DEFAULT))) throw new IOException("Invalid signature");
            JSONObject m=new JSONObject(new String(bytes,end+1,bytes.length-end-1,StandardCharsets.UTF_8));
            revision=m.getInt("revision");
            JSONArray rows=m.getJSONArray("files");
            if(!CHANNEL.equals(m.getString("channel")) || revision<1 || rows.length()>256)
                throw new IOException("Invalid revision");
            Set<String> names=new HashSet<>();
            int total=0;
            for(int i=0;i<rows.length();i++){
                Entry e=new Entry(rows.getJSONArray(i));
                if(!e.name.matches("index\\.html|assets/[a-zA-Z0-9_-]+\\.(js|css)|locale-en/((meta|story)/)?[a-zA-Z0-9_-]+\\.json|(game-captions-en|asset-packs)\\.json")
                    || !names.add(e.name) || !e.sha.matches("[a-f0-9]{64}") ||
                    e.size<1 || e.size>LIMIT || (total+=e.size)>64*1024*1024)
                    throw new IOException("Invalid viewer file");
                files.add(e);
            }
            if(!names.contains("index.html")) throw new IOException("Missing viewer entry");
        }
    }

    private Manifest load(String name) {
        try {return new Manifest(read(new FileInputStream(new File(dir,name)),65536));}
        catch(Exception ignored){return null;}
    }

    // Return only verified overrides. Bundled files need no second copy.
    private byte[] local(Entry e) throws Exception {
        File f=new File(dir,e.sha);
        if(f.isFile() && f.length()==e.size){
            byte[] data=read(new FileInputStream(f),e.size);
            if(e.valid(data)) return data;
        }
        try {
            if(e.valid(read(assets.open("app/"+e.name),e.size))) return null;
        } catch(IOException ignored){}
        throw new IOException("Missing or corrupt "+e.name);
    }

    private void move(String from,String to) throws IOException {
        Files.move(new File(dir,from).toPath(),new File(dir,to).toPath(),
            StandardCopyOption.ATOMIC_MOVE,StandardCopyOption.REPLACE_EXISTING);
    }
    private void save(String name,byte[] data) throws IOException {
        dir.mkdirs();
        try(FileOutputStream out=new FileOutputStream(new File(dir,"incoming"))){
            out.write(data);
            out.getFD().sync();
        }
        move("incoming",name);
    }

    // Called by the WebView resource thread before serving index.html.
    synchronized byte[] get(String name) {
        if(!started){
            started=true;
            Manifest active=load("active"),pending=load("pending"),failed=load("trial");
            high=Math.max(active==null?0:active.revision,failed==null?0:failed.revision);
            for(Manifest m:new Manifest[]{pending,active}){
                if(m==null || (m==pending && m.revision<=high)) continue;
                try {
                    for(Entry e:m.files){
                        byte[] data=local(e);
                        if(data!=null) overlay.put(e.name,data);
                    }
                    if(m==pending){
                        move("pending","trial");
                        trial=true;
                        high=m.revision;
                    }
                    Log.i("Rezelos",CHANNEL+" revision "+m.revision);
                    break;
                } catch(Exception e){
                    if(m==active && high==m.revision) repair=true;
                    overlay.clear();
                    Log.w("Rezelos","Skipping hotfix",e);
                }
            }
        }
        return overlay.get(name);
    }

    synchronized void ready(Runnable onUpdate) {
        if(checked || !started) return;
        checked=true;
        WORK.execute(()->{
            try {
                if(trial){
                    move("trial","active");
                    Set<String> keep=new HashSet<>();
                    for(Entry e:load("active").files) keep.add(e.sha);
                    File[] cache=dir.listFiles();
                    if(cache!=null) for(File f:cache)
                        if(f.getName().matches("[a-f0-9]{64}") && !keep.contains(f.getName())) f.delete();
                }
                byte[] bytes=download("manifest.bin",65536);
                Manifest m=new Manifest(bytes);
                if(m.revision<high || (m.revision==high && !repair)) return;
                // Skip the prompt when the installed viewer already matches.
                Map<String,byte[]> remaining=new HashMap<>(overlay);
                boolean changed=false;
                for(Entry e:m.files){
                    byte[] current=remaining.remove(e.name);
                    try {
                        byte[] cached=local(e);
                        if(current==null ? cached!=null : !e.valid(current)) changed=true;
                        continue;
                    } catch(IOException missing){}
                    changed=true;
                    byte[] compressed=download(e.sha+".gz",LIMIT+65536);
                    byte[] data=read(new GZIPInputStream(new ByteArrayInputStream(compressed)),e.size);
                    if(!e.valid(data)) throw new IOException("Corrupt download");
                    save(e.sha,data);
                }
                if(m.revision>high) save("pending",bytes);
                Log.i("Rezelos",CHANNEL+" staged "+m.revision);
                if(changed || !remaining.isEmpty()) onUpdate.run();
            } catch(Exception e){Log.i("Rezelos","Hotfix check skipped: "+e);}
        });
    }
}
