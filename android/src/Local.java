package io.danmakugraft.overlaylab;

import android.content.*;
import android.database.Cursor;
import android.net.Uri;
import android.os.*;
import android.provider.OpenableColumns;
import android.util.JsonReader;
import android.util.JsonToken;
import org.xmlpull.v1.XmlPullParser;
import org.xmlpull.v1.XmlPullParserException;
import java.io.*;
import java.util.*;
import java.util.concurrent.*;

final class Local extends Shelf {
    // Only the main thread publishes a new snapshot. The overlay may still hold the old one.
    static volatile Episode chosen;
    static volatile ArrayList<Episode> library=new ArrayList<>();
    private static final ExecutorService IO=Executors.newSingleThreadExecutor();
    private static final ArrayList<Runnable> waiting=new ArrayList<>();
    private static boolean ready;
    static boolean busy, damaged;
    interface Done {void finish(Merge result,String error);}

    private static void post(Runnable job){new Handler(Looper.getMainLooper()).post(job);}
    private static SharedPreferences marks(Context c){return c.getSharedPreferences("library-positions",0);}
    static void restore(Context c,Runnable callback){
        if(damaged&&!busy)ready=false;
        if(ready){callback.run();return;}
        waiting.add(callback);
        if(busy)return;
        busy=true;
        Context app=c.getApplicationContext();
        IO.execute(()->{
            try{
                ArrayList<Episode> all=load(app.getNoBackupFilesDir());
                Episode selected=applyPositions(all,marks(app).getAll());
                post(()->{
                    library=all;
                    chosen=selected;
                    restored(false);
                });
            }catch(Exception ex){post(()->restored(true));}
        });
    }
    private static void restored(boolean error){
        damaged=error;ready=true;busy=false;
        ArrayList<Runnable> callbacks=new ArrayList<>(waiting);waiting.clear();
        for(Runnable callback:callbacks)callback.run();
    }
    static boolean select(Context c,Episode ep){
        if(ep!=null&&!library.contains(ep))return false;
        chosen=ep;
        Context app=c.getApplicationContext();
        IO.execute(()->marks(app).edit().putString("selected",ep==null?"":ep.id).apply());
        return true;
    }
    /** Called from the overlay with milliseconds. Zero explicitly clears a saved position. */
    static void remember(Context c,Episode ep,long positionMs){
        if(ep==null||!library.contains(ep)||positionMs<0||positionMs>MAX_SEC*1000L)return;
        if(Math.round(ep.resumeSec*1000)==positionMs)return;
        ep.resumeSec=positionMs/1000d;
        Context app=c.getApplicationContext();
        IO.execute(()->marks(app).edit().putLong(ep.id,positionMs).apply());
    }
    static void add(Context c,Uri uri,Done done){change(c,uri,null,done);}
    // A null removal target means clear all, after confirmation in Home.
    static void remove(Context c,Episode target,Done done){change(c,null,target,done);}
    private static void change(Context c,Uri uri,Episode target,Done done){
        if(busy||!ready){done.finish(null,"正在整理弹幕库，请稍候");return;}
        if(damaged&&(uri!=null||target!=null)){done.finish(null,"弹幕库读取失败，请先重试或清空");return;}
        Context app=c.getApplicationContext();
        ArrayList<Episode> prior=library;
        busy=true;
        IO.execute(()->{
            Merge batch;
            try{
                ArrayList<Episode> incoming=uri==null?new ArrayList<>():new Local().read(app,uri);
                batch=new Merge(prior,incoming);
                if(uri==null){
                    if(target==null)batch.list.clear();else batch.list.remove(target);
                }
            }catch(Exception ex){
                String message=ex instanceof Limit?ex.getMessage():"请用有效的 JSON 或 XML 弹幕文件，单个文件不超过 16 MB";
                post(()->{busy=false;done.finish(null,message);});return;
            }
            try{
                if(uri==null||batch.added+batch.updated>0)save(app.getNoBackupFilesDir(),batch.list);
            }catch(Exception ex){
                post(()->{busy=false;done.finish(null,"保存失败，请检查本机剩余空间。原弹幕库已保留");});return;
            }
            post(()->{
                Episode current=chosen;
                library=batch.list;
                if(batch.single!=null)chosen=batch.single;
                else if(current!=null&&!library.contains(current)){
                    int index=prior.indexOf(current);
                    chosen=uri!=null&&index>=0?library.get(index):null;
                }
                // Rebuild the small position index after writes, purging removed entries.
                Episode selected=chosen;
                IO.execute(()->{
                    SharedPreferences.Editor prefs=marks(app).edit().clear();
                    if(selected!=null)prefs.putString("selected",selected.id);
                    for(Episode ep:batch.list)prefs.putLong(ep.id,Math.round(ep.resumeSec*1000));
                    prefs.apply();
                });
                busy=false;damaged=false;done.finish(batch,null);
            });
        });
    }

