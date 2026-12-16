package tech.finux.qoinmobile;
import android.os.Bundle;
import android.content.Intent;
import android.net.Uri;
import android.view.WindowManager;
import android.text.InputType;
import android.util.AtomicFile;
import android.util.Base64;
import android.widget.*;
import org.json.JSONObject;
import java.io.*;
import java.security.*;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
public final class MainActivity extends LabActivity{
 final ExecutorService ex=Executors.newSingleThreadExecutor();AtomicFile store;EditText pass,confirm,name;TextView status,identity,claim;Button create,unlock,sign,export,restore;byte[] pending;boolean busy=false;static final int EXPORT=1,RESTORE=2;
 @Override public void onCreate(Bundle b){super.onCreate(b);getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);store=new AtomicFile(new File(getFilesDir(),"vault.qbackup"));start("FINUX / GRAYSONS VAULT","Graysons Vault.","Independent offline QOIN test identity. Not a mainnet wallet. Never use a real-money seed.");
 LinearLayout c=card("Encrypted local vault");status=text(c,store.getBaseFile().exists()?"Encrypted test vault found":"No local wallet",16,ink,true);
 int p=InputType.TYPE_CLASS_TEXT|InputType.TYPE_TEXT_VARIATION_PASSWORD;pass=edit(c,"Dedicated test passphrase (16+ characters)",p);confirm=edit(c,"Repeat passphrase for creation",p);
 create=button(c,"Create new test wallet",()->create());unlock=button(c,"Unlock / verify wallet",()->unlock());identity=text(c,"Address: locked",14,muted,false);identity.setTextIsSelectable(true);
 LinearLayout n=card(".frostchain name");name=edit(n,"yourname.frostchain",InputType.TYPE_CLASS_TEXT|InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS);sign=button(n,"Sign local name request",()->signName());claim=text(n,"No registered name. Signed requests are local proof only.",14,muted,false);claim.setTextIsSelectable(true);
 LinearLayout r=card("Encrypted backup and restore");text(r,"Export the encrypted file using Android's document picker (Google Drive if installed, or local storage). Keep the test passphrase separately. Import into an empty vault only. Apple iCloud and paper-seed recovery remain planned; no plaintext private key export.",15,muted,false);
 export=button(r,"Export encrypted backup",()->export());restore=button(r,"Restore encrypted backup",()->restore());refresh();}
 void refresh(){boolean exists=store.getBaseFile().exists();create.setEnabled(!busy&&!exists);restore.setEnabled(!busy&&!exists);unlock.setEnabled(!busy&&exists);sign.setEnabled(!busy&&exists);export.setEnabled(!busy&&exists);}
 char[] password(){char[] p=pass.getText().toString().toCharArray();pass.setText("");if(p.length<16||p.length>256){Arrays.fill(p,'\0');throw new IllegalArgumentException("Use 16–256 characters; choose a unique test passphrase.");}return p;}
 interface Job{String run(char[] p)throws Exception;}
 void job(char[] p,Job work){busy=true;refresh();status.setText("Working…");ex.execute(()->{String result;try{result=work.run(p);}catch(Exception e){result="Operation failed. Check the test passphrase or backup format.";}finally{Arrays.fill(p,'\0');}final String s=result;runOnUiThread(()->{if(!isFinishing()){busy=false;status.setText(s);refresh();}});});}
 void save(byte[] b)throws Exception{FileOutputStream f=store.startWrite();try{f.write(b);store.finishWrite(f);}catch(Exception e){store.failWrite(f);throw e;}}
 void address(KeyPair k)throws Exception{String s=VaultCrypto.address(k.getPublic());runOnUiThread(()->identity.setText("Test address: "+s));}
 void create(){if(store.getBaseFile().exists())return;try{char[] p=password();char[] c=confirm.getText().toString().toCharArray();confirm.setText("");boolean same=Arrays.equals(p,c);Arrays.fill(c,'\0');if(!same){Arrays.fill(p,'\0');toast("Passphrases do not match");return;}job(p,x->{KeyPair k=VaultCrypto.create();byte[] b=VaultCrypto.seal(k,x);VaultCrypto.open(b,x);save(b);address(k);return "Created and verified encrypted test wallet";});}catch(Exception e){toast(e.getMessage());}}
 void unlock(){try{job(password(),p->{KeyPair k=VaultCrypto.open(store.readFully(),p);address(k);return "ML-DSA-87 key pair verified";});}catch(Exception e){toast(e.getMessage());}}
 void signName(){try{String alias=VaultCrypto.alias(name.getText().toString());job(password(),p->{KeyPair k=VaultCrypto.open(store.readFully(),p);String addr=VaultCrypto.address(k.getPublic());byte[] nonce=new byte[16];new SecureRandom().nextBytes(nonce);String msg="QOIN-LOCAL-NAME-V1\n"+alias+"\n"+addr+"\n"+Base64.encodeToString(nonce,Base64.NO_WRAP);byte[] bytes=msg.getBytes(StandardCharsets.UTF_8),sig=VaultCrypto.sign(k.getPrivate(),bytes);if(!VaultCrypto.verify(k.getPublic(),bytes,sig))throw new GeneralSecurityException("signature");JSONObject out=new JSONObject().put("scope","isolated test identity; not registered").put("message",msg).put("public_key",Base64.encodeToString(k.getPublic().getEncoded(),Base64.NO_WRAP)).put("signature",Base64.encodeToString(sig,Base64.NO_WRAP));String proof=out.toString();runOnUiThread(()->{claim.setText(alias+" · signed and verified locally (not registered)");new android.app.AlertDialog.Builder(this).setTitle("Public signed request").setMessage("Share only this public proof. It does not grant ownership of the name.").setPositiveButton("Share", (d,w)->{Intent i=new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT,proof);startActivity(Intent.createChooser(i,"Share test proof"));}).setNegativeButton("Close",null).show();});address(k);return "Name request signed and verified";});}catch(Exception e){toast(e.getMessage());}}
 void export(){Intent i=new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("application/octet-stream").putExtra(Intent.EXTRA_TITLE,"qoin-lab-encrypted.qbackup");startActivityForResult(i,EXPORT);}
 void restore(){if(store.getBaseFile().exists())return;startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*"),RESTORE);}
 @Override protected void onActivityResult(int request,int result,Intent data){super.onActivityResult(request,result,data);if(result!=RESULT_OK||data==null||data.getData()==null||busy)return;Uri uri=data.getData();if(request==EXPORT){try{byte[] b=store.readFully();try(OutputStream out=getContentResolver().openOutputStream(uri,"w")){if(out==null)throw new IOException();out.write(b);}status.setText("Encrypted backup exported");}catch(Exception e){toast("Export failed");}}else if(request==RESTORE&&!store.getBaseFile().exists()){try{android.widget.EditText e=new android.widget.EditText(this);e.setInputType(InputType.TYPE_CLASS_TEXT|InputType.TYPE_TEXT_VARIATION_PASSWORD);e.setHint("Backup test passphrase");new android.app.AlertDialog.Builder(this).setTitle("Unlock encrypted backup").setView(e).setNegativeButton("Cancel",null).setPositiveButton("Restore",(d,w)->{char[] p=e.getText().toString().toCharArray();e.setText("");if(p.length<16||p.length>256){Arrays.fill(p,'\0');toast("Invalid passphrase length");return;}job(p,x->{byte[] b;try(InputStream in=getContentResolver().openInputStream(uri);ByteArrayOutputStream out=new ByteArrayOutputStream()){if(in==null)throw new IOException();byte[] buf=new byte[4096];int n;while((n=in.read(buf))!=-1){if(out.size()+n>32768)throw new IOException();out.write(buf,0,n);}b=out.toByteArray();}KeyPair k=VaultCrypto.open(b,x);if(store.getBaseFile().exists())throw new IOException();save(b);address(k);return "Restored and verified test wallet";});}).show();}catch(Exception e){toast("Restore failed");}}}
 @Override protected void onStop(){pass.setText("");confirm.setText("");super.onStop();}
 @Override protected void onDestroy(){ex.shutdownNow();super.onDestroy();}
}
