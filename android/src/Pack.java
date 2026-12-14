package org.rezelos.story;

import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.zip.*;

// Same ZIP64 profile as desktop/pack.cjs. v1.2 fits classic offsets, so we
// can also populate the legacy end record for older Android ZIP readers.
final class Pack implements Closeable {
    static final String NAME=Installer.BASE+".zip";
    private final File file;
    private final FileOutputStream raw;
    private final BufferedOutputStream out;
    private final ByteArrayOutputStream index=new ByteArrayOutputStream(6000000);
    private final CRC32 crc=new CRC32();
    private final Deflater deflater=new Deflater(3,true);
    private final byte[] compressed=new byte[65536];
    private long pos,start,data,size;
    private int count,method;
    private byte[] name;
    Pack(File file) throws IOException {
        this.file=file;
        raw=new FileOutputStream(file);
        out=new BufferedOutputStream(raw,524288);
    }
    private static void put(OutputStream stream,long value,int n) throws IOException {
        for(int i=0;i<n;i++){stream.write((int)value);value>>>=8;}
        if(value!=0) throw new IOException("Archive exceeds v1.2 pack limits.");
    }
    private void header(OutputStream stream) throws IOException {
        put(stream,20,2);put(stream,0x808,2);put(stream,method,2);
        put(stream,0,2);put(stream,33,2);
    }
    void begin(String path) throws IOException {
        method=path.endsWith(".json")?8:0;
        name=path.getBytes(StandardCharsets.UTF_8);
        start=pos;
        crc.reset();size=0;
        put(out,0x04034b50,4);header(out);put(out,0,8);put(out,0,4);
        put(out,name.length,2);put(out,0,2);out.write(name);
        pos+=30+name.length;
        data=pos;
    }
    private void drain() throws IOException {
        int n=deflater.deflate(compressed);
        out.write(compressed,0,n);
        pos+=n;
    }
    void append(byte[] bytes,int n) throws IOException {
        crc.update(bytes,0,n);size+=n;
        if(method==0){out.write(bytes,0,n);pos+=n;}
        else {
            deflater.setInput(bytes,0,n);
            while(!deflater.needsInput()) drain();
        }
    }
    private void stats(OutputStream stream) throws IOException {
        put(stream,crc.getValue(),4);put(stream,pos-data,4);put(stream,size,4);
    }
    void end() throws IOException {
        if(method!=0){
            deflater.finish();
            while(!deflater.finished()) drain();
            deflater.reset();
        }
        put(out,0x08074b50,4);stats(out);
        put(index,0x02014b50,4);put(index,45,2);header(index);stats(index);
        put(index,name.length,2);put(index,0,8);put(index,0,4);put(index,start,4);
        index.write(name);
        pos+=16;count++;
    }
    void finish(Map<String,Installer.Entry> inventory) throws IOException {
        index.writeTo(out);
        put(out,0x06064b50,4);put(out,44,8);put(out,45,2);put(out,45,2);put(out,0,8);
        put(out,count,8);put(out,count,8);put(out,index.size(),8);put(out,pos,8);
        put(out,0x07064b50,4);put(out,0,4);put(out,pos+index.size(),8);put(out,1,4);
        put(out,0x06054b50,4);put(out,0,4);put(out,count,2);put(out,count,2);
        put(out,index.size(),4);put(out,pos,4);put(out,0,2);
        out.flush();raw.getFD().sync();
        try(ZipFile zip=open(file,inventory)) {
            if(zip.size()!=count) throw new IOException("Missing game files.");
        }
    }
    static ZipFile open(File file,Map<String,Installer.Entry> inventory) throws IOException {
        ZipFile zip=new ZipFile(file);
        try {
            if(zip.size()!=inventory.size()) throw new IOException("Wrong game pack entry count.");
            for(Map.Entry<String,Installer.Entry> spec:inventory.entrySet()){
                String path=spec.getKey();
                ZipEntry entry=zip.getEntry(path);
                if(entry==null || entry.getSize()!=spec.getValue().size ||
                    entry.getMethod()!=(path.endsWith(".json")?8:0))
                    throw new IOException("Invalid game pack index: "+path);
            }
            return zip;
        } catch(IOException|RuntimeException e){zip.close();throw e;}
    }
    @Override public void close() throws IOException {deflater.end();out.close();}
}
