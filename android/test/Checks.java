package io.danmakugraft.overlaylab;
import java.awt.*;
import java.awt.image.*;

public class Checks {
    static int tests;
    static void eq(long a,long b){
        if(a!=b)throw new AssertionError("received "+a+" expected "+b);
        tests++;
    }
    static byte[] draw(String text,int size,int style,int w,int h){
        BufferedImage img=new BufferedImage(w,h,BufferedImage.TYPE_INT_RGB);
        Graphics2D g=img.createGraphics();
        g.setRenderingHint(RenderingHints.KEY_TEXT_ANTIALIASING,RenderingHints.VALUE_TEXT_ANTIALIAS_ON);
        g.setFont(new Font("Arial",style,size));g.setColor(Color.white);g.drawString(text,3,h-8);g.dispose();
        byte[] out=new byte[w*h];
        for(int y=0;y<h;y++)for(int x=0;x<w;x++)out[y*w+x]=(byte)img.getRGB(x,y);
        return out;
    }
    public static void main(String[] args){
        eq(Track.parse("01:02:03"),3723000);eq(Track.parse("23:16"),1396000);
        eq(Track.parse("1396"),1396000);eq(Track.parse("1：03"),63000);
        for(String s:new String[]{"","21:60","2:","-1","3:07:89","1:1:1:1","x"})eq(Track.parse(s),-1);
        Track t=new Track();t.manual(0,true,100);eq(t.now(2100),2000);
        t.manual(t.now(2100),false,2100);eq(t.now(4100),2000);
        t.follow(8000,4000,true,1.5f,90000,5000);eq(t.now(6000),11000);
        t.follow(17000,7000,false,1,90000,7100);eq(t.now(9800),17000);
        t.follow(65000,10000,true,2,90000,10000);eq(t.now(12000),69000);eq(t.now(23000),90000);
        t.follow(15000,0,true,1,90000,30000);eq(t.now(31000),16000);
        t.manual(5000,true,40000);eq(t.now(41000),6000);
        if(!Track.time(3723000).equals("1:02:03"))throw new AssertionError();
        System.out.println(tests+" playback/time checks passed");
        int before=tests;
        eq(Track.resumeMs(1.2345),1235);eq(Track.resumeMs(91.078),91078);
        eq(Track.resumeMs(-0.2),0);eq(Track.resumeMs(Double.NaN),0);
        eq(Track.resumeMs(Double.POSITIVE_INFINITY),0);eq(Track.resumeMs(360001),0);
        Track session=new Track();
        session.follow(5000,2000,true,1.75f,40000,2000);
        session.follow(6750,3000,false,0,40000,3000);
        session.follow(6750,3000,false,1,40000,3200);
        session.align(20300,session.running,3500);
        eq(session.now(4500),20300);eq(session.running?1:0,0);
        session.undo();eq(session.now(4600),6750);eq(session.auto?1:0,1);
        session.control(true,session.manualRate,5000);
        eq(session.now(6000),8500);
        session.align(50000,true,6000);
        eq(session.now(7000),51750);
        session.control(false,session.manualRate,7000);
        session.undo();eq(session.now(9000),10250);eq(session.running?1:0,0);
        session.control(true,1.5f,9000);
        session.align(60000,true,10000);session.control(true,2,11000);
        session.undo();eq(session.now(12000),15250);eq(session.canUndo()?1:0,0);
        session.shift(-500);session.shift(-500);session.undo();eq(session.delay,-500);
        session.shift(0);eq(session.delay,0);session.undo();eq(session.delay,-500);
        session.shift(601000);eq(session.delay,600000);session.shift(500);
        session.undo();eq(session.delay,-500);eq(session.now(12500),16250);
        session.align(83000,true,13000);session.beginEpisode(14000);session.undo();
        eq(session.now(18000),0);eq(session.delay,0);eq(session.auto?1:0,0);
        session.control(true,session.manualRate,18000);eq(session.now(18500),1000);
        session.follow(0,18000,true,Float.NaN,0,18000);eq(session.now(18500),1000);
        session.follow(2000,20000,true,1.5f,10000,20000);
        session.shift(500);session.align(89000,true,21000);
        session.undo();eq(session.now(22000),5000);eq(session.now(30000),10000);
        eq(session.auto?1:0,1);eq(session.delay,500);
        session.beginEpisode(31000);session.align(Track.resumeMs(42.412),true,31500);
        eq(session.now(32500),43912);session.undo();eq(session.now(33500),0);
        eq(session.running?1:0,0);eq(session.canUndo()?1:0,0);
        System.out.println((tests-before)+" handoff, calibration, undo and rate checks passed");
        before=tests;
        eq(Track.rank(false,false,false,false),-1);
        eq(Track.rank(false,true,false,false),4);
        eq(Track.rank(true,false,false,false),2);
        eq(Track.rank(true,true,false,true),-1);
        eq(Track.rank(false,false,true,true),5);
        t.follow(5000,2000,true,1.5f,80000,2000);
        t.takeOver(3000,true);eq(t.now(4000),8000);
        t.takeOver(4000,false);eq(t.now(5000),8000);
        Lanes lanes=new Lanes(2,.125f,24);
        eq(lanes.schedule(0,276),0);eq(lanes.schedule(0,76),1);
        eq(lanes.schedule(799,30),-1);eq(lanes.schedule(800,300),1);
        eq(lanes.schedule(2399,180),-1);eq(lanes.schedule(2400,180),0);
        lanes.clear();eq(lanes.schedule(4,10),0);
        java.util.Random rand=new java.util.Random(13);
        int accepted=0;
        for(int count=1;count<=10;count++){
            long[] ends=new long[count];long at=0;
            Lanes flow=new Lanes(count,.125f,24);
            for(int i=0;i<10000;i++){
                at+=rand.nextInt(350);int len=12+rand.nextInt(1200);
                int index=flow.schedule(at,len);
                if(index<0)continue;
                if(ends[index]>at)throw new AssertionError("overlap");
                ends[index]=at+8*(len+24);accepted++;
            }
        }
        if(accepted==0)throw new AssertionError();
        System.out.println((tests-before)+" session and lane checks, "+accepted+" comments scheduled without overlap out of 100000 dense candidates");
        Digits d=new Digits();
        for(int style=0;style<2;style++)for(int n=0;n<10;n++)d.train(n,draw(""+n,52,style,64,72),64,72);
        int passed=0, cases=0;
        for(int style=0;style<2;style++)for(int size:new int[]{19,26,36,46})for(String s:new String[]{"00:00","23:16","01:07:48","15:32","59:59"}){
            long v=d.find(draw(s+" / 01:42:09",size,style,640,260),640,260);
            if(v==Track.parse(s))passed++;else System.out.println("miss: "+style+" "+size+" "+s+" -> "+v);
            cases++;
        }
        eq(d.find(draw("Hello",32,0,640,260),640,260),-1);
        eq(d.find(new byte[640*260],640,260),-1);
        System.out.println("Synthetic OCR: "+passed+" / "+cases+"; two negative controls passed");
        if(passed!=cases)throw new AssertionError();
    }
}
