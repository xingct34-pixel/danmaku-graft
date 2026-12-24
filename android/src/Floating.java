package io.danmakugraft.overlaylab;

import android.app.*;
import android.content.*;
import android.content.pm.ServiceInfo;
import android.content.res.Configuration;
import android.graphics.*;
import android.media.MediaMetadata;
import android.media.session.*;
import android.media.session.MediaController;
import android.os.*;
import android.provider.Settings;
import android.text.*;
import android.view.*;
import android.view.inputmethod.InputMethodManager;
import android.widget.*;
import java.util.*;

public final class Floating extends Service {
    static volatile String summary,mode="",progress="00:00";
    // Home snapshots a position on the main thread before exporting on its worker.
    private static Local.Episode activeEpisode;
    private static Track activeTrack;
    static long positionMs(Local.Episode ep){
        if(ep==null)return 0;
        if(ep==activeEpisode&&ep==Local.chosen&&activeTrack!=null)
            return Math.min(Local.MAX_SEC*1000L,activeTrack.now(SystemClock.elapsedRealtime()));
        return Track.resumeMs(ep.resumeSec);
    }
    static long delayMs(Local.Episode ep){
        return ep!=null&&ep==activeEpisode&&ep==Local.chosen&&activeTrack!=null?activeTrack.delay:0;
    }
    final SharedPreferences.OnSharedPreferenceChangeListener prefsChanged=(p,k)->appearance(k);
    void appearance(String key){
        if(ribbon!=null && key!=null && key.startsWith("choice")){
            ribbon.look=new Look(this);ribbon.reset();
        }
        if("dark".equals(key)){u=new Ui(this);closePanel();}
    }
    final Runnable dim=()->dimBall();
    void dimBall(){if(ball!=null)ball.animate().alpha(.50f).setDuration(340).start();}
    void wake(){
        h.removeCallbacks(dim);ball.animate().cancel();ball.setAlpha(1f);
        h.postDelayed(dim,3300);
    }
    static final String CHANNEL="floating.v1";
    static final int BASE=1073741824; // FOREGROUND_SERVICE_TYPE_SPECIAL_USE
    final Handler h=new Handler(Looper.getMainLooper());
    final Track track=new Track();
    WindowManager wm; Ui u; Ribbon ribbon; TextView ball,clock,note,play,toggle,rate;
    WindowManager.LayoutParams bubble;
    LinearLayout panel; ScrollView scroll; EditText field; Notification notification;
    boolean active,linked,previous;
    String reason="";
    MediaSession.Token pinned,current,undoPinned,undoCurrent;
    LinearLayout syncBox,lookBox,episodeBox,sourceBox;
    TextView syncTab,lookTab,episodeTab,offset,source,undo,resume;
    long lastSample=-1,lastSave,entryMs;
    boolean awaiting,undoAwaiting,undoLinked;
    Local.Episode seen;
    long episodeGeneration,scanGeneration=-1;
    MediaSessionManager manager;
    Grab grab;
    long reading=-1,readAt;
    float fracX=1f,fracY=0.65f;
    long now(){return SystemClock.elapsedRealtime();}
    public IBinder onBind(Intent i){return null;}
    @Override public void onCreate(){
        super.onCreate();u=new Ui(this);wm=getSystemService(WindowManager.class);
        u.pref.registerOnSharedPreferenceChangeListener(prefsChanged);
        fracX=u.pref.getFloat("edge",1f);fracY=u.pref.getFloat("ballY",.62f);
        manager=getSystemService(MediaSessionManager.class);
        NotificationManager nm=getSystemService(NotificationManager.class);
        nm.createNotificationChannel(new NotificationChannel(CHANNEL,"悬浮弹幕",NotificationManager.IMPORTANCE_LOW));
        PendingIntent open=PendingIntent.getActivity(this,0,new Intent(this,Home.class),PendingIntent.FLAG_IMMUTABLE);
        PendingIntent stop=PendingIntent.getService(this,1,new Intent(this,Floating.class).setAction("stop"),PendingIntent.FLAG_IMMUTABLE);
        notification=new Notification.Builder(this,CHANNEL).setSmallIcon(R.drawable.status)
          .setContentTitle("弹幕嫁接正在运行").setContentText("点「弹」校准时间，或在这里停止")
          .setOngoing(true).setContentIntent(open).addAction(new Notification.Action.Builder(
              android.graphics.drawable.Icon.createWithResource(this,R.drawable.status),"停止",stop).build()).build();
    }
    void foreground(boolean screen){
        if(Build.VERSION.SDK_INT>=29)startForeground(7,notification,(Build.VERSION.SDK_INT>=34?BASE:0)|(screen?ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION:0));
        else startForeground(7,notification);
    }
    @Override public int onStartCommand(Intent i,int flags,int id){
        if(i==null||"stop".equals(i.getAction())||!Settings.canDrawOverlays(this)){
            stopSelf();return START_NOT_STICKY;
        }
        boolean scan="capture".equals(i.getAction());
        if(scan&&!active){stopSelf();return START_NOT_STICKY;}
        if(scan&&(scanGeneration!=episodeGeneration||seen!=Local.chosen)){
            u.tell("已换集，请重新读时间");return START_NOT_STICKY;
        }
        try{
            foreground(scan||grab!=null);
            if(!active){
                startOverlay();active=true;tick.run();
                u.tell(awaiting?"点「弹」选择接力进度或从头开始":"切回视频，点「弹」校准或停止");
            }
            if(scan && grab==null) {
                closePanel();
                ribbon.setVisibility(View.INVISIBLE);ball.setVisibility(View.INVISIBLE);
                grab=new Grab(this);
                grab.begin(i.getIntExtra("code",0),i.getParcelableExtra("consent"));
            }else if(!scan && grab==null){
                ball.setVisibility(View.VISIBLE);closePanel();
            }
        }catch(Exception ex){
            if(scan&&active)finishScan(-1,"无法识别，已退出屏幕共享");
            else {u.tell("无法启动，请检查悬浮窗权限和后台限制");stopSelf();}
        }
        return START_NOT_STICKY;
    }
    WindowManager.LayoutParams params(int w,int height,int flags){
        WindowManager.LayoutParams p=new WindowManager.LayoutParams(w,height,WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,flags,PixelFormat.TRANSLUCENT);
        p.gravity=Gravity.TOP|Gravity.LEFT;return p;
    }
    int width(){return getResources().getDisplayMetrics().widthPixels;}
    int height(){return getResources().getDisplayMetrics().heightPixels;}
    void position(){
        bubble.x=(int)(fracX*Math.max(0,width()-u.dp(60)))+u.dp(5);
        bubble.y=(int)(fracY*Math.max(0,height()-u.dp(96)));
    }
    void startOverlay(){
        ribbon=new Ribbon(this,track);
        WindowManager.LayoutParams rp=params(-1,-1,WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE|WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE);
        rp.alpha=0.76f;
        if(Build.VERSION.SDK_INT>=31)rp.alpha=Math.min(rp.alpha,getSystemService(android.hardware.input.InputManager.class).getMaximumObscuringOpacityForTouch());
        wm.addView(ribbon,rp);
        ball=new TextView(this);ball.setGravity(Gravity.CENTER);ball.setText("弹");ball.setTextColor(Color.WHITE);
        ball.setTextSize(18);ball.setTypeface(Typeface.DEFAULT_BOLD);ball.setElevation(u.dp(4));
        ball.setContentDescription("弹幕控制面板，长按停止");
        bubble=params(u.dp(48),u.dp(48),WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE);
        position();ball.setBackground(u.fade(0xff8777ff,0xff5135ce,24));wake();
        ball.setOnClickListener(v->showPanel());
        ball.setOnTouchListener(new View.OnTouchListener(){
            int sx,sy;float x,y;boolean moved;
            @Override public boolean onTouch(View v,MotionEvent e){
                switch(e.getActionMasked()){
                    case MotionEvent.ACTION_DOWN:wake();sx=bubble.x;sy=bubble.y;x=e.getRawX();y=e.getRawY();moved=false;break;
                    case MotionEvent.ACTION_MOVE:
                        float dx=e.getRawX()-x,dy=e.getRawY()-y;
                        if(Math.hypot(dx,dy)>u.dp(7))moved=true;
                        if(moved){
                            fracX=Math.max(0,Math.min(1,(sx+dx)/Math.max(1,width()-u.dp(60))));
                            fracY=Math.max(0,Math.min(1,(sy+dy)/Math.max(1,height()-u.dp(96))));
                            position();wm.updateViewLayout(v,bubble);
                        }break;
                    case MotionEvent.ACTION_CANCEL:
                    case MotionEvent.ACTION_UP:
                        if(moved){
                            fracX=fracX<.5f?0:1;
                            position();wm.updateViewLayout(ball,bubble);
                            u.pref.edit().putFloat("edge",fracX).putFloat("ballY",fracY).apply();
                        }else if(e.getActionMasked()==MotionEvent.ACTION_UP){
                            if(e.getEventTime()-e.getDownTime()>950)stopSelf();else v.performClick();
                        }
                        break;
                }return true;
            }
        });
        wm.addView(ball,bubble);
        switchEpisode(true);
    }
    void remember(){
        if(seen==null || awaiting)return;
        lastSave=now();
        long position=track.now(lastSave);
        if(position>0||!track.auto)Local.remember(this,seen,position);
    }
    void switchEpisode(boolean first){
        if(!first)remember();
        episodeGeneration++;
        seen=Local.chosen;entryMs=seen==null?0:Track.resumeMs(seen.resumeSec);
        lastSave=now();track.beginEpisode(lastSave);
        awaiting=!first||entryMs>0;
        if(!awaiting){track.manual(0,true,lastSave);track.auto=true;}
        pinned=current=undoPinned=undoCurrent=null;
        linked=false;lastSample=-1;reading=-1;
        ribbon.select(seen);
    }
    List<MediaController> sessions(){
        return manager.getActiveSessions(new ComponentName(this,Sessions.class));
    }
    void sync(){
        MediaController pick=null;PlaybackState state=null;int best=-1;
        reason=pinned==null?"未检测到可用的播放进度":"所选会话已断开，可重新选来源";
        try{
            for(MediaController c:sessions()){
                MediaSession.Token token=c.getSessionToken();
                if(pinned!=null&&!token.equals(pinned))continue;
                PlaybackState s=c.getPlaybackState();
                if(s==null||s.getPosition()<0||s.getState()==PlaybackState.STATE_NONE||s.getState()==PlaybackState.STATE_ERROR||s.getState()==PlaybackState.STATE_STOPPED){
                    reason="播放器未提供有效进度";continue;
                }
                int score=Track.rank(s.getState()==PlaybackState.STATE_PLAYING,token.equals(current),token.equals(pinned),pinned!=null);
                if(score<0 && pinned==null)reason="等待播放器开始播放";
                if(score>best){best=score;pick=c;state=s;}
            }
            if(pick!=null){
                MediaMetadata m=pick.getMetadata();
                boolean play=state.getState()==PlaybackState.STATE_PLAYING;
                long duration=m==null?0:m.getLong(MediaMetadata.METADATA_KEY_DURATION);
                String title=m==null?null:m.getString(MediaMetadata.METADATA_KEY_TITLE);
                long stamp=state.getLastPositionUpdateTime();
                // Some players omit the timestamp. Do not rewind on every identical poll.
                if(stamp<=0 && linked && play && track.running && pick.getSessionToken().equals(current)
                    && state.getPosition()==lastSample) stamp=track.stamp;
                lastSample=state.getPosition();
                track.follow(lastSample,stamp,play,state.getPlaybackSpeed(),duration,now());
                track.source=pick.getPackageName();track.title=title==null?"":title;
                current=pick.getSessionToken();
                linked=true;awaiting=false;return;
            }
        }catch(SecurityException ex){reason="未授权媒体同步";}
        catch(RuntimeException ex){reason="媒体服务暂不可用";}
        if(linked){
            track.takeOver(now(),false);track.auto=true;
            current=null;
        }
        linked=false;
    }
    final Runnable tick=new Runnable(){public void run(){
        if(!active)return;
        if(!Settings.canDrawOverlays(Floating.this)){stopSelf();return;}
        if(seen!=Local.chosen){
            switchEpisode(false);
            if(panel!=null){closePanel();showPanel();return;}
        }
        boolean wasRunning=track.running;
        if(track.auto)sync();
        if((wasRunning&&!track.running)||(track.running&&now()-lastSave>=20000))remember();
        if(previous!=linked){
            ball.setBackground(linked?u.fade(0xff128f7b,0xff006958,24):u.fade(0xff8777ff,0xff5135ce,24));
            previous=linked;wake();
        }
        if(linked)ribbon.invalidate();
        activeEpisode=awaiting?null:seen;
        activeTrack=awaiting?null:track;
        mode=linked?"系统跟随":track.auto?"本地计时":awaiting?"等待开始":"手动校准";
        progress=Track.time(track.now(now()));
        summary=mode+" · "+progress;
        if(panel!=null){
            clock.setText(progress);
            source.setText(mode+(track.running||awaiting?"":" · 已暂停"));
            source.setTextColor(linked?u.good:u.accent);
            note.setText(linked?track.source+"  "+track.title:track.auto?reason:
                awaiting?"先把视频调至相同时间，再开始弹幕":"调节仅影响弹幕，不会操作视频");
            offset.setText(String.format(Locale.ROOT,"%+.1f s",track.delay/1000f));
            play.setText(track.running?"暂停弹幕":awaiting?"从头播":"继续弹幕");
            rate.setText(track.manualRate+"×");
            toggle.setText(track.auto?"切到手动":"自动跟随");
            undo.setVisibility(track.canUndo()?View.VISIBLE:View.GONE);
            resume.setVisibility(awaiting&&entryMs>0?View.VISIBLE:View.GONE);
        }
        h.postDelayed(this,linked?500:1000);
    }};
    void control(boolean play,float speed){
        track.control(play,speed,now());
        if(play)awaiting=false;
        current=pinned=null;linked=false;
        if(!play)remember();
        ribbon.invalidate();refresh();
    }
    void align(long position,boolean play){
        if(seen!=Local.chosen){refresh();return;}
        undoCurrent=current;undoPinned=pinned;undoAwaiting=awaiting;undoLinked=linked;
        current=pinned=null;linked=false;awaiting=false;
        track.align(position,play,now());ribbon.reset();refresh();
        if(play)closePanel();
        else{
            remember();field.setText("");hideKeyboard();scroll.scrollTo(0,0);
            u.tell("已对齐，点「继续弹幕」开始");
        }
    }
    void undoChange(){
        if(track.canUndoAlignment()){
            track.undo();awaiting=undoAwaiting;
            if(awaiting){
                // A speed change after tapping Continue must not replace the saved handoff.
                track.manual(0,false,now());Local.remember(this,seen,entryMs);
            }else{
                if(track.auto){current=undoCurrent;pinned=undoPinned;linked=undoLinked;}
                remember();
            }
        }else track.undo();
        ribbon.reset();refresh();
    }
    void followSource(MediaSession.Token token){
        track.forgetUndo();pinned=token;current=null;track.auto=true;refresh();
        if(!linked)u.tell(reason);
    }
    void refresh(){h.removeCallbacks(tick);tick.run();}
    void hideKeyboard(){
        if(panel==null||!(panel.findFocus() instanceof EditText))return;
        getSystemService(InputMethodManager.class).hideSoftInputFromWindow(panel.getWindowToken(),0);
        panel.requestFocus();
    }
    void closePanel(){
        if(panel!=null){
            hideKeyboard();remove(panel);panel=null;scroll=null;field=null;
            episodeBox.removeAllViews();sourceBox.removeAllViews();
        }
        if(ball!=null && grab==null){ball.setVisibility(View.VISIBLE);wake();}
    }
    void tab(int page){
        hideKeyboard();
        syncBox.setVisibility(page==0?View.VISIBLE:View.GONE);
        episodeBox.setVisibility(page==1?View.VISIBLE:View.GONE);
        lookBox.setVisibility(page==2?View.VISIBLE:View.GONE);
        sourceBox.setVisibility(page==3?View.VISIBLE:View.GONE);
        u.select(syncTab,page==0);u.select(episodeTab,page==1);u.select(lookTab,page==2);
        if(page==1)episodes();
        scroll.scrollTo(0,0);
    }
    void shift(long ms){
        track.shift(ms);ribbon.reset();refresh();
    }
    EditText input(String hint){
        EditText t=new EditText(this);t.setSingleLine(true);
        t.setTextColor(u.ink);t.setHint(hint);t.setHintTextColor(u.sub);
        t.setTextSize(16);t.setBackground(u.bg(u.paper,14));u.pad(t,10,6);t.setMinHeight(u.dp(44));
        return t;
    }
    void showPanel(){
        if(panel!=null||!active)return;
        if(seen!=Local.chosen)switchEpisode(false);
        panel=new LinearLayout(this){
            @Override public boolean dispatchKeyEvent(KeyEvent e){
                if(e.getKeyCode()==KeyEvent.KEYCODE_BACK){
                    if(e.getAction()==KeyEvent.ACTION_UP)closePanel();return true;
                }
                return super.dispatchKeyEvent(e);
            }
            @Override public boolean dispatchTouchEvent(MotionEvent e){
                if(e.getActionMasked()==MotionEvent.ACTION_OUTSIDE){
                    if(!(findFocus() instanceof EditText))closePanel();
                    return true;
                }
                return super.dispatchTouchEvent(e);
            }
        };
        panel.setOrientation(LinearLayout.VERTICAL);panel.setFocusableInTouchMode(true);
        panel.setBackground(u.bg(u.surface,24));panel.setClipToOutline(true);
        // Keep the tabs and dismiss control reachable in landscape, even with a long library.
        LinearLayout tabs=u.row(panel);u.pad(tabs,10,3);
        tabs.addView(u.icon(R.drawable.logo,0,0,0),u.dp(30),u.dp(30));
        syncTab=u.action(tabs,"同步",true,()->tab(0));
        episodeTab=u.action(tabs,"选集",false,()->tab(1));
        lookTab=u.action(tabs,"样式",false,()->tab(2));
        u.iconButton(tabs,R.drawable.ic_close,"收起",this::closePanel);
        scroll=new ScrollView(this);panel.addView(scroll,new LinearLayout.LayoutParams(-1,0,1));
        LinearLayout box=u.box(false);u.pad(box,12,7);scroll.addView(box);
        syncBox=u.box(false);lookBox=u.box(false);episodeBox=u.box(false);sourceBox=u.box(false);
        u.add(box,syncBox,0);u.add(box,lookBox,0);u.add(box,episodeBox,0);u.add(box,sourceBox,0);
        LinearLayout timeHead=u.row(syncBox);timeHead.setMinimumHeight(u.dp(44));
        clock=u.one(u.text("",24,u.ink,true));clock.setFontFeatureSettings("tnum");u.flex(timeHead,clock,0);
        clock.setAutoSizeTextTypeUniformWithConfiguration(15,24,1,android.util.TypedValue.COMPLEX_UNIT_SP);
        source=u.one(u.text("",12,u.accent,true));timeHead.addView(source);
        undo=u.text("撤销",14,u.accent,true);u.pad(undo,10,8);
        undo.setGravity(Gravity.CENTER);undo.setMinHeight(u.dp(44));u.touch(undo,u.bg(u.paper,14),this::undoChange);
        LinearLayout.LayoutParams undoLp=new LinearLayout.LayoutParams(-2,-2);undoLp.leftMargin=u.dp(6);timeHead.addView(undo,undoLp);
        u.one(u.label(syncBox,seen==null?"内置示例":seen.name,14,u.ink,true)).setEllipsize(TextUtils.TruncateAt.MIDDLE);
        resume=u.action(syncBox,"从 "+Track.time(entryMs)+" 继续弹幕",true,()->align(entryMs,true));
        LinearLayout r=u.row(syncBox);
        play=u.action(r,"",true,()->{
            if(awaiting)align(0,true);
            else control(!track.running,track.manualRate);
        });
        rate=u.action(r,"",false,()->{
            float[] speeds={.5f,.75f,1f,1.25f,1.5f,1.75f,2f,3f};
            float choice=speeds[0];for(float f:speeds)if(f>track.manualRate){choice=f;break;}
            control(track.running,choice);
        });
        toggle=u.action(r,"",false,()->{
            if(track.auto)control(track.running,track.manualRate);
            else followSource(null);
        });
        r=u.row(syncBox);
        u.action(r,"提前 0.5 秒",false,()->shift(-500));
        offset=u.action(r,"归零",false,()->shift(0));offset.setContentDescription("清除弹幕偏移");
        u.action(r,"延后 0.5 秒",false,()->shift(500));
        LinearLayout time=u.row(syncBox);field=input("分:秒");
        field.setKeyListener(android.text.method.DigitsKeyListener.getInstance("0123456789:："));
        LinearLayout.LayoutParams flp=new LinearLayout.LayoutParams(0,-2,1.4f);flp.topMargin=u.dp(7);time.addView(field,flp);
        u.action(time,"对齐",true,()->{
            long t=Track.parse(field.getText().toString());
            if(t<0){u.tell("请填写 分:秒、时:分:秒 或秒数");return;}
            align(t,track.running);
        });
        u.action(time,"读时间",false,()->{
            scanGeneration=episodeGeneration;closePanel();
            try{startActivity(new Intent(this,Capture.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));}
            catch(Exception e){u.tell("无法打开识别授权");}
        });
        boolean candidate=reading>=0;
        if(candidate){
            field.setText(Track.time(reading));
            u.label(syncBox,"核对进度。视频已停时，可先暂停弹幕再对齐。",12,u.accent,true);
            final long at=readAt;
            u.action(syncBox,"视频仍在播放 · 补上等待时间",false,()->{
                long t=Track.parse(field.getText().toString());
                if(t<0){u.tell("请核对识别时间");return;}
                align(t+Math.round(Math.max(0,now()-at)*(double)track.manualRate),true);
            });reading=-1;
        }
        note=u.one(u.label(syncBox,"",12,u.sub,false));
        u.label(syncBox,"可输入秒数 · 点偏移值归零 · 暂停对齐后仍暂停",12,u.sub,false);
        u.options(lookBox,()->{ribbon.look=new Look(this);ribbon.reset();});
        u.label(lookBox,"调节立即生效，自动保存。区域按屏幕高度计算。",12,u.sub,false);
        LinearLayout actions=u.row(syncBox);
        u.action(actions,ribbon.muted?"恢复弹幕":"隐藏弹幕",false,()->{
            ribbon.muted=!ribbon.muted;ribbon.reset();closePanel();
        });
        u.action(actions,"选来源",false,this::chooseSource);
        TextView stop=u.action(actions,"停止",false,this::stopSelf);
        stop.setTextColor(u.night?0xffffaeae:0xffad2946);stop.setBackground(u.bg(u.night?0xff452333:0xffffeaf0,14));
        tab(0);
        int wanted=candidate?530:awaiting&&entryMs>0?448:396;
        WindowManager.LayoutParams lp=params(Math.min(u.dp(368),width()-u.dp(22)),
          Math.min(u.dp(wanted),height()-u.dp(44)),
          WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL|WindowManager.LayoutParams.FLAG_WATCH_OUTSIDE_TOUCH);
        lp.gravity=(fracX<.5f?Gravity.LEFT:Gravity.RIGHT)|Gravity.CENTER_VERTICAL;lp.x=u.dp(11);
        lp.softInputMode=WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE|WindowManager.LayoutParams.SOFT_INPUT_STATE_ALWAYS_HIDDEN;
        try{wm.addView(panel,lp);panel.requestFocus();ball.setVisibility(View.GONE);refresh();}
        catch(Exception e){u.tell("打开面板失败，请重新开启悬浮");stopSelf();}
    }
    void chooseSource(){
        try{
            List<MediaController> all=sessions();
            if(all.isEmpty()){u.tell("没有可用会话，请先播放视频");return;}
            sourceBox.removeAllViews();
            u.label(sourceBox,"选择要跟随的播放器",16,u.ink,true);
            u.action(sourceBox,"自动选择",true,()->{followSource(null);tab(0);});
            for(MediaController c:all){
                MediaMetadata m=c.getMetadata();
                String title=m==null?null:m.getString(MediaMetadata.METADATA_KEY_TITLE);
                String text=c.getPackageName()+(title==null?"":"  ·  "+title);
                MediaSession.Token token=c.getSessionToken();
                u.action(sourceBox,text,false,()->{followSource(token);tab(0);});
            }
            tab(3);
        }catch(RuntimeException e){u.tell("请在主界面开启自动跟随授权");}
    }
    void pick(Local.Episode ep){
        if(!Local.select(this,ep)){u.tell("弹幕库已更新，请重新选择");episodes();return;}
        if(ep==seen){tab(0);return;}
        closePanel();switchEpisode(false);showPanel();
    }
    void neighbor(LinearLayout row,String label,ArrayList<Local.Episode> list,int i){
        TextView button=u.action(row,label,false,()->pick(list.get(i)));
        if(i<0||i>=list.size()){button.setEnabled(false);button.setAlpha(.45f);}
    }
    void episodes(){
        episodeBox.removeAllViews();
        ArrayList<Local.Episode> list=Local.library;
        if(list.isEmpty()){
            u.label(episodeBox,"还没有导入弹幕",16,u.ink,true);
            u.label(episodeBox,"在弹幕嫁接主页导入文件后，就可以在这里切换。",14,u.sub,false);
            return;
        }
        int index=list.indexOf(seen);
        if(index>=0){
            TextView name=u.one(u.label(episodeBox,(index+1)+" / "+list.size()+"   "+seen.name,14,u.ink,true));
            name.setEllipsize(TextUtils.TruncateAt.MIDDLE);
            if(list.size()>1){
                LinearLayout next=u.row(episodeBox);
                neighbor(next,"上一条",list,index-1);neighbor(next,"下一条",list,index+1);
            }
        }
        u.label(episodeBox,"切换后暂停弹幕，视频不受影响。",12,u.sub,false);
        EditText search=input("搜索节目、集数");
        search.setFilters(new InputFilter[]{new InputFilter.LengthFilter(144)});
        LinearLayout results=u.box(false);
        if(list.size()>1){
            u.add(episodeBox,search,7);
            search.addTextChangedListener(new TextWatcher(){
                public void beforeTextChanged(CharSequence s,int a,int b,int c){}
                public void onTextChanged(CharSequence s,int a,int b,int c){}
                public void afterTextChanged(Editable s){
                    results.removeAllViews();episodeRows(results,list,s.toString().trim(),0);
                }
            });
        }
        u.add(episodeBox,results,3);episodeRows(results,list,"",0);
    }
    void episodeRows(LinearLayout results,ArrayList<Local.Episode> list,String query,int from){
        int count=0;
        for(int i=from;i<list.size();i++){
            Local.Episode ep=list.get(i);
            if(!query.isEmpty()&&!Local.matches(ep,query))continue;
            if(++count>16){
                final int next=i;
                u.action(results,"显示更多",false,()->{
                    results.removeViewAt(results.getChildCount()-1);episodeRows(results,list,query,next);
                });
                return;
            }
            boolean selected=ep==seen;
            LinearLayout row=u.row(results);u.pad(row,9,8);row.setMinimumHeight(u.dp(54));
            u.touch(row,u.bg(selected?u.soft:u.surface,14),()->pick(ep));
            LinearLayout info=u.box(false);u.flex(row,info,0);
            TextView title=u.one(u.text(ep.name,14,selected?u.accent:u.ink,true));
            title.setEllipsize(TextUtils.TruncateAt.MIDDLE);info.addView(title);
            long pos=Track.resumeMs(ep.resumeSec);
            u.label(info,(i+1)+"  ·  "+ep.rows.size()+" 条"+(selected?"  ·  当前":pos>0?"  ·  上次 "+Track.time(pos):""),12,u.sub,false);
            row.addView(u.icon(selected?R.drawable.ic_check:R.drawable.ic_right,selected?u.accent:u.sub,0,0),u.dp(20),u.dp(20));
        }
        if(count==0)u.label(results,"没有匹配项，试试只输入集数",13,u.sub,false);
    }
    void finishScan(long result,String msg){
        Grab g=grab;grab=null;
        if(g!=null)g.release();
        if(!active)return;
        foreground(false);ribbon.setVisibility(View.VISIBLE);ball.setVisibility(View.VISIBLE);
        if(scanGeneration!=episodeGeneration||seen!=Local.chosen){result=-1;msg="已换集，请重新读时间";}
        scanGeneration=-1;
        reading=result;
        if(result<0)u.tell(msg);
        showPanel();
    }
    @Override public void onConfigurationChanged(Configuration config){
        super.onConfigurationChanged(config);
        if(!active)return;
        if(grab!=null){finishScan(-1,"屏幕方向改变，请重试");return;}
        closePanel();position();wm.updateViewLayout(ball,bubble);
    }
    void remove(View v){if(v!=null)try{wm.removeViewImmediate(v);}catch(RuntimeException ignored){}}
    @Override public void onDestroy(){
        u.pref.unregisterOnSharedPreferenceChangeListener(prefsChanged);
        if(active)remember();
        activeEpisode=null;activeTrack=null;
        active=false;summary=null;h.removeCallbacksAndMessages(null);
        if(grab!=null)grab.release();
        remove(panel);remove(ribbon);remove(ball);stopForeground(true);super.onDestroy();
    }
}
