package io.danmakugraft.overlaylab;

import java.io.*;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.StandardCopyOption;
import java.text.Normalizer;
import java.util.*;
import java.util.regex.Pattern;
import java.util.zip.*;

/** Pure Java model and bounded, atomic storage. Only the library worker touches these files. */
class Shelf {
    static final int MAX_EPISODES=250, MAX_ROWS=150000, MAX_CHARS=5000000, MAX_SEC=360000;
    static final int MAX_SHOW=120, MAX_TITLE=180, MAX_LINE=400;
    static final class Limit extends IOException {
        Limit(String message){super(message);}
    }
    static final class Line {
        final long at;
        final String text;
        final int color,mode;
        Line(long t,String s,int c){this(t,s,c,1);}
        Line(long t,String s,int c,int m){at=t;text=s;color=c|0xff000000;mode=m==0?1:m;}
        @Override public boolean equals(Object item){
            if(!(item instanceof Line))return false;
            Line b=(Line)item;return b.at==at&&color==b.color&&mode==b.mode&&text.equals(b.text);
        }
        @Override public int hashCode(){return Objects.hash(at,color,mode,text);}
    }
    static final class Episode {
        final String id;
        String name="本地弹幕",show="",title="";
        final ArrayList<Line> rows=new ArrayList<>();
        volatile double resumeSec;
        // Absent and explicit zero carry different meanings on repeated imports.
        long importedMs=-1;
        Episode(){this(UUID.randomUUID().toString());}
        Episode(String key){id=key;}
        void receive(double seconds){
            if(seconds>=0&&seconds<=MAX_SEC){
                importedMs=Math.round(seconds*1000);
                resumeSec=importedMs/1000d;
            }
        }
        boolean same(Episode other){
            return name.equals(other.name)&&show.equals(other.show)&&title.equals(other.title)&&rows.equals(other.rows);
        }
    }

    static final class Merge {
        final ArrayList<Episode> list;
        int added,updated,duplicate;
        Episode single;
        Merge(List<Episode> stored,List<Episode> incoming)throws IOException{
            list=new ArrayList<>(stored);
            for(Episode item:incoming){
                int index=0;
                while(index<list.size()&&!item.same(list.get(index)))index++;
                if(index==list.size()){
                    list.add(item);added++;
                }else{
                    Episode old=list.get(index);
                    if(item.importedMs>=0&&item.importedMs!=old.importedMs){
                        // Publish a fresh episode only after the transaction succeeds.
                        list.set(index,item);updated++;
                    }else duplicate++;
                }
                if(incoming.size()==1)single=list.get(index);
            }
            validate(list);
        }
    }
    /** Position keys belong to one imported copy. Deleted/re-imported files never inherit stale progress. */
    static Episode applyPositions(List<Episode> list,Map<String,?> marks){
        Episode current=null;
        for(Episode ep:list){
            if(ep.id.equals(marks.get("selected")))current=ep;
            Object value=marks.get(ep.id);
            if(value instanceof Long){
                long position=(Long)value;
                if(position>=0&&position<=MAX_SEC*1000L)ep.resumeSec=position/1000d;
            }
        }
        return current;
    }
    private static void validate(List<Episode> list)throws IOException{
        if(list.size()>MAX_EPISODES)throw new Limit("本机最多保存 250 集，请先移除部分弹幕");
        int count=0,chars=0;
        for(Episode ep:list){
            if(ep.name.isEmpty()||ep.name.length()>MAX_SHOW+MAX_TITLE+2||ep.rows.isEmpty()
                    ||ep.show.length()>MAX_SHOW||ep.title.length()>MAX_TITLE)throw new IOException();
            if((count+=ep.rows.size())>MAX_ROWS)throw new Limit("弹幕库超过 15 万条，请先移除部分弹幕");
            long prev=-1;
            for(Line line:ep.rows){
                if(line.at<0||line.at>MAX_SEC*1000L||line.at<prev||line.text.isEmpty()||line.text.length()>MAX_LINE)
                    throw new IOException();
                prev=line.at;
                if((chars+=line.text.length())>MAX_CHARS)throw new Limit("弹幕库超过 500 万字，请先移除部分弹幕");
            }
        }
    }

    private static final Pattern ZEROES=Pattern.compile("(?<![0-9])0+(?=[0-9])");
    private static final Pattern SPACES=Pattern.compile("[\\s\\p{Z}]+");
    private static final Pattern NUMBER=Pattern.compile("[0-9]+");
    static String normalized(String text){
        String s=Normalizer.normalize(text,Normalizer.Form.NFKC).toLowerCase(Locale.ROOT);
        return ZEROES.matcher(SPACES.matcher(s).replaceAll("")).replaceAll("");
    }
    static boolean matches(Episode ep,String query){
        if(query.trim().isEmpty())return true;
        String title=normalized(ep.name);
        for(String part:SPACES.split(query.trim())){
            String term=normalized(part);
            if(NUMBER.matcher(term).matches()){
                java.util.regex.Matcher nums=NUMBER.matcher(title);
                boolean found=false;
                while(nums.find())if(term.equals(nums.group())){found=true;break;}
                if(!found)return false;
            }else if(!title.contains(term))return false;
        }
        return true;
    }

