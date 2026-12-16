package tech.finux.qoinmobile;
import android.os.Bundle;
import android.os.PowerManager;
import android.os.Build;
import android.os.SystemClock;
import android.widget.*;
import java.security.SecureRandom;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.Executors;
import java.util.concurrent.ExecutorService;
public final class MainActivity extends LabActivity{
 final ExecutorService executor=Executors.newSingleThreadExecutor();final AtomicBoolean stop=new AtomicBoolean(true);
 Button run,halt;TextView stats,proof;volatile boolean active=false;
 @Override public void onCreate(Bundle b){super.onCreate(b);start("FINUX / QOINER","Qoiner.","Real local proof-of-work exercise · not Qnero consensus · no rewards or network mining.");
 LinearLayout c=card("Local work");stats=text(c,"Ready · target 16 leading zero bits",16,ink,true);run=button(c,"Start bounded work test",()->begin());halt=button(c,"Stop",()->stop.set(true));halt.setEnabled(false);
 LinearLayout p=card("Verified checkpoint fixture");proof=text(p,"No work proof yet.",14,muted,false);proof.setTextIsSelectable(true);
 text(card("Safety"),"One worker thread, 15-second limit, stops when app leaves foreground or device reports severe thermal status. Test difficulty is deliberately low; no balance or block height is minted.",15,muted,false);}
 void begin(){if(active)return;active=true;stop.set(false);run.setEnabled(false);halt.setEnabled(true);stats.setText("Working…");proof.setText("Searching a fresh random challenge.");
 executor.execute(()->{try{byte[] challenge=new byte[32];new SecureRandom().nextBytes(challenge);long start=SystemClock.elapsedRealtime(),n=0;byte[] result=null;boolean hot=false;
 PowerManager pm=(PowerManager)getSystemService(POWER_SERVICE);
 while(!stop.get()&&SystemClock.elapsedRealtime()-start<15000&&n<2000000){if((n&1023)==0&&Build.VERSION.SDK_INT>=29&&pm.getCurrentThermalStatus()>=PowerManager.THERMAL_STATUS_SEVERE){hot=true;break;}
 byte[] h=Work.hash(challenge,n);if(Work.meets(h)){result=h;break;}n++;}
 long ms=Math.max(1,SystemClock.elapsedRealtime()-start);
 String message;String details;
 if(result!=null&&Work.verify(challenge,n,result)){message="Verified work · "+(n+1)+" attempts / "+ms+" ms";details="Network: isolated-work-fixture\nChallenge: "+Work.hex(challenge)+"\nNonce: "+n+"\nSHA-256: "+Work.hex(result)+"\nTape A: candidate digest\nTape B: recomputed digest matches\nIssued QOIN: none";}else{message=hot?"Stopped: severe thermal status":stop.get()?"Stopped":"Time / work limit reached";details="No proof produced. No issued credits.";}
 final String m=message,d=details;runOnUiThread(()->{if(!isFinishing()){stats.setText(m);proof.setText(d);}});
 }catch(Exception e){runOnUiThread(()->stats.setText("Work test failed"));}finally{runOnUiThread(()->{active=false;run.setEnabled(true);halt.setEnabled(false);});}});}
 @Override protected void onStop(){stop.set(true);super.onStop();}
 @Override protected void onDestroy(){stop.set(true);executor.shutdownNow();super.onDestroy();}
}
