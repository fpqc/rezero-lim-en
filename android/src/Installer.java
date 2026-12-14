package org.rezelos.story;

import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.security.*;
import java.util.*;
import java.util.zip.*;
import org.apache.commons.compress.archivers.sevenz.SevenZArchiveEntry;
import org.apache.commons.compress.archivers.sevenz.SevenZFile;

/** One writer at a time. Only paths in the APK's trusted inventory may be created. */
final class Installer {
    static final String BASE = "japanese-v1.2";
    static final String HD = "movie-hd";
    AssetCatalog catalog;
    boolean legacyFull;
    interface Progress { void report(String label, long bytes, long total); }
    interface Source { InputStream open(String name) throws IOException; }
    final File root, stage, archive;
    final Progress ui;
    final Source inventory;
    volatile boolean cancelled;
    private final byte[] buffer = new byte[131072];
    private final MessageDigest digest;
    private final Map<String, Entry> files = new HashMap<>();
    private final Map<String,Entry> base=new HashMap<>();
    private Pack pack;
    private long baseSize, hdSize, baseDone, hdDone, last;
    private int baseLeft, baseCount, hdLeft, hdCount;

    Installer(File root, Source inventory, Progress ui) throws Exception {
        this.root = root;
        this.inventory = inventory;
        this.ui = ui;
        stage = new File(root, "installing");
        archive = new File(root, "rezelos.7z");
        digest = MessageDigest.getInstance("SHA-256");
    }

    static class Entry {
        final long size;
        final byte[] sha = new byte[32];
        Entry(String size, String hex) {
            this.size = Long.parseLong(size);
            for (int i=0; i<32; i++) sha[i]=(byte)Integer.parseInt(hex.substring(i*2,i*2+2),16);
        }
    }

    static boolean ready(File root) {return new File(root,Pack.NAME).isFile() || loose(root);}
    static boolean loose(File root) { return new File(root, BASE+"/data/index.json").isFile(); }
    static boolean hd(File root) { return new File(root, HD+"/index.json").isFile(); }

    void check() throws IOException {
        if (cancelled) throw new InterruptedIOException("Installation cancelled.");
    }

    private void report(String label, long bytes, long total) throws IOException {
        check();
        long now = System.nanoTime();
        if (bytes==0 || bytes==total || now-last>150000000L) {
            last=now;
            ui.report(label, bytes, total);
        }
    }

    private void load(String file, boolean movies) throws IOException {
        try (BufferedReader in = new BufferedReader(new InputStreamReader(inventory.open(file), StandardCharsets.UTF_8))) {
            String row;
            while ((row=in.readLine())!=null) {
                int a=row.indexOf('\t'), b=row.indexOf('\t',a+1);
                Entry e=new Entry(row.substring(0,a),row.substring(a+1,b));
                String path=row.substring(b+1);
                if (path.startsWith("/") || path.contains("..") || path.contains("\\") ||
                    path.startsWith(HD+"/")!=movies || files.put(path,e)!=null)
                    throw new IOException("Invalid built-in inventory.");
                if (movies) { hdLeft++; hdSize+=e.size; }
                else { base.put(path,e); baseLeft++; baseSize+=e.size; }
            }
        }
        hdCount=hdLeft;
        baseCount=baseLeft;
    }

    static void remove(File path) throws IOException {
        if (!path.exists()) return;
        File[] children=path.isDirectory()?path.listFiles():null;
        if (children!=null) for (File child:children) remove(child);
        if (!path.delete()) throw new IOException("Cannot clear incomplete installation.");
    }

    private void space(long need) throws IOException {
        if (root.getUsableSpace() < need+150000000L)
            throw new IOException("Free at least "+((need+249999999L)/100000000L/10.0)+" GB of internal storage and retry.");
    }

