package io.danmakugraft.overlaylab;
import android.content.*;
import android.content.res.*;
import android.graphics.*;
import android.graphics.drawable.*;
import android.view.*;
import android.widget.*;
import android.text.TextUtils;

final class Ui {
    static final int PRIMARY=0xff5844da;
    final int ink,sub,accent,soft,paper,surface,edge,good;
    final Context c;
    final boolean night;
    final SharedPreferences pref;
    Ui(Context context){
        c=context;pref=c.getSharedPreferences(Look.STORE,0);
        night=pref.getBoolean("dark",(c.getResources().getConfiguration().uiMode&48)==32);
        ink=night?0xfff3f1ff:0xff1e1c36;sub=night?0xffbbb9d0:0xff696781;
        accent=night?0xffc1b5ff:0xff5944d9;soft=night?0xff353055:0xffefecff;
        paper=night?0xff121222:0xfff5f5fb;surface=night?0xff212137:Color.WHITE;
        edge=night?0xff34344d:0xffeae9f3;good=night?0xff76e8c4:0xff00715c;
    }
    int dp(int n){return Math.round(n*c.getResources().getDisplayMetrics().density);}
    GradientDrawable bg(int color,int radius){
        GradientDrawable d=new GradientDrawable();d.setColor(color);d.setCornerRadius(dp(radius));return d;
    }
    GradientDrawable fade(int a,int b,int r){
        GradientDrawable d=new GradientDrawable(GradientDrawable.Orientation.TL_BR,new int[]{a,b});d.setCornerRadius(dp(r));return d;
    }
    void pad(View v,int h,int t){v.setPadding(dp(h),dp(t),dp(h),dp(t));}
    void touch(View v,Drawable bg,Runnable fn){
        v.setBackground(new RippleDrawable(ColorStateList.valueOf(night?0x2bffffff:0x204634a9),bg,null));
        v.setOnClickListener(x->fn.run());
    }
    LinearLayout box(boolean horizontal){
        LinearLayout l=new LinearLayout(c);l.setOrientation(horizontal?0:1);l.setGravity(Gravity.CENTER_VERTICAL);return l;
    }
    LinearLayout card(LinearLayout parent){
        LinearLayout l=box(false);l.setBackground(bg(surface,22));pad(l,13,5);add(parent,l,10);return l;
    }
    void add(LinearLayout p,View v,int top){
        LinearLayout.LayoutParams lp=new LinearLayout.LayoutParams(-1,-2);lp.topMargin=dp(top);p.addView(v,lp);
    }
    void flex(LinearLayout p,View v,int left){
        LinearLayout.LayoutParams lp=new LinearLayout.LayoutParams(0,-2,1);lp.leftMargin=dp(left);p.addView(v,lp);
    }
    TextView text(String s,int size,int color,boolean bold){
        TextView t=new TextView(c);t.setText(s);t.setTextSize(size);t.setTextColor(color);
        t.setTypeface(Typeface.create(bold?"sans-serif-medium":"sans-serif",Typeface.NORMAL));
        t.setIncludeFontPadding(false);t.setLineSpacing(dp(2),1);return t;
    }
    TextView label(LinearLayout p,String s,int size,int color,boolean bold){
        TextView t=text(s,size,color,bold);add(p,t,4);return t;
    }
    TextView one(TextView t){t.setMaxLines(1);t.setEllipsize(TextUtils.TruncateAt.END);return t;}
    TextView action(LinearLayout p,String s,boolean main,Runnable fn){
        TextView t=text(s,14,main?Color.WHITE:accent,true);
        t.setGravity(Gravity.CENTER);t.setMinHeight(dp(44));
        touch(t,main?fade(0xff7355ee,0xff503ccf,15):bg(soft,15),fn);pad(t,4,8);
        if(p.getOrientation()==0){
            LinearLayout.LayoutParams lp=new LinearLayout.LayoutParams(0,-2,1);
            lp.topMargin=dp(7);if(p.getChildCount()>0)lp.leftMargin=dp(6);p.addView(t,lp);
        }else add(p,t,8);
        return t;
    }
    LinearLayout row(LinearLayout p){LinearLayout r=box(true);add(p,r,0);return r;}
    ImageView icon(int id,int tint,int back,int pad){
        ImageView v=new ImageView(c);v.setImageResource(id);if(tint!=0)v.setColorFilter(tint);
        if(back!=0)v.setBackground(bg(back,14));pad(v,pad,pad);return v;
    }
    void iconButton(LinearLayout p,int id,String name,Runnable fn){
        ImageView v=icon(id,ink,0,11);v.setContentDescription(name);
        touch(v,bg(surface,20),fn);p.addView(v,dp(42),dp(42));
    }
    TextView item(LinearLayout p,int icon,String title,String desc,int tint,Runnable fn){
        LinearLayout l=row(p);l.setMinimumHeight(dp(66));pad(l,0,8);
        int color=tint==0?accent:tint;
        l.addView(icon(icon,color,((color&0xffffff)|(night?0x28000000:0x15000000)),9),dp(38),dp(38));
        LinearLayout body=box(false);flex(l,body,11);
        body.addView(text(title,15,ink,true));
        TextView t=label(body,desc,12,sub,false);t.setMaxLines(2);t.setEllipsize(TextUtils.TruncateAt.END);
        l.addView(icon(R.drawable.ic_right,sub,0,0),dp(18),dp(18));touch(l,bg(surface,14),fn);return t;
    }
    void divider(LinearLayout p){
        View v=new View(c);v.setBackgroundColor(edge);
        LinearLayout.LayoutParams lp=new LinearLayout.LayoutParams(-1,1);lp.leftMargin=dp(50);p.addView(v,lp);
    }
    void caption(LinearLayout p,String s){
        TextView t=text(s,14,sub,true);pad(t,4,0);add(p,t,17);
    }
    void options(LinearLayout box,Runnable onChange){
        Look look=new Look(c);
        for(int i=0;i<4;i++){
            final int key=i;
            LinearLayout r=row(box);r.addView(text(Look.names[i],13,sub,false),dp(62),-2);
            LinearLayout choices=this.box(true);flex(r,choices,0);
            for(int j=0;j<Look.values[i].length;j++){
                final int index=j;
                TextView t=action(choices,Look.values[i][j],j==look.choices[i],()->{
                    look.set(key,index);
                    for(int n=0;n<choices.getChildCount();n++)select((TextView)choices.getChildAt(n),n==index);
                    onChange.run();
                });
                t.setTextSize(12);pad(t,0,6);
            }
        }
    }
    void select(TextView t,boolean selected){
        t.setTextColor(selected?Color.WHITE:accent);t.setSelected(selected);
        t.setBackground(bg(selected?PRIMARY:soft,15));
    }
    void tell(String msg){Toast.makeText(c,msg,Toast.LENGTH_SHORT).show();}
}
