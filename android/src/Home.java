package io.danmakugraft.overlaylab;

import android.app.*;
import android.content.*;
import android.graphics.*;
import android.graphics.drawable.*;
import android.net.Uri;
import android.os.*;
import android.provider.Settings;
import android.view.*;
import android.widget.*;
import java.io.*;

public final class Home extends Activity {
    Ui u;
    TextView status,access,media,data,run,notice,clock,tip,style,relay;
    private String exportId;
    private long exportMs,exportDelay;
    final Handler h=new Handler(Looper.getMainLooper());
    final Runnable tick=new Runnable(){public void run(){refresh();h.postDelayed(this,1000);}};
    @Override public void onCreate(Bundle b){
        super.onCreate(b);
        if(b!=null){exportId=b.getString("relay-id");exportMs=b.getLong("relay-ms");exportDelay=b.getLong("relay-delay");}
        u=new Ui(this);
        ScrollView sv=new ScrollView(this);sv.setBackgroundColor(u.paper);
        sv.setVerticalScrollBarEnabled(false);
        FrameLayout surround=new FrameLayout(this);sv.addView(surround);
        LinearLayout root=u.box(false);
        int width=Math.min(getResources().getDisplayMetrics().widthPixels,u.dp(520));
        surround.addView(root,new FrameLayout.LayoutParams(width,-2,Gravity.CENTER_HORIZONTAL));
        getWindow().setStatusBarColor(u.paper);getWindow().setNavigationBarColor(u.paper);
        sv.setSystemUiVisibility(u.night?0:View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR|View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);
        if(Build.VERSION.SDK_INT>=35)sv.setOnApplyWindowInsetsListener((v,w)->{
            android.graphics.Insets i=w.getInsets(WindowInsets.Type.systemBars()|WindowInsets.Type.displayCutout());
            v.setPadding(i.left,i.top,i.right,i.bottom);
            root.getLayoutParams().width=Math.min(width,getResources().getDisplayMetrics().widthPixels-i.left-i.right);
            return w;
        });
        u.pad(root,18,18);
        LinearLayout header=u.row(root);
        header.addView(u.icon(R.drawable.logo,0,0,0),u.dp(42),u.dp(42));
        TextView title=u.text("弹幕嫁接",22,u.ink,true);
        title.setTypeface(Typeface.DEFAULT_BOLD);
        u.flex(header,title,9);
        u.iconButton(header,u.night?R.drawable.ic_sun:R.drawable.ic_moon,u.night?"开启浅色主题":"开启深色主题",()->{
            u.pref.edit().putBoolean("dark",!u.night).apply();recreate();
        });
        hero(root);
        LinearLayout local=u.card(root);
        data=u.item(local,R.drawable.ic_layers,"本机弹幕库","",0,this::library);
        LinearLayout shortcuts=u.row(local);u.pad(shortcuts,0,5);
        u.action(shortcuts,"导入 JSON / XML",false,this::pick);
        u.action(shortcuts,"搜索与选集",false,this::library);
        relay=u.action(local,"导出本集接力包",true,this::beginExport);
        relay.setVisibility(View.GONE);
        u.caption(root,"播放设置");
        LinearLayout playback=u.card(root);
        style=u.item(playback,R.drawable.ic_slider,"弹幕样式","",u.good,this::appearance);
        u.divider(playback);
        media=u.item(playback,R.drawable.ic_wave,"自动跟随","",u.night?0xffffbf94:0xffb7541e,()->{
            dialog().setTitle("跟随系统播放进度")
              .setMessage("安卓通过通知使用权开放媒体会话。此权限可能允许访问通知内容。弹幕嫁接仅查询媒体会话，不读取通知正文，不联网。\n\n若播放器没有上报进度，可用手动校准。随时可在系统设置中撤销授权。")
              .setNegativeButton("返回",null).setPositiveButton("管理授权",(d,w)->open(new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS))).show();
        });
        u.caption(root,"权限与帮助");
        LinearLayout card=u.card(root);
        access=u.item(card,R.drawable.ic_overlay,"悬浮窗","",0,this::allow);
        if(Build.VERSION.SDK_INT>=33){
            u.divider(card);
            notice=u.item(card,R.drawable.ic_bell,"通知栏快捷停止","",0,()->{
                if(getSystemService(NotificationManager.class).areNotificationsEnabled()||u.pref.getBoolean("asked",false))
                    open(new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE,getPackageName()));
                else{
                    u.pref.edit().putBoolean("asked",true).apply();
                    requestPermissions(new String[]{android.Manifest.permission.POST_NOTIFICATIONS},41);
                }
            });
        }
        u.divider(card);
        u.item(card,R.drawable.ic_userhelp,"使用指南","手动校准、读时间与常见问题",0,()->dialog()
            .setTitle("如何对齐视频")
            .setMessage("从浏览器导出弹幕 JSON，或导入本地 XML。弹幕和进度只保存在本机，移除不会删除源文件。\n\n打开悬浮后切回视频，点「弹」即可选集。可从记住的位置继续，或从头开始。进度只影响弹幕。\n\n紫色表示本地计时，绿色表示收到了系统进度。跟错播放器时可点「选来源」。\n\n输入 23:16 或 1396 秒，点「对齐」。如果画面有白色进度数字，可用「读时间」识别。\n\n部分应用禁止悬浮或截屏。如果桌面可见、视频中不可见，请尝试退出全屏。拖动「弹」可换边，长按一秒松手即可停止。")
            .setPositiveButton("知道了",null).show());
        TextView footer=u.text("仅本机处理   ·   无联网权限   ·   v0.3.0",12,u.sub,false);
        footer.setGravity(Gravity.CENTER);u.add(root,footer,20);
        setContentView(sv);
        Local.restore(this,()->{if(alive())refresh();});
    }
    AlertDialog.Builder dialog(){return new AlertDialog.Builder(this,u.night?android.R.style.Theme_Material_Dialog_Alert:android.R.style.Theme_Material_Light_Dialog_Alert);}
    void hero(LinearLayout root){
        FrameLayout sky=new FrameLayout(this);
        sky.setBackground(u.fade(0xff332f7d,0xffa389fa,28));sky.setClipToOutline(true);
        u.add(root,sky,18);
        ImageView scene=u.icon(R.drawable.night,0,0,0);
        scene.setScaleType(ImageView.ScaleType.FIT_XY);
        sky.addView(scene,new FrameLayout.LayoutParams(-1,-1));
        View shade=new View(this);
        shade.setBackground(new GradientDrawable(GradientDrawable.Orientation.LEFT_RIGHT,
            new int[]{0xc8211b55,0xa2322869,0x00372d72}));
        sky.addView(shade,new FrameLayout.LayoutParams(-1,-1));
        LinearLayout box=u.box(false);u.pad(box,19,18);
        sky.addView(box,new FrameLayout.LayoutParams(-1,-2));
        status=u.text("准备播放",12,0xffbfffe7,true);status.setBackground(u.bg(0x37201a54,12));u.pad(status,10,5);
        box.addView(status,-2,-2);
        clock=u.text("00:00",36,Color.WHITE,true);clock.setFontFeatureSettings("tnum");u.add(box,clock,9);
        tip=u.one(u.text("",13,0xfff3efff,false));u.add(box,tip,5);
        run=u.text("",15,0xff413099,true);run.setGravity(Gravity.CENTER);run.setMinHeight(u.dp(48));
        u.touch(run,u.bg(Color.WHITE,18),()->{
            if(Floating.summary!=null){stopService(new Intent(this,Floating.class));return;}
            if(Local.busy){u.tell("正在整理弹幕库，请稍候");return;}
            if(!Settings.canDrawOverlays(this)){allow();return;}
            try{startForegroundService(new Intent(this,Floating.class));}
            catch(RuntimeException ex){u.tell("无法启动，请检查系统后台限制");}
        });u.add(box,run,20);
    }
    void appearance(){
        LinearLayout box=u.box(false);u.pad(box,16,10);box.setBackgroundColor(u.surface);
        TextView demo=u.text("让弹幕跟着你走",18,Color.WHITE,true);
        demo.setGravity(Gravity.CENTER);demo.setMinHeight(u.dp(76));demo.setBackground(u.fade(0xff332d65,0xff514993,16));u.add(box,demo,4);
        Runnable update=()->{
            Look l=new Look(this);demo.setTextSize(l.size());demo.setTextColor(Color.argb((int)(l.opacity()*255),255,255,255));refresh();
        };
        u.options(box,update);update.run();
        ScrollView sv=new ScrollView(this);sv.addView(box);
        dialog().setTitle("弹幕样式").setView(sv).setPositiveButton("完成",null).show();
    }
    boolean alive(){return !isDestroyed()&&!isFinishing();}
    void library(){
        if(Local.busy){u.tell("正在整理弹幕库，请稍候");return;}
        new ShelfDialog(this).show();
    }
    void pick(){
        if(Local.busy){u.tell("正在整理弹幕库，请稍候");return;}
        if(Local.damaged){library();return;}
        try{startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*"),12);}
        catch(Exception e){u.tell("找不到系统文件选择器");}
    }
    void open(Intent i){try{startActivity(i);}catch(Exception ex){u.tell("请在系统设置中手动管理相关权限");}}
    void allow(){
        try{startActivity(new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION,Uri.parse("package:"+getPackageName())));}
        catch(Exception ex){open(new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION));}
    }
    void choose(Local.Episode e){
        if(!Local.select(this,e)){u.tell("本集已移除");return;}
        refresh();u.tell(e==null?"已切换到示例":"已载入 "+e.rows.size()+" 条弹幕");
    }
    @Override protected void onSaveInstanceState(Bundle out){
        out.putString("relay-id",exportId);out.putLong("relay-ms",exportMs);out.putLong("relay-delay",exportDelay);
        super.onSaveInstanceState(out);
    }
    private void beginExport(){
        Local.Episode ep=Local.chosen;
        if(ep==null||Local.busy){u.tell("请先选中本机分集");return;}
        final long at=Floating.positionMs(ep);
        final long delay=Floating.delayMs(ep);
        if(!Shelf.canShift(ep,delay)){u.tell("偏移超出本集范围，请先点偏移值归零");return;}
        String time=Track.time(at);
        String adjust=delay==0?"":"\n将应用本次偏移 "+(delay>0?"+":"")+(delay/1000d)+" 秒，零秒前的弹幕会略过。";
        dialog().setTitle("带到另一台设备")
            .setMessage(ep.name+"\n"+time+"  ·  "+ep.rows.size()+" 条弹幕"+adjust+"\n\n文件只包含节目名、分集名、弹幕和进度。将 JSON 传到另一台设备，在弹幕库里导入即可继续。")
            .setNegativeButton("取消",null)
            .setPositiveButton("保存 JSON",(d,i)->{
                exportId=ep.id;exportMs=at;exportDelay=delay;
                String name="弹幕接力-"+time.replace(':','-')+".json";
                try{
                    startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT)
                        .addCategory(Intent.CATEGORY_OPENABLE).setType("application/json")
                        .putExtra(Intent.EXTRA_TITLE,name),13);
                }catch(RuntimeException ex){exportId=null;u.tell("无法打开系统文件保存器");}
            }).show();
    }
    private void writeExport(Uri uri,String id,long ms,long delay){
        Local.Episode found=null;
        for(Local.Episode item:Local.library)if(item.id.equals(id)){found=item;break;}
        if(found==null){if(alive())u.tell("分集已变更，请重新导出");return;}
        Local.Episode ep=found;
        Context app=getApplicationContext();
        new Thread(()->{
            boolean ok=false;
            try{
                try(OutputStream out=app.getContentResolver().openOutputStream(uri,"wt")){
                    if(out==null)throw new IOException();
                    Shelf.exportRelay(out,ep,ms/1000d,delay);
                }
                ok=true;
            }catch(IOException|RuntimeException ignored){}
            String result=ok?"接力包已保存  ·  "+Track.time(ms):"保存失败，请换一个目录重试";
            h.post(()->Toast.makeText(app,result,Toast.LENGTH_SHORT).show());
        },"graft-export").start();
    }
    @Override protected void onActivityResult(int req,int resultCode,Intent intent){
        super.onActivityResult(req,resultCode,intent);
        if(req==13){
            String id=exportId;long ms=exportMs,delay=exportDelay;exportId=null;
            if(id!=null&&resultCode==RESULT_OK&&intent!=null&&intent.getData()!=null){
                Uri uri=intent.getData();
                Local.restore(this,()->writeExport(uri,id,ms,delay));
            }
            return;
        }
        if(req!=12||resultCode!=RESULT_OK||intent==null||intent.getData()==null)return;
        Uri uri=intent.getData();
        Local.restore(this,()->{
            Local.add(this,uri,(result,error)->{
                if(!alive())return;
                refresh();
                if(error!=null){u.tell(error);return;}
                if(result.single!=null){
                    String note=result.added>0?"已存入弹幕库":result.updated>0?"接力进度已更新":"已选中本机已有分集";
                    u.tell(note+"  ·  "+result.single.rows.size()+" 条");
                }else{
                    u.tell("新增 "+result.added+" 集"+(result.updated>0?" · 更新进度 "+result.updated+" 集":"")
                            +(result.duplicate>0?" · 已有 "+result.duplicate+" 集":""));
                    library();
                }
            });
            if(alive())refresh();
        });
    }
    boolean enabled(){
        ComponentName cn=new ComponentName(this,Sessions.class);
        if(Build.VERSION.SDK_INT>=27)return getSystemService(NotificationManager.class).isNotificationListenerAccessGranted(cn);
        String s=Settings.Secure.getString(getContentResolver(),"enabled_notification_listeners");
        return s!=null&&s.contains(cn.flattenToString());
    }
    void refresh(){
        boolean can=Settings.canDrawOverlays(this),live=Floating.summary!=null;
        Local.Episode ep=Local.chosen;
        boolean resume=ep!=null&&ep.resumeSec>0;
        relay.setVisibility(ep==null||Local.busy?View.GONE:View.VISIBLE);
        status.setText(live?"●  "+Floating.mode:"○  "+(resume?"上次进度":can?"准备就绪":"等待授权"));
        clock.setText(live?Floating.progress:resume?Track.time(Math.round(ep.resumeSec*1000)):"00:00");
        tip.setText(ep!=null?ep.name:live?"内置示例  ·  点「弹」调节进度":can?"开启后，切回视频播放页":"授权后即可跨应用显示弹幕");
        run.setText(live?"停止悬浮":can?"开启悬浮弹幕":"允许悬浮窗");
        access.setText(can?"已允许":"显示弹幕所需");
        access.setTextColor(can?u.good:u.sub);
        media.setText(enabled()?"已授权 · 取决于播放器提供的进度":"可选 · 使用系统播放进度");
        if(notice!=null)notice.setText(getSystemService(NotificationManager.class).areNotificationsEnabled()?"已允许":"可选 · 不影响手动播放");
        data.setText(Local.busy?"正在整理弹幕库…":Local.damaged?"读取失败 · 点击查看处理方式":
                Local.library.isEmpty()?"内置示例  ·  导入后仅存本机":
                "已存 "+Local.library.size()+" 集   ·   "+(ep==null?"当前为内置示例":"本集 "+ep.rows.size()+" 条"));
        Look look=new Look(this);
        style.setText(Look.values[0][look.choices[0]]+"号   ·   "+Look.values[1][look.choices[1]]+"   ·   "+Look.values[2][look.choices[2]]+"   ·   "+Look.values[3][look.choices[3]]);
    }
    @Override protected void onResume(){super.onResume();tick.run();}
    @Override protected void onPause(){h.removeCallbacks(tick);super.onPause();}
}
