package io.danmakugraft.overlaylab;

import java.io.*;
import java.nio.file.*;
import java.util.*;
import static io.danmakugraft.overlaylab.Shelf.*;

/** javac -encoding UTF-8 -d build/check src/Shelf.java test/ShelfChecks.java */
public final class ShelfChecks {
    static int passed;
    interface Operation {void run()throws IOException;}
    static void ok(boolean condition){
        if(!condition)throw new AssertionError("check "+(passed+1));passed++;
    }
    static void rejects(Operation job){
        try{job.run();throw new AssertionError("accepted invalid shelf");}
        catch(IOException expected){passed++;}
    }
    static Episode episode(String name){
        Episode ep=new Episode();ep.name=name;
        ep.rows.add(new Line(0,"开始 👋",0xffffff));
        ep.rows.add(new Line(2222,"第二条",0x8044ff));return ep;
    }
    static Episode large(String name,int size,String text){
        Episode ep=new Episode();ep.name=name;
        ep.rows.addAll(Collections.nCopies(size,new Line(0,text,0xffffff)));return ep;
    }
    public static void main(String[] args)throws IOException{
        Path tmp=Files.createTempDirectory("shelf-check-");File dir=tmp.toFile();
        Path file=tmp.resolve("shelf.dgs"),part=tmp.resolve("shelf.tmp");
        try{
            ok(load(dir).isEmpty());
            Episode first=episode("夜行 ABC  第０３集"),second=episode("第13集");
            ok(matches(first,"夜行 3"));ok(matches(first,"abc　第3集"));
            ok(!matches(second,"3"));ok(!matches(first,"夜行 13"));ok(matches(second,"13"));
            ok(first.resumeSec==0);
            for(double bad:new double[]{Double.NaN,Double.POSITIVE_INFINITY,-1,360001}){
                first.receive(bad);ok(first.resumeSec==0&&first.importedMs==-1);
            }
            first.receive(123.452);ok(first.importedMs==123452);
            List<Episode> old=Collections.singletonList(first);
            Merge same=new Merge(old,Arrays.asList(episode(first.name),second,episode(second.name)));
            ok(same.list.size()==2&&same.added==1&&same.duplicate==2);
            ok(same.list.get(0)==first&&old.size()==1);
            save(dir,same.list);
            List<Episode> copy=load(dir);
            Episode restored=copy.get(0);
            ok(copy.size()==2&&restored!=first&&restored.same(first));
            ok(restored.resumeSec==123.452&&restored.id.equals(first.id));
            Map<String,Object> positions=new HashMap<>();
            positions.put("selected",first.id);positions.put(first.id,205003L);
            ok(applyPositions(copy,positions)==restored&&restored.resumeSec==205.003);
            Episode repeated=episode(first.name);repeated.receive(123.452);
            Merge again=new Merge(copy,Collections.singletonList(repeated));
            ok(again.duplicate==1&&again.single==restored&&again.single.resumeSec==205.003);
            Episode relay=episode(first.name);relay.receive(321.567);
            Merge refreshed=new Merge(copy,Collections.singletonList(relay));
            ok(refreshed.updated==1&&refreshed.single==relay&&copy.get(0)==restored);
            ok(applyPositions(refreshed.list,positions)==null&&relay.resumeSec==321.567);
            positions.put(first.id,0L);applyPositions(copy,positions);ok(restored.resumeSec==0);
            positions.put(first.id,Long.MAX_VALUE);applyPositions(copy,positions);ok(restored.resumeSec==0);
            Episode other=episode(first.name);other.rows.add(new Line(5000,"不同版本",0));
            ok(new Merge(copy,Collections.singletonList(other)).added==1);

            ArrayList<Episode> full=new ArrayList<>();
            for(int i=0;i<MAX_EPISODES;i++)full.add(episode("第"+i+"集"));
            rejects(()->new Merge(full,old));ok(full.size()==MAX_EPISODES);
            rejects(()->new Merge(old,Collections.singletonList(large("行数",MAX_ROWS,"短"))));
            rejects(()->new Merge(old,Collections.singletonList(large("字数",100000,String.join("",Collections.nCopies(51,"字"))))));
            rejects(()->save(dir,Collections.singletonList(new Episode())));
            ok(load(dir).size()==2);
            // A failed write must not truncate the previous snapshot.
            Files.createDirectory(part);
            rejects(()->save(dir,old));ok(load(dir).size()==2);
            save(dir,old);ok(load(dir).size()==1);
            byte[] bytes=Files.readAllBytes(file);
            Files.write(file,Arrays.copyOf(bytes,bytes.length-1));rejects(()->load(dir));
            bytes[bytes.length-10]^=1;Files.write(file,bytes);rejects(()->load(dir));
            Episode travel=episode("漫游");
            travel.show="周末 \"新\" 片场";travel.title="第三集 👋";
            String special="反斜线\\ 换行\n"+String.join("",Collections.nCopies(120,"好"));
            travel.rows.add(new Line(6543,special,0x00ff00,5));
            save(dir,Collections.singletonList(travel));
            Episode back=load(dir).get(0);
            ok(back.same(travel));
            ByteArrayOutputStream json=new ByteArrayOutputStream();
            exportRelay(json,back,123.456);
            String raw=json.toString("UTF-8");
            ok(raw.contains("\"resumeSec\":123.456")&&raw.contains("第三集 👋"));
            ok(raw.contains("周末 \\\"新\\\" 片场")&&raw.contains("反斜线\\\\ 换行\\u000a"));
            ok(raw.contains("[6.543,")&&raw.contains(",65280,5]")&&!raw.contains(back.id));
            rejects(()->exportRelay(json,back,Double.NaN));
            json.reset();exportRelay(json,back,6.5,-500);
            ok(json.toString("UTF-8").contains("\"rows\":[[1.722,"));
            ok(json.toString("UTF-8").contains("\"resumeSec\":6.5"));
            ok(!canShift(back,-6544)&&canShift(back,-6543));
            rejects(()->exportRelay(json,back,6.5,-7000));
            save(dir,Collections.emptyList());ok(load(dir).isEmpty());
            ok(!Files.exists(part));
            System.out.println(passed+" offline library and resume checks passed");
        }finally{
            Files.deleteIfExists(part);Files.deleteIfExists(file);Files.deleteIfExists(tmp);
        }
    }
}
