package io.danmakugraft.overlaylab;

import java.util.*;

// Local timestamp reader for light digits on a dark player control bar.
// Connected components -> normalized glyphs -> colon-delimited time candidate.
final class Digits {
    static class Glyph {
        int left,right,top,bottom,n,kind=-1;
        double error;
        int w(){return right-left+1;}
        int h(){return bottom-top+1;}
        int cx(){return (left+right)/2;}
        int cy(){return (top+bottom)/2;}
        Glyph(int x,int y){left=right=x;top=bottom=y;}
        void include(int x,int y){
            left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);n++;
        }
    }
    final List<int[]> templates=new ArrayList<>();
    int[] features(Glyph g,byte[] img,int w,int level){
        int[] pixels=new int[16*24+2];
        for(int y=0;y<24;y++)for(int x=0;x<16;x++){
            int i=(g.top+(2*y+1)*g.h()/48)*w+g.left+(2*x+1)*g.w()/32;
            if((img[i]&255)>=level)pixels[y*16+x]=1;
        }
        pixels[384]=100*g.w()/g.h();return pixels;
    }
    void train(int n,byte[] img,int w,int h){
        Glyph g=null;
        for(int i=0;i<img.length;i++)if((img[i]&255)>=128){
            if(g==null)g=new Glyph(i%w,i/w);
            g.include(i%w,i/w);
        }
        if(g!=null){int[] a=features(g,img,w,128);a[385]=n;templates.add(a);}
    }
    void label(Glyph g,byte[] img,int w,int level){
        int[] a=features(g,img,w,level);double best=0.285;
        for(int[] b:templates){
            int bad=0;
            for(int i=0;i<384;i++)bad+=a[i]^b[i];
            double score=bad/384.0+Math.abs(a[384]-b[384])/280.0;
            if(score<best){g.kind=b[385];g.error=score;best=score;}
        }
    }
    List<Glyph> components(byte[] img,int w,int ht,int level){
        byte[] mask=new byte[img.length];
        int[] stack=new int[img.length];
        for(int i=0;i<mask.length;i++)if((img[i]&255)>=level)mask[i]=1;
        List<Glyph> all=new ArrayList<>();
        for(int i=0;i<img.length;i++){
            if(mask[i]==0)continue;
            Glyph g=new Glyph(i%w,i/w);int p=0;stack[p++]=i;mask[i]=0;
            while(p>0){
                int k=stack[--p],x=k%w,y=k/w;g.include(x,y);
                for(int j=Math.max(y-1,0);j<=Math.min(y+1,ht-1);j++)
                    for(int m=j*w+Math.max(0,x-1),end=j*w+Math.min(w-1,x+1);m<=end;m++)
                        if(mask[m]!=0){mask[m]=0;stack[p++]=m;}
            }
            if(g.n<2 || g.h()>94 || g.w()>80)continue;
            if(g.h()>=10 && g.w()>=g.h()*.18 && g.w()<g.h()*.99 && g.n>g.w()*g.h()*.11)
                label(g,img,w,level);
            if(g.kind>=0||g.h()<20&&g.w()<20)all.add(g);
            if(all.size()>8000)break;
        }
        all.sort(Comparator.comparingInt(g->g.left));return all;
    }
    boolean colon(List<Glyph> all,Glyph a,Glyph b){
        int h=a.h();Glyph upper=null;
        for(Glyph dot:all){
            if(dot.left<=a.right)continue;
            if(dot.left>=b.left)break;
            if(dot.right>=b.left||dot.h()>h*.32||dot.w()>h*.32||dot.cy()<a.top||dot.cy()>a.bottom+2)continue;
            if(dot.cy()<a.cy())upper=dot;
        }
        if(upper==null)return false;
        for(Glyph dot:all){
            if(dot.left>=b.left)break;
            if(Math.abs(dot.cx()-upper.cx())<=Math.max(2,h*.10)&&dot.cy()>a.cy()&&dot.cy()<=a.bottom+2
              &&dot.h()<h*.33 && dot.w()<h*.33 && dot.cy()-upper.cy()>h*.25)return true;
        }
        return false;
    }
    long find(byte[] img,int w,int ht){
        double best=Double.MAX_VALUE;long result=-1;
        for(int level:new int[]{178,219}){
            List<Glyph> all=components(img,w,ht,level);
            for(int i=0;i<all.size();i++){
                Glyph a=all.get(i);if(a.kind<0||a.cx()>w*.68)continue;
                String s=""+a.kind;Glyph prev=a;double error=a.error;
                for(int j=i+1;j<all.size()&&s.length()<8;j++){
                    Glyph g=all.get(j);
                    if(g.left-prev.right>a.h()*.98)break;
                    if(g.kind<0||g.left<=prev.right||Math.abs(g.cy()-a.cy())>a.h()*.18||Math.abs(g.h()-a.h())>a.h()*.24)continue;
                    if(colon(all,prev,g))s+=":";
                    else if(g.left-prev.right>a.h()*.53)break;
                    s+=g.kind;error+=g.error;prev=g;
                }
                if(!s.matches("[0-9]{1,2}:[0-5][0-9](:[0-5][0-9])?"))continue;
                long t=Track.parse(s);if(t<0)continue;
                // The duration to the right may have hours even when the current position does not.
                double score=error/s.length()+a.left*1.25/w+(a.top<ht*.10?.45:0);
                if(score<best){best=score;result=t;}
            }
        }
        return result;
    }
}
