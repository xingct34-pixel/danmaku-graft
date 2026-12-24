package io.danmakugraft.overlaylab;

import android.content.Intent;
import android.graphics.*;
import android.hardware.display.*;
import android.media.*;
import android.media.projection.*;
import android.os.*;
import java.nio.ByteBuffer;

final class Grab {
    final Floating app;
    MediaProjection projection; ImageReader reader; VirtualDisplay vd;
    final Handler h=new Handler(Looper.getMainLooper());
    boolean finished;
    Grab(Floating app){this.app=app;}
    void begin(int code,Intent data){
        projection=app.getSystemService(MediaProjectionManager.class).getMediaProjection(code,data);
        projection.registerCallback(new MediaProjection.Callback(){
            @Override public void onStop(){if(!finished && app.grab==Grab.this)app.finishScan(-1,"共享已停止");}
        },h);
        h.postDelayed(this::capture,2900);
        h.postDelayed(()->{if(app.grab==this)app.finishScan(-1,"未取得画面，请手动对齐");},7200);
    }
    void capture(){
        if(app.grab!=this)return;
        try{
            int width=app.width(),height=app.height();
            if(Build.VERSION.SDK_INT>=30){
                Rect b=app.wm.getMaximumWindowMetrics().getBounds();width=b.width();height=b.height();
            }
            float f=Math.min(1f,1800f/Math.max(width,height));
            int w=(int)(width*f), ht=(int)(height*f);
            reader=ImageReader.newInstance(w,ht,PixelFormat.RGBA_8888,2);
            reader.setOnImageAvailableListener(this::frame,h);
            vd=projection.createVirtualDisplay("Time",w,ht,app.getResources().getDisplayMetrics().densityDpi,
                DisplayManager.VIRTUAL_DISPLAY_FLAG_AUTO_MIRROR,reader.getSurface(),null,h);
        }catch(Exception e){app.finishScan(-1,"系统未允许读取画面");}
    }
    void frame(ImageReader source){
        if(finished||app.grab!=this)return;
        try{
            final int w,ht;final byte[] gray;
            try(Image im=source.acquireLatestImage()){
                if(im==null)return;
                app.readAt=SystemClock.elapsedRealtime();
                Image.Plane plane=im.getPlanes()[0];ByteBuffer b=plane.getBuffer();
                int step=plane.getPixelStride(),stride=plane.getRowStride();
                w=im.getWidth();ht=im.getHeight();gray=new byte[w*ht];
                for(int y=0;y<ht;y++){
                    for(int x=0;x<w;x++){
                        int p=y*stride+x*step;
                        gray[y*w+x]=(byte)Math.min(b.get(p)&255,Math.min(b.get(p+1)&255,b.get(p+2)&255));
                    }
                }
            }
            release();
            new Thread(()->{
                long result=-1;
                try{
                    Digits d=new Digits();
                    Paint paint=new Paint(Paint.ANTI_ALIAS_FLAG);paint.setTextSize(52);
                    Bitmap bitmap=Bitmap.createBitmap(64,72,Bitmap.Config.ARGB_8888);
                    Canvas c=new Canvas(bitmap);paint.setColor(Color.WHITE);
                    for(Typeface face:new Typeface[]{Typeface.DEFAULT,Typeface.DEFAULT_BOLD,Typeface.create("sans-serif-condensed",0)}){
                        paint.setTypeface(face);
                        for(int i=0;i<=9;i++){
                            bitmap.eraseColor(0);c.drawText(""+i,6,58,paint);
                            byte[] glyph=new byte[64*72];
                            for(int y=0;y<72;y++)for(int x=0;x<64;x++)glyph[y*64+x]=(byte)Color.alpha(bitmap.getPixel(x,y));
                            d.train(i,glyph,64,72);
                        }
                    }
                    bitmap.recycle();
                    result=d.find(gray,w,ht);
                }catch(RuntimeException ignored){}
                long at=result;
                app.h.post(()->{if(app.grab==this)app.finishScan(at,"没读到清晰时间，请输入进度");});
            },"time-reader").start();
        }catch(Exception e){app.finishScan(-1,"读取失败，请手动输入");}
    }
    void release(){
        if(finished)return;finished=true;
        h.removeCallbacksAndMessages(null);
        if(vd!=null)vd.release();
        if(reader!=null)reader.close();
        if(projection!=null)projection.stop();
    }
}
