package io.danmakugraft.overlaylab;
import android.graphics.*;
import android.os.SystemClock;
import android.text.*;
import android.view.View;
import android.content.*;
import java.util.*;

final class Ribbon extends View {
    final Track track;
    final Ui u;
    final TextPaint p=new TextPaint(Paint.ANTI_ALIAS_FLAG);
    Look look;
    boolean muted;
    static final String[] demo={"这段好精彩！","暂停时看看我会不会停","刚刚那一幕太好笑了","试试拖动进度条","下个镜头见","横屏也能看弹幕"};
    static final class Item {
        String text;int color,lane;long time;float width;
    }
    final ArrayList<Item> pool=new ArrayList<>();
    Lanes lanes;
    int cursor;
    long last=-1, windowMs, nextOffer;
    Local.Episode active;
    Ribbon(Context ctx,Track track){
        super(ctx);this.track=track;u=new Ui(ctx);look=new Look(ctx);
        p.setTypeface(Typeface.DEFAULT_BOLD);p.setStrokeJoin(Paint.Join.ROUND);
    }
    void reset(){lanes=null;invalidate();}
    // Switch the clock and its rows together, even if Home changed the library between frames.
    void select(Local.Episode episode){active=episode;reset();}
    @Override protected void onSizeChanged(int w,int h,int ow,int oh){reset();}
    void init(){
        p.setTextSize(u.dp(look.size()));
        float speed=Math.max(u.dp(68),getWidth()/look.duration())/1000f;
        int n=(int)((getHeight()*look.portion()-u.dp(14))/u.dp(look.size()+12));
        lanes=new Lanes(Math.min(10,Math.max(n,1)),speed,u.dp(24));
        windowMs=(long)(getWidth()*2.3f/speed)+2;
    }
    void offer(long t,String text,int color){
        if(pool.size()>64)return;
        // Keep the full comment in the library. Only limit text sent to the renderer.
        if(text.length()>90&&text.codePointCount(0,text.length())>90)
            text=text.substring(0,text.offsetByCodePoints(0,90));
        String s=TextUtils.ellipsize(text,p,getWidth()*1.28f,TextUtils.TruncateAt.END).toString();
        float width=p.measureText(s);
        int lane=lanes.schedule(t,width);
        if(lane<0)return;
        Item a=new Item();a.text=s;a.color=color;a.width=width;a.time=t;a.lane=lane;pool.add(a);
    }
    void seek(long now){
        pool.clear();lanes.clear();nextOffer=-1;
        long from=Math.max(0,now-windowMs);
        if(active==null){cursor=(int)(from/2000);return;}
        int lo=0,hi=active.rows.size();
        while(lo<hi){int mid=(lo+hi)>>>1;if(active.rows.get(mid).at<from)lo=mid+1;else hi=mid;}
        cursor=lo;
    }
    @Override protected void onDraw(Canvas c){
        if(muted||getWidth()==0)return;
        long now=track.now(SystemClock.elapsedRealtime())-track.delay;
        if(lanes==null||now<last||now-last>900){
            if(lanes==null)init();
            seek(now);
        }
        last=now;
        if(active==null){
            while(cursor*2000L<=now){
                int n=cursor++;
                offer(n*2000L,Track.time(n*2000L)+"   "+demo[n%demo.length],n%3==0?0xff89ffe2:Color.WHITE);
            }
        }else{
            while(cursor<active.rows.size()){
                Local.Line line=active.rows.get(cursor);
                if(line.at>now)break;
                cursor++;
                if(line.at<nextOffer)continue;
                offer(line.at,line.text,line.color);
                nextOffer=line.at+45;
            }
        }
        int size=look.size();
        for(int i=pool.size()-1;i>=0;i--){
            Item a=pool.get(i);
            float x=getWidth()-(now-a.time)*lanes.pxPerMs;
            if(x+a.width<0){pool.remove(i);continue;}
            float y=u.dp(14+size+a.lane*(size+12));
            p.setStyle(Paint.Style.STROKE);p.setStrokeWidth(u.dp(3));
            p.setColor(Color.BLACK);p.setAlpha((int)(220*look.opacity()));
            c.drawText(a.text,x,y,p);
            p.setStyle(Paint.Style.FILL);p.setColor(a.color);p.setAlpha((int)(255*look.opacity()));
            c.drawText(a.text,x,y,p);
        }
        if(track.running){
            long wait=0;
            if(pool.isEmpty()){
                long next=active==null?cursor*2000L:cursor<active.rows.size()?active.rows.get(cursor).at:Long.MAX_VALUE;
                wait=Math.min(1000,(long)((next-now)/track.speed));
            }
            postInvalidateDelayed(Math.max(30,wait));
        }
    }
}
