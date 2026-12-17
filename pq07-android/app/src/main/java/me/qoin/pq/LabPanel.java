package me.qoin.pq;
import android.app.*;
import android.content.*;
import android.widget.*;
import android.util.AtomicFile;
import java.io.*;
import java.util.Arrays;
import java.util.concurrent.*;
import org.bouncycastle.pqc.crypto.mldsa.MLDSAPrivateKeyParameters;

/** Document exchange keeps lab traffic separate from the registry and legacy wallets. */
public final class LabPanel {
 public interface Unlock{MLDSAPrivateKeyParameters get(char[] pass)throws Exception;}
 private final Activity a;
 private final TextView status;
 private final AtomicFile file;
 private final ExecutorService pool;
 private volatile byte[] export;
 private volatile boolean cancelled,busy;
 private final LinearLayout box;
 private Button button(String t){Button b=new Button(a);b.setText(t);b.setAllCaps(false);box.addView(b);return b;}
 private EditText field(String t){EditText e=new EditText(a);e.setHint(t);e.setSingleLine();e.setSaveEnabled(false);box.addView(e);return e;}
 private byte[] history()throws Exception{return file.getBaseFile().exists()?file.readFully():new byte[0];}
 private String save(byte[] data)throws Exception{
  Lab state=Lab.replay(data);if(!Lab.extendsChain(history(),data))throw new IOException();
  FileOutputStream o=file.startWrite();
  try{o.write(data);file.finishWrite(o);}catch(Exception e){file.failWrite(o);throw e;}
  return state.summary();
 }
 private void run(Callable<String> c){
  if(busy)return;busy=true;cancelled=false;status.setText("Checking LAB12…");
  pool.submit(()->{try{String s=c.call();a.runOnUiThread(()->status.setText(s));}
  catch(Exception e){a.runOnUiThread(()->status.setText("Rejected. Check credentials, chain extension, amount, order and 300-second interval."));}
  finally{busy=false;}});
 }
 private void pick(boolean write){
  Intent i=new Intent(write?Intent.ACTION_CREATE_DOCUMENT:Intent.ACTION_OPEN_DOCUMENT);
  i.addCategory(Intent.CATEGORY_OPENABLE);i.setType(write?"application/octet-stream":"*/*");
  if(write)i.putExtra(Intent.EXTRA_TITLE,"Frostnoise.fqc");
  try{a.startActivityForResult(i,write?612:611);}catch(Exception e){status.setText("No document provider");}
 }
 public void stop(){cancelled=true;}
 public boolean result(int id,int code,Intent data){
  if(id!=611&&id!=612)return false;
  if(code==Activity.RESULT_OK&&data!=null&&data.getData()!=null)run(()->{
   if(id==612){try(OutputStream o=a.getContentResolver().openOutputStream(data.getData(),"wt")){o.write(history());}return "Saved public test history.";}
   try(InputStream s=a.getContentResolver().openInputStream(data.getData());ByteArrayOutputStream o=new ByteArrayOutputStream()){
    byte[] buf=new byte[8192];for(int n;(n=s.read(buf))!=-1;){if(n+o.size()>Lab.MAX)throw new IOException();o.write(buf,0,n);}return save(o.toByteArray());
   }
  });return true;
 }
 public LabPanel(Activity activity,LinearLayout l,ExecutorService executor,EditText pass,Unlock unlock,EditText cred){
  a=activity;box=l;pool=executor;file=new AtomicFile(new File(a.getFilesDir(),"isolated12.fqc"));
  status=new TextView(a);status.setTextSize(17);status.setTextColor(0xff9ce6c9);status.setTextIsSelectable(true);
  status.setText("LAB12  /  Transparent test only\nUse disposable keys. No real funds. One order per block.");box.addView(status);
  button("Import & verify .fqc").setOnClickListener(v->pick(false));
  button("Export test chain").setOnClickListener(v->pick(true));
  button("Verify history & show balance").setOnClickListener(v->run(()->{
   Lab state=Lab.replay(history());String result=state.summary();
   if(cred==null){String id=Spend.hex(Spend.address(Identity.parse(new AtomicFile(a.getFileStreamPath("pq09.identity")).readFully()).publicKey));result+="\n"+Lab.fmt(state.balance(id))+" test Q\nReceive at "+id;}return result;
  }));
  if(cred==null){
   EditText dest=field("Recipient address or .qoin.me"),amount=field("Test Q amount");
   button("Review public test payment").setOnClickListener(v->{
    String to=dest.getText().toString().trim(),q=amount.getText().toString().trim();
    if(!q.matches("[0-9]{1,8}(\\.[0-9]{1,12})?")){status.setText("Check amount");return;}
    new AlertDialog.Builder(a).setTitle("Public test payment").setMessage(q+" test Q to\n"+to+"\nOnly sign for a verified recipient.").setPositiveButton("Sign",(d,i)->order(pass,unlock,to,q)).setNegativeButton("Cancel",null).show();
   });
   button("Sign my test name claim").setOnClickListener(v->{try{order(pass,unlock,Identity.parse(new AtomicFile(a.getFileStreamPath("pq09.identity")).readFully()).handle,"claim");}catch(Exception e){status.setText("Create or restore a vault first.");}});
   button("Copy last signed order to Frostoise").setOnClickListener(v->{if(export!=null){((ClipboardManager)a.getSystemService(Context.CLIPBOARD_SERVICE)).setPrimaryClip(ClipData.newPlainText("Public LAB12 order",Spend.hex(export)));status.setText("Paste in Frostoise on the same tip.");}});
  }else{
   EditText pending=field("Optional signed LAB12 order");
   button("Produce next LAB12 block").setOnClickListener(v->{
    if(busy)return;
    String auth=cred.getText().toString(),order=pending.getText().toString().trim();
    char[] p=pass.getText().toString().toCharArray();pass.setText("");
    run(()->{try{byte[] h=history();Lab state=Lab.replay(h);
     byte[] b=state.produce(unlock.get(p),Spend.unhex(auth),order.isEmpty()?new byte[0]:Spend.unhex(order),()->cancelled||Thread.currentThread().isInterrupted());
     if(cancelled)throw new InterruptedException();return save(Lab.append(h,b));
    }finally{Arrays.fill(p,'\0');}});
   });
   button("Stop LAB12 work").setOnClickListener(v->stop());
  }
 }
 private void order(EditText pass,Unlock unlock,String to,String q){
  if(busy)return;export=null;
  char[] p=pass.getText().toString().toCharArray();pass.setText("");
  run(()->{try{Lab l=Lab.replay(history());export=l.order(unlock.get(p),to,q);return "Public order signed for #"+(l.height()+1)+". Copy it to Frostoise.";}finally{Arrays.fill(p,'\0');}});
 }
}