    // The original split volumes are the two consecutive byte ranges of one 7z file.
    private void download() throws IOException {
        long[] LENGTH=catalog.length;
        String[] HASH=catalog.hash;
        long total=LENGTH[0]+LENGTH[1];
        if (archive.length()>total) remove(archive);
        space(baseSize+total-archive.length());
        long start=0;
        try (RandomAccessFile dest=new RandomAccessFile(archive,"rw")) {
            for (int part=0; part<2; part++) {
                String label="Downloading Japanese assets · "+(part+1)+" of 2";
                long received=Math.min(LENGTH[part], dest.length()-start);
                if (received<LENGTH[part]) {
                    report(label,start+received,total);
                    HttpURLConnection conn=(HttpURLConnection)new URL(catalog.parts[part]).openConnection();
                    conn.setConnectTimeout(20000);
                    conn.setReadTimeout(30000);
                    conn.setRequestProperty("Accept-Encoding","identity");
                    if (received>0) conn.setRequestProperty("Range","bytes="+received+"-");
                    try {
                        int code=conn.getResponseCode();
                        if (code==200) received=0;
                        else if (code!=206 || !String.valueOf(conn.getHeaderField("Content-Range")).startsWith("bytes "+received+"-"))
                            throw new IOException("Download failed (HTTP "+code+"). Retry or choose a local archive.");
                        dest.setLength(start+received);
                        dest.seek(start+received);
                        try (InputStream in=new BufferedInputStream(conn.getInputStream())) {
                            while (received<LENGTH[part]) {
                                check();
                                int n=in.read(buffer,0,(int)Math.min(buffer.length,LENGTH[part]-received));
                                if (n<0) throw new EOFException("Download interrupted. Retry to resume.");
                                dest.write(buffer,0,n);
                                received+=n;
                                report(label,start+received,total);
                            }
                        }
                    } finally {conn.disconnect();}
                }
                dest.seek(start);
                digest.reset();
                long read=0;
                while (read<LENGTH[part]) {
                    report("Checking download · "+(part+1)+" of 2",read,LENGTH[part]);
                    int n=dest.read(buffer,0,(int)Math.min(buffer.length,LENGTH[part]-read));
                    if(n<0)throw new EOFException("Incomplete download.");
                    digest.update(buffer,0,n);
                    read+=n;
                }
                if (!Arrays.equals(digest.digest(),new Entry("0",HASH[part]).sha)) {
                    dest.setLength(start);
                    throw new IOException("Download checksum failed. Retry to replace the damaged volume.");
                }
                start+=LENGTH[part];
            }
        }
    }

    interface Reader { int read(byte[] data, int offset, int count) throws IOException; }

    private void unpack(String path, Reader src, boolean existing) throws IOException {
        Entry spec=files.remove(path);
        if (spec==null) throw new IOException("Unexpected or repeated file in archive: "+path);
        boolean movie=path.startsWith(HD+"/");
        boolean write=movie;
        if(!movie && !existing) pack.begin(path);
        if (movie && hdLeft==hdCount) space(hdSize);
        File output=new File(stage,movie?path:BASE+"/"+path);
        if (write) output.getParentFile().mkdirs();
        digest.reset();
        long remaining=spec.size;
        try (OutputStream out=write?new FileOutputStream(output):null) {
            while (remaining>0) {
                int n=src.read(buffer,0,(int)Math.min(buffer.length,remaining));
                if (n<=0) throw new EOFException("Incomplete file: "+path);
                if (write) out.write(buffer,0,n);
                else if (!existing) pack.append(buffer,n);
                digest.update(buffer,0,n);
                remaining-=n;
                if (movie) report("Installing HD movies",hdDone+=n,hdSize);
                else report(existing?"Verifying game files":"Installing game files",baseDone+=n,baseSize);
            }
        }
        if (src.read(buffer,0,1)!=-1 || !Arrays.equals(spec.sha,digest.digest()))
            throw new IOException("Asset verification failed: "+path);
        if(!movie && !existing) pack.end();
        if (movie) hdLeft--; else baseLeft--;
    }

    private void fromRelease() throws IOException {
        download();
        report("Opening Japanese release",0,baseSize);
        try (SevenZFile z=SevenZFile.builder().setFile(archive).get()) {
            SevenZArchiveEntry item;
            while ((item=z.getNextEntry())!=null) {
                check();
                String path=item.getName().replace('\\','/');
                if (!item.isDirectory() && path.startsWith("viewer/public/"))
                    unpack(path.substring(14),z::read,false);
            }
        }
    }

    private void fromZip(InputStream stream,boolean existing) throws IOException {
        if (!existing) space(baseSize);
        try (ZipInputStream zip=new ZipInputStream(new BufferedInputStream(stream,262144))) {
            ZipEntry entry;
            while ((entry=zip.getNextEntry())!=null) {
                check();
                String key=entry.getName();
                if (entry.isDirectory()) throw new IOException("Choose the mobile assets ZIP.");
                // The shareable ZIP also carries the standalone installer and help text.
                // Neither file is extracted, installed, or executed by this importer.
                if (key.equals("ReZERO-LIM-Archive.apk") || key.equals("Rezelos-Stories.apk") || key.equals("INSTALL.txt")) {
                    if (entry.getMethod()!=ZipEntry.STORED || entry.getSize()<0 || entry.getSize()>32000000)
                        throw new IOException("Invalid installer attachment.");
                    zip.closeEntry();
                    continue;
                }
                // The original offline full ZIP puts the base first, then the
                // legacy movies. Keep its own pinned inventory for that import.
                if (key.startsWith(HD+"/") && hdLeft==hdCount && baseLeft==0 &&
                    !hd(root) && entry.getSize()>0 && files.containsKey(key) &&
                    entry.getSize()!=files.get(key).size) {
                    files.keySet().removeIf(k->k.startsWith(HD+"/"));
                    hdCount=hdLeft=0;
                    hdSize=0;
                    load("legacy-hd.tsv",true);
                    legacyFull=true;
                }
                unpack(key,zip::read,existing);
            }
        }
    }

