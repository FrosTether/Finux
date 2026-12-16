package tech.finux.qoin.preview;
import android.app.Activity;
import android.os.Bundle;
import android.content.Intent;
import android.net.Uri;
import android.content.ActivityNotFoundException;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.content.res.Configuration;
import android.view.Gravity;
import android.widget.*;
public final class MainActivity extends Activity {
 int ink,muted,accent,bg,panel;
 LinearLayout root;
 @Override public void onCreate(Bundle b){super.onCreate(b);
 boolean dark=(getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK)==Configuration.UI_MODE_NIGHT_YES;
 bg=Color.parseColor(dark?"#091321":"#F1F5FA");panel=Color.parseColor(dark?"#112235":"#FFFFFF");ink=Color.parseColor(dark?"#EDF6FF":"#13263C");muted=Color.parseColor(dark?"#B9C9DC":"#43576D");accent=Color.parseColor(dark?"#8CEBF2":"#006B83");
 getWindow().setStatusBarColor(bg);getWindow().setNavigationBarColor(bg);
 getWindow().getDecorView().setSystemUiVisibility(dark?0:android.view.View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR|android.view.View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);
 ScrollView scroll=new ScrollView(this);scroll.setFillViewport(true);scroll.setBackgroundColor(bg);
 root=new LinearLayout(this);root.setOrientation(LinearLayout.VERTICAL);root.setPadding(dp(22),dp(22),dp(22),dp(30));scroll.addView(root);
 text(root,"FINUX.TECH / NEW QOIN",13,accent,true);text(root,"Fungible Sound.\nQOIN.",40,ink,true);
 text(root,"Pre-launch companion · zero premine · no mainnet Block 1",15,muted,false);
 card("Qoiner","Core research and optional sound modes. Production mining is not available.","https://get.finux.tech/qoiner/");
 card("Graysons Vault","Self-custody design, .frostchain names and recovery methods. This preview never accepts keys or wallet passwords.","https://get.finux.tech/vault/");
 card("IceLynx","Read-only network status. No fabricated block height or balance.","https://get.finux.tech/icelynx/");
 card("Theft Lab","Authorized security research and proposed bounty.","https://get.finux.tech/theft/");
 text(root,"Independent Qnero project. No legacy QNR code or balances. No mining, signing, custody or financial activity in this app.",14,muted,false);
 setContentView(scroll);}
 int dp(int n){return Math.round(n*getResources().getDisplayMetrics().density);}
 void text(LinearLayout l,String s,int size,int color,boolean bold){TextView v=new TextView(this);v.setText(s);v.setTextSize(size);v.setTextColor(color);v.setPadding(0,dp(5),0,dp(8));if(bold)v.setTypeface(Typeface.DEFAULT,Typeface.BOLD);l.addView(v);}
 void card(String name,String desc,String url){LinearLayout c=new LinearLayout(this);c.setOrientation(LinearLayout.VERTICAL);c.setPadding(dp(18),dp(14),dp(18),dp(14));GradientDrawable d=new GradientDrawable();d.setColor(panel);d.setCornerRadius(dp(20));c.setBackground(d);LinearLayout.LayoutParams p=new LinearLayout.LayoutParams(-1,-2);p.topMargin=dp(14);root.addView(c,p);text(c,name,24,ink,true);text(c,desc,15,muted,false);Button btn=new Button(this);btn.setText("Open "+name);btn.setAllCaps(false);btn.setTextColor(ink);btn.setOnClickListener(view->{try{startActivity(new Intent(Intent.ACTION_VIEW,Uri.parse(url)));}catch(ActivityNotFoundException e){Toast.makeText(this,"No browser available",Toast.LENGTH_LONG).show();}});c.addView(btn);}
}