package io.danmakugraft.overlaylab;

import android.app.*;
import android.graphics.*;
import android.graphics.drawable.ColorDrawable;
import android.text.*;
import android.view.*;
import android.view.inputmethod.EditorInfo;
import android.widget.*;
import java.util.*;

/** A bounded, searchable list. Long imports only create views for visible rows. */
final class ShelfDialog extends BaseAdapter {
    private final Home home;
    private final Ui u;
    private final Dialog sheet;
    private final ArrayList<Local.Episode> rows=new ArrayList<>();
    private final ListView list;
    private final TextView summary,empty,clear;
    private final EditText search;
    private final int danger;

    ShelfDialog(Home activity){
        home=activity;u=home.u;danger=u.night?0xffffacba:0xffae304b;
        sheet=new Dialog(home,android.R.style.Theme_Material_Dialog_NoActionBar);
        LinearLayout box=u.box(false);box.setBackground(u.bg(u.surface,24));u.pad(box,16,12);
        LinearLayout header=u.row(box);
        header.addView(u.icon(R.drawable.ic_layers,u.accent,u.soft,9),u.dp(38),u.dp(38));
        LinearLayout title=u.box(false);u.flex(header,title,10);
        title.addView(u.text("本机弹幕库",18,u.ink,true));
        summary=u.label(title,"",12,u.sub,false);
        u.iconButton(header,R.drawable.ic_close,"关闭弹幕库",sheet::dismiss);

        LinearLayout actions=u.row(box);
        if(Local.damaged){
            u.action(actions,"重新读取",true,()->{
                sheet.dismiss();
                Local.restore(home,()->{if(home.alive()){home.refresh();home.library();}});
            });
        }else u.action(actions,"导入文件",true,()->{sheet.dismiss();home.pick();});
        u.action(actions,"内置示例",false,()->{sheet.dismiss();home.choose(null);});
        search=new EditText(home);search.setSingleLine();search.setHint("搜片名、集数，空格可组合");
        search.setTextSize(14);search.setTextColor(u.ink);search.setHintTextColor(u.sub);
        search.setFilters(new InputFilter[]{new InputFilter.LengthFilter(144)});
        search.setImeOptions(EditorInfo.IME_ACTION_DONE);search.setBackground(u.bg(u.paper,14));
        u.pad(search,12,9);search.setMinimumHeight(u.dp(46));u.add(box,search,12);

        empty=u.text("",14,u.sub,false);empty.setGravity(Gravity.CENTER);u.pad(empty,6,22);
        list=new ListView(home);list.setAdapter(this);list.setDivider(new ColorDrawable(u.edge));
        list.setDividerHeight(1);list.setVerticalScrollBarEnabled(true);list.setClipToPadding(false);
        list.setSelector(new ColorDrawable(Color.TRANSPARENT));u.pad(list,0,5);
        LinearLayout.LayoutParams lp=new LinearLayout.LayoutParams(-1,u.dp(350),1);lp.topMargin=u.dp(5);box.addView(list,lp);
        u.add(box,empty,0);
        LinearLayout foot=u.row(box);
        TextView note=u.text("仅存本机  ·  可保存 250 集",12,u.sub,false);u.flex(foot,note,0);
        clear=u.text("清空全部",13,danger,true);clear.setGravity(Gravity.CENTER);u.pad(clear,8,6);
        clear.setMinHeight(u.dp(44));u.touch(clear,u.bg(u.surface,12),()->remove(null));foot.addView(clear);
        search.addTextChangedListener(new TextWatcher(){
            public void beforeTextChanged(CharSequence s,int start,int count,int after){}
            public void onTextChanged(CharSequence s,int start,int before,int count){}
            public void afterTextChanged(Editable s){filter(false);}
        });
        sheet.setContentView(box);
    }
    void show(){
        filter(true);
        Window w=sheet.getWindow();
        w.setBackgroundDrawable(new ColorDrawable(Color.TRANSPARENT));
        w.setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_STATE_ALWAYS_HIDDEN
                |WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE);
        sheet.show();
        int width=home.getResources().getDisplayMetrics().widthPixels;
        w.setLayout(Math.min(width-u.dp(24),u.dp(500)),WindowManager.LayoutParams.WRAP_CONTENT);
    }
    private void filter(boolean locate){
        rows.clear();
        String query=search.getText().toString().trim();
        ArrayList<Local.Episode> all=Local.library;
        for(Local.Episode ep:all)if(Local.matches(ep,query))rows.add(ep);
        summary.setText(Local.damaged?"暂时无法读取":all.isEmpty()?"支持 JSON 和 XML":
                query.isEmpty()?"已保存 "+all.size()+" 集":"找到 "+rows.size()+" 集");
        search.setVisibility(all.isEmpty()?View.GONE:View.VISIBLE);
        clear.setVisibility((!all.isEmpty()||Local.damaged)&&query.isEmpty()?View.VISIBLE:View.GONE);
        empty.setText(Local.damaged?"上一次的弹幕库暂时无法打开。\n请先重试，清空后需重新导入。":
                all.isEmpty()?"从浏览器导出弹幕 JSON，\n或选取本地 XML，就能在这里选集。":
                "没有找到分集，试试更短的片名");
        empty.setVisibility(rows.isEmpty()?View.VISIBLE:View.GONE);
        list.setVisibility(rows.isEmpty()?View.GONE:View.VISIBLE);
        list.getLayoutParams().height=u.dp(Math.min(360,rows.size()*82+12));
        list.requestLayout();notifyDataSetChanged();
        int current=locate?rows.indexOf(Local.chosen):0;
        list.setSelection(Math.max(0,current));
    }
    private void remove(Local.Episode target){
        boolean all=target==null;
        String what=all?"清空本机弹幕库？":"移除这集弹幕？";
        String detail=all?(Local.damaged?"本机保存的全部弹幕":"已保存的 "+Local.library.size()+" 集弹幕"):
                "「"+target.name+"」";
        detail+="和对应进度将被移除，原文件会保留。";
        if(Local.chosen!=null&&(all||Local.chosen==target))detail+="\n当前将切换到内置示例。";
        AlertDialog confirm=home.dialog().setTitle(what).setMessage(detail).setNegativeButton("取消",null)
                .setPositiveButton(all?"全部清空":"移除",(d,i)->{
                    Local.remove(home,target,(result,error)->{
                        if(!home.alive())return;
                        home.refresh();
                        if(error!=null){u.tell(error);return;}
                        if(!sheet.isShowing())return;
                        if(all){sheet.dismiss();u.tell("已清空本机弹幕库");return;}
                        int first=list.getFirstVisiblePosition();
                        if(Local.library.isEmpty())search.setText("");
                        filter(false);list.setSelection(Math.max(0,Math.min(first,rows.size()-1)));
                    });
                }).show();
        confirm.getButton(AlertDialog.BUTTON_POSITIVE).setTextColor(danger);
    }
    @Override public int getCount(){return rows.size();}
    @Override public Local.Episode getItem(int position){return rows.get(position);}
    @Override public long getItemId(int position){return position;}
    @Override public View getView(int position,View recycled,ViewGroup parent){
        Cell cell=recycled==null?new Cell():(Cell)recycled.getTag();
        Local.Episode ep=getItem(position);boolean active=ep==Local.chosen;
        cell.name.setText(ep.name);cell.name.setTextColor(active?u.accent:u.ink);
        String resume=ep.resumeSec>0?"  ·  上次 "+Track.time(Math.round(ep.resumeSec*1000)):"";
        cell.meta.setText((active?"当前  ·  ":"")+ep.rows.size()+" 条"+resume);
        cell.meta.setTextColor(active?u.accent:u.sub);
        u.touch(cell.body,u.bg(active?u.soft:u.surface,14),()->{sheet.dismiss();home.choose(ep);});
        cell.drop.setContentDescription("移除 "+ep.name);
        cell.drop.setOnClickListener(v->remove(ep));
        return cell.row;
    }
    private final class Cell {
        final LinearLayout row=u.box(true),body=u.box(false);
        final TextView name=u.text("",15,u.ink,true),meta=u.text("",12,u.sub,false),drop=u.text("移除",13,u.sub,false);
        Cell(){
            row.setTag(this);u.pad(row,0,4);u.flex(row,body,0);
            u.pad(body,10,10);body.setMinimumHeight(u.dp(64));
            name.setMaxLines(2);name.setEllipsize(TextUtils.TruncateAt.END);
            body.addView(name);u.add(body,meta,5);
            drop.setGravity(Gravity.CENTER);drop.setMinWidth(u.dp(48));drop.setMinHeight(u.dp(48));row.addView(drop);
        }
    }
}