    static boolean canShift(Episode ep,long delay){
        if(ep==null||ep.rows.isEmpty()||delay < -600000||delay>600000)return false;
        long end=ep.rows.get(ep.rows.size()-1).at+delay;
        return end>=0&&end<=MAX_SEC*1000L;
    }
    // Write only the public handoff fields. Keep internal IDs and all app settings private.
    static void exportRelay(OutputStream out,Episode ep,double resumeSec)throws IOException{
        exportRelay(out,ep,resumeSec,0);
    }
    static void exportRelay(OutputStream out,Episode ep,double resumeSec,long delay)throws IOException{
        if(!canShift(ep,delay)||!Double.isFinite(resumeSec)||resumeSec<0||resumeSec>MAX_SEC)throw new IOException("无效的接力进度");
        validate(Collections.singletonList(ep));
        Writer w=new BufferedWriter(new OutputStreamWriter(out,StandardCharsets.UTF_8));
        w.write("{\"format\":\"danmaku-graft/1\",\"entries\":[{\"show\":");
        quote(w,ep.show);w.write(",\"title\":");quote(w,ep.title.isEmpty()?ep.name:ep.title);
        w.write(",\"resumeSec\":"+Double.toString(Math.round(resumeSec*1000)/1000d)+",\"rows\":[");
        boolean comma=false;
        for(Line row:ep.rows){
            if(row.at+delay<0)continue;
            if(comma)w.write(',');
            w.write('[');w.write(Double.toString((row.at+delay)/1000d));w.write(',');
            quote(w,row.text);
            w.write(","+(row.color&0xffffff)+","+row.mode+"]");comma=true;
        }
        w.write("]}]}");w.flush();
    }
    private static void quote(Writer w,String text)throws IOException{
        w.write('"');int start=0;
        for(int i=0;i<text.length();i++){
            char c=text.charAt(i);
            if(Character.isHighSurrogate(c)&&i+1<text.length()&&Character.isLowSurrogate(text.charAt(i+1))){i++;continue;}
            if(c!='"'&&c!='\\'&&c>=0x20&&c!=0x2028&&c!=0x2029&&!Character.isSurrogate(c))continue;
            w.write(text,start,i-start);
            if(c=='"'||c=='\\'){w.write('\\');w.write(c);}
            else{
                w.write("\\u");
                for(int shift=12;shift>=0;shift-=4)w.write(Character.forDigit((c>>shift)&15,16));
            }
            start=i+1;
        }
        w.write(text,start,text.length()-start);w.write('"');
    }
    private static final int MAGIC=0x44475331; // DGS1
    private static File file(File dir){return new File(dir,"shelf.dgs");}
    static void save(File dir,List<Episode> list)throws IOException{
        validate(list);
        File pending=new File(dir,"shelf.tmp");
        try{
            try(FileOutputStream raw=new FileOutputStream(pending)){
                CRC32 crc=new CRC32();
                DataOutputStream out=new DataOutputStream(new CheckedOutputStream(new BufferedOutputStream(raw),crc));
                out.writeInt(MAGIC);out.writeInt(list.size());
                for(Episode ep:list){
                    out.writeUTF(ep.id);out.writeUTF(ep.name);out.writeUTF(ep.show);out.writeUTF(ep.title);
                    out.writeLong(ep.importedMs);out.writeInt(ep.rows.size());
                    for(Line line:ep.rows){
                        out.writeLong(line.at);out.writeInt(line.color);out.writeInt(line.mode);out.writeUTF(line.text);
                    }
                }
                out.writeLong(crc.getValue());out.flush();raw.getFD().sync();
            }
            // Both paths live in the same app-private directory. Never truncate the old file.
            Files.move(pending.toPath(),file(dir).toPath(),StandardCopyOption.ATOMIC_MOVE,StandardCopyOption.REPLACE_EXISTING);
        }finally{pending.delete();}
    }
    static ArrayList<Episode> load(File dir)throws IOException{
        ArrayList<Episode> list=new ArrayList<>();
        File source=file(dir);
        if(!source.exists())return list;
        CRC32 crc=new CRC32();
        try(DataInputStream in=new DataInputStream(new CheckedInputStream(new BufferedInputStream(new FileInputStream(source)),crc))){
            if(in.readInt()!=MAGIC)throw new IOException();
            int n=in.readInt(),total=0,chars=0;
            if(n<0||n>MAX_EPISODES)throw new IOException();
            Set<String> ids=new HashSet<>();
            for(int i=0;i<n;i++){
                String id=in.readUTF();
                if(id.length()!=36||!ids.add(id))throw new IOException();
                Episode ep=new Episode(id);ep.name=in.readUTF();ep.show=in.readUTF();ep.title=in.readUTF();
                long imported=in.readLong();
                if(imported < -1||imported>MAX_SEC*1000L)throw new IOException();
                if(imported>=0)ep.receive(imported/1000d);
                int size=in.readInt();
                if(size<=0||size>MAX_ROWS-total)throw new IOException();
                total+=size;
                for(int j=0;j<size;j++){
                    long at=in.readLong();int color=in.readInt(),mode=in.readInt();String text=in.readUTF();
                    if((chars+=text.length())>MAX_CHARS)throw new IOException();
                    ep.rows.add(new Line(at,text,color,mode));
                }
                list.add(ep);
            }
            if(crc.getValue()!=in.readLong()||in.read()!=-1)throw new IOException();
        }
        validate(list);return list;
    }
}
