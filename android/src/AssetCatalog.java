package org.rezelos.story;

import android.content.res.AssetManager;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.*;
import org.json.*;

/** Bundled offline defaults or a verified signed snapshot. Never read from the game directory. */
final class AssetCatalog {
    final long[] length=new long[2];
    final String[] hash=new String[2], parts=new String[2];
    final String id,url,sha;
    final long size;
    final byte[] inventory;

    static AssetCatalog bundled(AssetManager assets) {
        try(InputStream in=assets.open("app/asset-packs.json");
            ByteArrayOutputStream out=new ByteArrayOutputStream()) {
            byte[] buf=new byte[8192];
            for(int n;(n=in.read(buf))!=-1;) out.write(buf,0,n);
            return new AssetCatalog(out.toByteArray());
        } catch(Exception e){throw new IllegalStateException("Invalid bundled pack catalog",e);}
    }
    private static void require(boolean ok) throws IOException {
        if(!ok) throw new IOException("Invalid asset pack manifest");
    }
    private static String source(JSONObject pack,JSONArray row) throws Exception {
        String prefix=pack.getString("url"),name=row.getString(0);
        require(prefix.matches("https://[^\\s?#]+/") && name.matches("[a-zA-Z0-9_-][a-zA-Z0-9_.-]+")
            && row.getLong(1)>0 && row.getString(2).matches("[a-f0-9]{64}"));
        return prefix+name;
    }
    AssetCatalog(byte[] bytes) throws Exception {
        JSONObject data=new JSONObject(new String(bytes,StandardCharsets.UTF_8));
        JSONObject base=data.getJSONObject("base"),hd=data.getJSONObject("hd");
        JSONArray volumes=base.getJSONArray("parts");
        require(volumes.length()==2);
        for(int i=0;i<2;i++) {
            JSONArray row=volumes.getJSONArray(i);
            parts[i]=source(base,row);
            length[i]=row.getLong(1);
            hash[i]=row.getString(2);
        }
        id=hd.getString("id");
        JSONArray archive=hd.getJSONArray("archive");
        url=source(hd,archive);
        sha=archive.getString(2);
        size=archive.getLong(1);
        StringBuilder tsv=new StringBuilder();
        Set<String> names=new HashSet<>();
        JSONArray files=hd.getJSONArray("files");
        require(id.matches("[a-zA-Z0-9_.-]+") && files.length()>1 && files.length()<=4096);
        for(int i=0;i<files.length();i++) {
            JSONArray row=files.getJSONArray(i);
            String name=row.getString(0),digest=row.getString(2);
            long n=row.getLong(1);
            require(name.matches("movie-hd/(index\\.json|adv_movie_[A-Za-z0-9_-]+\\.mp4)")
                && names.add(name) && n>0 && digest.matches("[a-f0-9]{64}"));
            tsv.append(n).append('\t').append(digest).append('\t').append(name).append('\n');
        }
        require(names.contains("movie-hd/index.json"));
        inventory=tsv.toString().getBytes(StandardCharsets.UTF_8);
    }
    String label(){return String.format(Locale.US,"%s · %.2f GB",id,size/1e9);}
    boolean current(File root) {
        File marker=new File(root,Installer.HD+"/.hd-sha256");
        try {
            return marker.length()==64 && Arrays.equals(Files.readAllBytes(marker.toPath()),sha.getBytes(StandardCharsets.US_ASCII));
        } catch(IOException e){return false;}
    }
}
