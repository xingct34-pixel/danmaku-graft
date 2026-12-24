package io.danmakugraft.overlaylab;

import java.util.Locale;

final class Track {
    boolean auto = true;
    long base, stamp, duration, delay;
    float speed = 1, manualRate = 1;
    boolean running;
    String source = "等待媒体会话", title = "";
    private Track beforeAlignment;
    private Long beforeDelay;
    long now(long elapsed) {
        long t = base + (running ? Math.round(Math.max(0L, elapsed-stamp)*(double)speed) : 0L);
        return Math.max(0L, duration>0 ? Math.min(duration,t) : t);
    }
    void manual(long t, boolean play, long elapsed) {
        base = Math.max(0,t); stamp=elapsed; auto=false; duration=0;
        running=play; speed=manualRate; source="手动校准"; title="";
    }
    void takeOver(long elapsed, boolean play) {
        manual(now(elapsed),play,elapsed);
    }
    void control(boolean play,float rate,long elapsed){
        // Mirror explicit pause/rate changes on the old clock. Undo shouldn't undo a pause.
        if(beforeAlignment!=null)beforeAlignment.control(play,rate,elapsed);
        if(validRate(rate))manualRate=rate;
        takeOver(elapsed,play);
    }
    static long resumeMs(double seconds){
        return Double.isFinite(seconds)&&seconds>0&&seconds<=360000 ? Math.round(seconds*1000) : 0;
    }
    void beginEpisode(long elapsed){
        forgetUndo();delay=0;manual(0,false,elapsed);
    }
    void copyFrom(Track t){
        base=t.base;stamp=t.stamp;duration=t.duration;delay=t.delay;
        speed=t.speed;manualRate=t.manualRate;auto=t.auto;running=t.running;
        source=t.source;title=t.title;
    }
    void align(long position,boolean play,long elapsed){
        beforeDelay=null;
        beforeAlignment=new Track();beforeAlignment.copyFrom(this);
        manual(position,play,elapsed);
    }
    void shift(long ms){
        long next=ms==0 ? 0 : Math.max(-600000,Math.min(600000,delay+ms));
        if(next==delay)return;
        beforeAlignment=null;beforeDelay=delay;delay=next;
    }
    void forgetUndo(){beforeAlignment=null;beforeDelay=null;}
    boolean canUndo(){return beforeAlignment!=null||beforeDelay!=null;}
    boolean canUndoAlignment(){return beforeAlignment!=null;}
    void undo(){
        if(beforeAlignment!=null)copyFrom(beforeAlignment);
        else if(beforeDelay!=null)delay=beforeDelay;
        forgetUndo();
    }
    // Never attach to a previously paused app by default. An explicit choice can follow pauses.
    static int rank(boolean playing, boolean current, boolean selected, boolean locked) {
        if(locked)return selected ? 5 : -1;
        if(current)return 4;
        return playing ? 2 : -1;
    }
    void follow(long t, long when, boolean play, float rate, long total, long elapsed) {
        auto=true; running=play; duration=total; base=Math.max(0,t);
        stamp=when>0 && when<=elapsed ? when : elapsed;
        // Paused and buffering states frequently report 0 or 1 regardless of playback speed.
        if(play && validRate(rate))manualRate=rate;
        speed=manualRate;
    }
    static boolean validRate(float rate){return Float.isFinite(rate)&&rate>0&&rate<=16;}
    static String time(long ms) {
        long s=Math.max(0,ms)/1000;
        return (s<3600?"":s/3600+":")+String.format(Locale.ROOT,"%02d:%02d",s/60%60,s%60);
    }
    static long parse(String raw) {
        String[] a=raw.trim().replace('：',':').split(":",-1);
        if(a.length>3) return -1;
        long s=0;
        for(int i=0;i<a.length;i++){
            if(!a[i].matches("[0-9]{1,6}")) return -1;
            int n=Integer.parseInt(a[i]);
            if(i>0 && n>59) return -1;
            s=s*60+n;
        }
        return s<=360000 ? s*1000 : -1;
    }
}
