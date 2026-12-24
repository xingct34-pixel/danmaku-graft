package io.danmakugraft.overlaylab;

import android.content.*;
final class Look {
    static final String STORE="appearance";
    static final String[][] values={{"小","中","大","特大"},{"40%","60%","80%","100%"},{"上方","半屏","宽域"},{"舒缓","标准","轻快"}};
    static final String[] names={"字号","不透明度","区域","速度"};
    static final int[] sizes={15,18,21,24};
    static final float[] coverage={.27f,.5f,.74f},seconds={8.0f,6.0f,4.5f};
    final SharedPreferences pref;
    final int[] choices=new int[4];
    Look(Context c){
        pref=c.getSharedPreferences(STORE,0);
        for(int i=0;i<4;i++)choices[i]=pref.getInt("choice"+i,i==1?3:1);
    }
    void set(int i,int k){choices[i]=k;pref.edit().putInt("choice"+i,k).apply();}
    int size(){return sizes[choices[0]];}
    float opacity(){return .4f+choices[1]*.2f;}
    float portion(){return coverage[choices[2]];}
    float duration(){return seconds[choices[3]];}
}
