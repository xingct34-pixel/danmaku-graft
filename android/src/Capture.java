package io.danmakugraft.overlaylab;
import android.app.*;
import android.content.*;
import android.media.projection.MediaProjectionManager;
import android.os.Bundle;

public final class Capture extends Activity {
    @Override public void onCreate(Bundle saved){
        super.onCreate(saved);
        if(saved!=null)return;
        new AlertDialog.Builder(this).setTitle("识别播放时间")
          .setMessage("请优先选择只共享视频应用。授权后约 3 秒取一帧，请轻点视频让进度条出现，保持屏幕方向不变。\n\n只识别浅色数字，不保存或上传画面。受保护的视频可能无法读取。")
          .setNegativeButton("取消",(d,w)->finish()).setOnCancelListener(d->finish())
          .setPositiveButton("继续",(d,w)->{
              try{startActivityForResult(getSystemService(MediaProjectionManager.class).createScreenCaptureIntent(),8);}
              catch(Exception ex){finish();}
          }).show();
    }
    @Override protected void onActivityResult(int r,int code,Intent data){
        super.onActivityResult(r,code,data);
        if(code==RESULT_OK&&data!=null){
            startForegroundService(new Intent(this,Floating.class).setAction("capture").putExtra("code",code).putExtra("consent",data));
        }
        finish();
    }
}
