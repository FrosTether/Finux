package tech.finux.qoinmobile;
import android.app.Activity;
import android.os.Bundle;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.content.res.Configuration;
import android.view.View;
import android.widget.*;
public abstract class LabActivity extends Activity {
 int ink, muted, accent, bg, panel; LinearLayout root;
 void start(String label,String title,String desc){
 boolean dark=(getResources().getConfiguration().uiMode&Configuration.UI_MODE_NIGHT_MASK)==Configuration.UI_MODE_NIGHT_YES;
 ink=Color.parseColor(dark?"#EDF6FF":"#13263C");muted=Color.parseColor(dark?"#B9C9DC":"#43576D");accent=Color.parseColor(dark?"#8CEBF2":"#006B83");bg=Color.parseColor(dark?"#091321":"#F1F5FA");panel=Color.parseColor(dark?"#112235":"#FFFFFF");
 getWindow().setStatusBarColor(bg); getWindow().setNavigationBarColor(bg);
 getWindow().getDecorView().setSystemUiVisibility(dark?0:View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR|View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);
 ScrollView scroll=new ScrollView(this);scroll.setFillViewport(true);scroll.setBackgroundColor(bg);
 root=new LinearLayout(this);root.setOrientation(1);root.setPadding(dp(22),dp(20),dp(22),dp(32));scroll.addView(root);
 text(root,label,13,accent,true);text(root,title,36,ink,true);text(root,desc,15,muted,false);setContentView(scroll);
 }
 int dp(int n){return Math.round(n*getResources().getDisplayMetrics().density);}
 TextView text(LinearLayout l,String s,int size,int color,boolean bold){TextView v=new TextView(this);v.setText(s);v.setTextSize(size);v.setTextColor(color);v.setPadding(0,dp(4),0,dp(8));if(bold)v.setTypeface(Typeface.DEFAULT,Typeface.BOLD);l.addView(v);return v;}
 LinearLayout card(String title){LinearLayout c=new LinearLayout(this);c.setOrientation(1);c.setPadding(dp(18),dp(16),dp(18),dp(16));GradientDrawable d=new GradientDrawable();d.setColor(panel);d.setCornerRadius(dp(18));c.setBackground(d);LinearLayout.LayoutParams p=new LinearLayout.LayoutParams(-1,-2);p.topMargin=dp(16);root.addView(c,p);text(c,title,22,ink,true);return c;}
 Button button(LinearLayout l,String title,Runnable task){Button b=new Button(this);b.setText(title);b.setAllCaps(false);b.setTextColor(Color.parseColor("#006B83"));b.setOnClickListener(v->task.run());l.addView(b);return b;}
 EditText edit(LinearLayout l,String hint,int type){EditText e=new EditText(this);e.setTextColor(ink);e.setHintTextColor(muted);e.setHint(hint);e.setInputType(type);e.setSingleLine(true);l.addView(e);return e;}
 void toast(String s){Toast.makeText(this,s,Toast.LENGTH_LONG).show();}
}
