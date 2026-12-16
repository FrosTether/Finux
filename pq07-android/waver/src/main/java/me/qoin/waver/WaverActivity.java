package me.qoin.waver;
import android.app.*;import android.os.*;import android.graphics.Color;import android.content.*;import android.view.*;import android.widget.*;import android.text.InputType;
import java.io.*;import java.util.Arrays;import java.util.concurrent.*;
import me.qoin.pq.*;import org.bouncycastle.pqc.crypto.mldsa.*;import org.bouncycastle.crypto.digests.SHA3Digest;
public final class WaverActivity extends Activity{
 private LinearLayout root;private EditText pass,credential;private TextView status;private Button generate,copy,produce;private boolean busy=false;private volatile boolean stop=false;private final ExecutorService exec=Executors.newSingleThreadExecutor();
 private android.util.AtomicFile vault,pub;private byte[] lastNote;
 private TextView text(String s,int n){TextView v=new TextView(this);v.setText(s);v.setTextSize(n);v.setTextColor(0xffe5f2e8);root.addView(v);return v;}
 private Button button(String s){Button b=new Button(this);b.setText(s);root.addView(b);return b;}
 private EditText field(String s,boolean secret){EditText e=new EditText(this);e.setHint(s);e.setTextColor(Color.WHITE);e.setInputType(secret?129:131073);root.addView(e);return e;}
 private void write(android.util.AtomicFile a,byte[] b)throws Exception{FileOutputStream f=a.startWrite();try{f.write(b);a.finishWrite(f);}catch(Exception ex){a.failWrite(f);throw ex;}}
 private void clip(String label,byte[] b){((android.content.ClipboardManager)getSystemService(CLIPBOARD_SERVICE)).setPrimaryClip(ClipData.newPlainText(label,Spend.hex(b)));status.setText(label+" copied. Public data only.");}
 private interface Work{String run()throws Exception;}
 private void job(Work w){if(busy)return;busy=true;stop=false;generate.setEnabled(false);produce.setEnabled(false);copy.setEnabled(false);status.setText("Working…");exec.submit(()->{String r;try{r=w.run();}catch(Exception e){r="Operation rejected. Check passphrase, authorization or cancellation.";}final String s=r;runOnUiThread(()->{if(isDestroyed())return;busy=false;status.setText(s);generate.setEnabled(!vault.getBaseFile().exists());copy.setEnabled(pub.getBaseFile().exists());produce.setEnabled(vault.getBaseFile().exists());});});}
 private char[] take(){char[] p=pass.getText().toString().toCharArray();pass.setText("");return p;}
 @Override public void onCreate(Bundle b){super.onCreate(b);getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);vault=new android.util.AtomicFile(new File(getFilesDir(),"waver.vault"));pub=new android.util.AtomicFile(new File(getFilesDir(),"waver.pub"));ScrollView s=new ScrollView(this);root=new LinearLayout(this);root.setOrientation(1);root.setPadding(32,70,32,48);root.setBackgroundColor(0xff0a1310);s.addView(root);setContentView(s);text("QoinWAVer",36).setTextColor(0xffc9ff78);text("PQ08 / OFFLINE TEST PRODUCTION",16);text("156-second lossless QLC note • ML-DSA-87 miner identity • no wallet spend key • no real QOIN issuance",16);
 pass=field("Miner vault passphrase (12+ characters)",true);generate=button("Create encrypted miner key");copy=button("Copy miner public key");credential=field("Paste Frostchain authorization from My.Qoin",false);produce=button("Produce and compress test note");Button cancel=button("Cancel work");Button export=button("Copy signed test note");status=text("Create a miner key, then authorize its public key in My.Qoin.",16);
 generate.setEnabled(!vault.getBaseFile().exists());copy.setEnabled(pub.getBaseFile().exists());produce.setEnabled(vault.getBaseFile().exists());
 generate.setOnClickListener(v->{if(busy||vault.getBaseFile().exists())return;final char[] p=take();job(()->{try{MLDSAPrivateKeyParameters k=(MLDSAPrivateKeyParameters)Spend.generate().getPrivate();write(vault,Spend.seal(k,p));write(pub,k.getPublicKey());return "Miner encrypted. Copy public key to My.Qoin.";}finally{Arrays.fill(p,'\0');}});});
 copy.setOnClickListener(v->{try{clip("Miner public key",pub.readFully());}catch(Exception e){status.setText("Miner key unavailable");}});
 produce.setOnClickListener(v->{if(busy)return;final char[] p=take();final String c=credential.getText().toString();job(()->{try{
  MLDSAPrivateKeyParameters k=Spend.open(vault.readFully(),p);byte[] pk=k.getPublicKey(),auth=Spend.unhex(c);if(!Frost.authorized(auth,pk,System.currentTimeMillis()/1000))throw new SecurityException();
  byte[] r=Frost.recipe(Spend.random(32));SHA3Digest digest=new SHA3Digest(512);
  for(int i=0;i<2496000;i+=16384){if(stop||Thread.currentThread().isInterrupted())throw new InterruptedException();byte[] block=Frost.pcmChunk(r,i,Math.min(16384,2496000-i));digest.update(block,0,block.length);}
  byte[] h=new byte[64];digest.doFinal(h,0);long nonce=0;for(;nonce<2000000;nonce++){if(stop||Thread.currentThread().isInterrupted())throw new InterruptedException();byte[] work=Frost.work(r,pk,nonce);if(work[0]==0&&work[1]==0)break;}if(nonce==2000000)throw new IOException();
  byte[] note=Frost.note(k,auth,r,nonce,h);lastNote=note;return "TEST NOTE COMPLETE\n156 seconds / "+Frost.MODES[Frost.mode(r)]+" Hz\n9,984,000 PCM bytes → 40-byte deterministic recipe\nSigned note: "+note.length+" bytes (credential separate)\nToy work nonce: "+nonce+"\nAudio SHA3-512: "+Spend.hex(h)+"\nNo spendable reward.";
 }finally{Arrays.fill(p,'\0');}});});
 cancel.setOnClickListener(v->stop=true);export.setOnClickListener(v->{if(!busy&&lastNote!=null)clip("Signed test note",lastNote);});
 }
 @Override protected void onStop(){super.onStop();stop=true;if(pass!=null)pass.setText("");}
 @Override protected void onDestroy(){stop=true;exec.shutdownNow();super.onDestroy();}
}