    ZipFile openPack() throws IOException {
        load("base.tsv",false);
        return Pack.open(new File(root,Pack.NAME),base);
    }

    private void publish() throws IOException {
        report("Checking game pack",0,0);
        pack.finish(base);
        pack.close();pack=null;
        check();
        if(!new File(stage,Pack.NAME).renameTo(new File(root,Pack.NAME)))
            throw new IOException("Could not finish the base installation.");
    }

    interface Activate { void use(ZipFile verified) throws IOException; }

    void convert(Activate activate) throws IOException {
        remove(stage);
        load("base.tsv",false);
        space(baseSize);
        if(!stage.mkdirs()) throw new IOException("Could not create staging folder.");
        try {
            pack=new Pack(new File(stage,Pack.NAME));
            for(String key:base.keySet()) {
                check();
                try(InputStream in=new FileInputStream(new File(root,BASE+"/"+key))){
                    unpack(key,in::read,false);
                }
            }
            publish();
            activate.use(Pack.open(new File(root,Pack.NAME),base));
            deleteLoose();
        } finally { discard(); }
    }

    void reclaim() throws IOException {
        try(ZipFile zip=openPack()){
            // Recheck every packed asset before retiring any originals.
            for(String key:base.keySet()) {
                check();
                try(InputStream in=zip.getInputStream(zip.getEntry(key))){
                    unpack(key,in::read,true);
                }
            }
        }
        deleteLoose();
    }

    private void deleteLoose() throws IOException {
        int done=0;
        // Keep the marker until the end, so interrupted cleanup is retryable.
        List<String> keys=new ArrayList<>(base.keySet());
        keys.remove("data/index.json");
        keys.add("data/index.json");
        File directory=new File(root,BASE);
        Set<File> checked=new HashSet<>();
        Set<File> parents=new HashSet<>();
        for(String key:keys){
            report("Removing old game files",done++,base.size());
            File old=new File(directory,key);
            if(!old.isFile()) continue;
            for(File p=old;!p.equals(root);p=p.getParentFile()){
                if(checked.contains(p)) break;
                if(java.nio.file.Files.isSymbolicLink(p.toPath()))
                    throw new IOException("Unexpected link in "+key);
                if(p!=old){checked.add(p);parents.add(p);}
            }
            digest.reset();
            try(InputStream in=new FileInputStream(old)){
                int n;
                while((n=in.read(buffer))!=-1) digest.update(buffer,0,n);
            }
            if(Arrays.equals(base.get(key).sha,digest.digest()) && !old.delete())
                throw new IOException("Could not remove "+key);
        }
        List<File> dirs=new ArrayList<>(parents);
        Collections.sort(dirs,(a,b)->b.getPath().length()-a.getPath().length());
        for(File dir:dirs) if(dir.isDirectory()) dir.delete(); // empty only
        if(new File(directory,"data/index.json").exists())
            throw new IOException("Pack installed. Modified original files were kept.");
    }

    private void discard() throws IOException {
        try { if(pack!=null) pack.close(); }
        finally {remove(stage);}
    }

    void install(InputStream zip) throws IOException {
        boolean existing=ready(root);
        report("Checking storage",0,0);
        remove(stage);
        load("base.tsv",false);
        if (zip!=null) load("hd.tsv",true);
        try {
            if(!existing) {
                if(!stage.mkdirs()) throw new IOException("Could not create staging folder.");
                pack=new Pack(new File(stage,Pack.NAME));
            }
            if (zip==null) {
                if (existing) throw new IOException("Japanese assets are installed.");
                fromRelease();
            } else fromZip(zip,existing);
            if (baseLeft!=0 && !(existing && baseLeft==baseCount && hdLeft==0))
                throw new IOException("Missing game files. Choose the complete mobile ZIP.");
            if (hdLeft!=hdCount && hdLeft!=0)
                throw new IOException("Incomplete HD movie pack. Choose the complete mobile ZIP.");
            if (existing && hdLeft==hdCount) throw new IOException("This archive contains no HD movies.");
            check();
            if(!existing) publish();
            if (hdLeft==0 && hdCount>0) {
                File next=new File(stage,HD), live=new File(root,HD), previous=new File(root,"hd-previous");
                try (FileOutputStream marker=new FileOutputStream(new File(next,".hd-sha256"))) {
                    marker.write((legacyFull?"legacy":catalog.sha).getBytes(StandardCharsets.US_ASCII));
                }
                check();
                remove(previous);
                if(live.exists() && !live.renameTo(previous)) throw new IOException("Could not move existing movies.");
                if(!next.renameTo(live)) {
                    previous.renameTo(live);
                    throw new IOException("Could not finish installing HD movies.");
                }
                try {remove(previous);} catch(IOException ignored) {}
            }
            archive.delete();
            ui.report("Installation complete",1,1);
        } finally { discard(); }
    }
}