    private int count,chars;
    static final class Limited extends FilterInputStream {
        int left=16*1024*1024;
        Limited(InputStream in){super(in);}
        @Override public int read() throws IOException{
            int b=super.read();if(b>=0&&--left<0)throw new Limit("单个文件不能超过 16 MB");return b;
        }
        @Override public int read(byte[] b,int off,int n) throws IOException{
            int r=super.read(b,off,Math.min(n,left+1));
            if(r>0&&(left-=r)<0)throw new Limit("单个文件不能超过 16 MB");return r;
        }
    }
    private static String fileTitle(Context c,Uri uri){
        try(Cursor cursor=c.getContentResolver().query(uri,new String[]{OpenableColumns.DISPLAY_NAME},null,null,null)){
            if(cursor!=null&&cursor.moveToFirst()){
                String name=cursor.getString(0);
                if(name!=null)return name.replaceFirst("(?i)\\.(json|xml)$","");
            }
        }catch(RuntimeException ignored){}
        return "";
    }
    private static String clip(String s,int length){
        if(s.length()<=length)return s;
        return s.substring(0,Character.isHighSurrogate(s.charAt(length-1))?length-1:length);
    }
    private static void title(Episode ep,String show,String value){
        ep.show=clip(show,MAX_SHOW);
        ep.title=clip(value.trim().isEmpty()?ep.name:value,MAX_TITLE);
        ep.name=(ep.show+"  "+ep.title).replaceAll("[\\p{Cntrl}\\u202a-\\u202e\\u2066-\\u2069]"," ").trim();
        if(ep.name.isEmpty())ep.name="本地弹幕";
    }
    ArrayList<Episode> read(Context c,Uri uri) throws IOException,XmlPullParserException {
        String fallback=fileTitle(c,uri);
        try(InputStream in=c.getContentResolver().openInputStream(uri);
            BufferedReader reader=new BufferedReader(new InputStreamReader(new Limited(in),"UTF-8"))){
            int first;
            do{reader.mark(1);first=reader.read();}while(first==0xfeff||Character.isWhitespace(first));
            reader.reset();
            if(first=='<'){
                Episode ep=xml(reader);title(ep,"本地导入",fallback);
                return new ArrayList<>(Collections.singletonList(ep));
            }
            return readJson(new JsonReader(reader),fallback);
        }
    }
    ArrayList<Episode> readJson(JsonReader j,String fallback) throws IOException{
        ArrayList<Episode> list=new ArrayList<>();
        if(j.peek()==JsonToken.BEGIN_ARRAY){
            Episode e=new Episode();readRows(j,e);title(e,"本地导入",fallback);
            if(!e.rows.isEmpty())list.add(e);
        }else{
            j.beginObject();
            while(j.hasNext()){
                String key=j.nextName();
                if(key.equals("format")){
                    if(!"danmaku-graft/1".equals(j.nextString()))throw new IOException();
                    continue;
                }
                if(!key.equals("entries")){j.skipValue();continue;}
                j.beginArray();
                while(j.hasNext()){
                    if(list.size()>=MAX_EPISODES)throw new Limit("单次导入不能超过 250 集");
                    Episode e=new Episode();String title="", show="";
                    j.beginObject();
                    while(j.hasNext()){
                        switch(j.nextName()){
                            case "show":show=j.nextString();break;
                            case "title":title=j.nextString();break;
                            case "resumeSec":
                                if(j.peek()==JsonToken.NUMBER)e.receive(j.nextDouble());else j.skipValue();
                                break;
                            case "rows":readRows(j,e);break;
                            default:j.skipValue();
                        }
                    }
                    j.endObject();title(e,show,title);
                    if(e.rows.isEmpty())throw new IOException();
                    list.add(e);
                }j.endArray();
            }j.endObject();
        }
        if(j.peek()!=JsonToken.END_DOCUMENT)throw new IOException();
        if(list.isEmpty())throw new IOException();return list;
    }
    Episode xml(Reader input) throws IOException,XmlPullParserException{
        XmlPullParser x=android.util.Xml.newPullParser();
        x.setFeature(XmlPullParser.FEATURE_PROCESS_DOCDECL,false);x.setInput(input);
        Episode episode=new Episode();episode.name="XML 弹幕";
        for(int token=x.nextToken();token!=XmlPullParser.END_DOCUMENT;token=x.nextToken()){
            if(token==XmlPullParser.DOCDECL||x.getDepth()>24)throw new IOException();
            if(token!=XmlPullParser.START_TAG||!"d".equals(x.getName()))continue;
            String attr=x.getAttributeValue(null,"p");if(attr==null)continue;
            String[] params=attr.split(",",5);String body=x.nextText().trim();
            try{accept(episode,Double.parseDouble(params[0]),body,params.length>3?Integer.parseInt(params[3]):-1,
                    params.length>1?Integer.parseInt(params[1]):1);}
            catch(NumberFormatException ignored){}
        }
        if(episode.rows.isEmpty())throw new IOException();
        episode.rows.sort((a,b)->Long.compare(a.at,b.at));return episode;
    }
    void accept(Episode e,double sec,String text,int color,int mode)throws IOException{
        if(++count>MAX_ROWS || (chars+=text.length())>MAX_CHARS)throw new Limit("内容过大，请分集导入");
        if(sec>=0&&sec<=MAX_SEC&&!text.isEmpty())
            e.rows.add(new Line(Math.round(sec*1000),clip(text,MAX_LINE),color,mode));
    }
    void readRows(JsonReader j,Episode e) throws IOException{
        j.beginArray();
        while(j.hasNext()){
            j.beginArray();double sec=j.nextDouble();String text=j.nextString().trim();
            int color=-1,mode=1;
            if(j.hasNext()){if(j.peek()==JsonToken.NUMBER)color=j.nextInt();else j.skipValue();}
            if(j.hasNext()){if(j.peek()==JsonToken.NUMBER)mode=j.nextInt();else j.skipValue();}
            while(j.hasNext())j.skipValue();j.endArray();
            accept(e,sec,text,color,mode);
        }
        j.endArray();e.rows.sort((a,b)->Long.compare(a.at,b.at));
    }
}
