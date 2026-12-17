package me.qoin.pq;
import java.io.*;
import java.math.*;
import java.nio.*;
import java.nio.charset.StandardCharsets;
import java.time.*;
import java.util.*;
import org.bouncycastle.crypto.params.ParametersWithRandom;
import org.bouncycastle.pqc.crypto.mldsa.*;
import org.bouncycastle.crypto.digests.SHA3Digest;

/** Bounded transparent integration ledger. Never use production keys. */
public final class Lab {
 public static final int LIMIT=64, MAX=LIMIT*32000+64;
 static final byte[] NET=Spend.hash(256,ascii("FINUX/FROSTNOISE/LAB12/300/12/NO-TAIL/1"));
 static final byte[] GEN=Spend.hash(512,Spend.join(NET,ascii("ZERO-PREMINE")));
 static final BigInteger CAP=new BigInteger("33000000000000000000"), FIRST=new BigInteger("13370133700000");
 private final Map<String,BigInteger> balances=new HashMap<>();
 private final Map<String,String> names=new TreeMap<>();
 public String aliases(){return names.keySet().toString();}
 public String lookup(String label){String a=names.get(Identity.canonical(label));ok(a!=null);return a;}
 private byte[] tip=GEN;
 private long time;
 private int height;
 private BigInteger issued=BigInteger.ZERO,reserved=BigInteger.ZERO;
 public int height(){return height;}
 public String tip(){return Spend.hex(tip);}
 public String summary(){return "LAB12 • #"+height+" • "+tip().substring(0,20)+"\nTest issuance "+fmt(issued)+" Q · storage locked "+fmt(reserved)+" Q\n"+aliases();}
 public static String fmt(BigInteger a){return new BigDecimal(a,12).stripTrailingZeros().toPlainString();}
 public BigInteger balance(String a){return balances.getOrDefault(a,BigInteger.ZERO);}
 public static long now(){return System.currentTimeMillis()/1000;}
 static void ok(boolean b){if(!b)throw new IllegalArgumentException("Invalid LAB12 record");}
 static byte[] ascii(String s){return s.getBytes(StandardCharsets.US_ASCII);}
 static byte[] num(long n){return ByteBuffer.allocate(8).putLong(n).array();}
 static byte[] take(ByteBuffer b,int n){ok(n>=0&&n<=b.remaining());byte[] a=new byte[n];b.get(a);return a;}
 static byte[] domain(String purpose,byte[] data){return Spend.join(NET,ascii(purpose+"\0"),data);}
 static byte[] sign(MLDSAPrivateKeyParameters k,byte[] m)throws Exception{
  MLDSASigner s=new MLDSASigner();s.init(true,new ParametersWithRandom(k,new java.security.SecureRandom()));s.update(m,0,m.length);return s.generateSignature();
 }
 static void verify(byte[] pk,byte[] m,byte[] sig){
  MLDSASigner v=new MLDSASigner();v.init(false,new MLDSAPublicKeyParameters(MLDSAParameters.ml_dsa_87,pk));v.update(m,0,m.length);ok(v.verifySignature(sig));
 }
 public byte[] order(MLDSAPrivateKeyParameters k,String dest,String q)throws Exception{
  boolean claim=q.equals("claim");
  byte[] to=claim?ascii(Identity.canonical(dest)):Spend.unhex(dest.endsWith(".qoin.me")?lookup(dest):dest);
  BigInteger value=claim?BigInteger.ZERO:new BigDecimal(q).movePointRight(12).toBigIntegerExact();
  ok(claim||(q.matches("[0-9]{1,8}(\\.[0-9]{1,12})?")&&value.signum()>0&&value.compareTo(CAP)<=0&&to.length==64));
  byte[] n=value.toByteArray();
  byte[] body=Spend.join(tip,k.getPublicKey(),new byte[16-n.length],n,to);
  byte[] tx=Spend.join(body,sign(k,domain("order",body)));validate(tx);return tx;
 }
 Runnable validate(byte[] tx){
  if(tx.length==0)return ()->{};
  ok(tx.length<=7400);
  ByteBuffer b=ByteBuffer.wrap(tx);ok(Arrays.equals(take(b,64),tip));
  byte[] pk=take(b,Spend.PUBLIC_BYTES);String from=Spend.hex(Spend.address(pk));
  BigInteger amount=new BigInteger(1,take(b,16));
  byte[] target=take(b,b.remaining()-Spend.SIGNATURE_BYTES);
  verify(pk,domain("order",Arrays.copyOf(tx,tx.length-Spend.SIGNATURE_BYTES)),take(b,Spend.SIGNATURE_BYTES));
  if(amount.signum()==0){
   String label=new String(target,StandardCharsets.US_ASCII);
   ok(label.equals(Identity.canonical(label))&&!names.containsKey(label)&&!names.containsValue(from));
   return ()->names.put(label,from);
  }
  String dest=Spend.hex(target);ok(target.length==64&&!dest.equals(from)&&amount.compareTo(balance(from))<=0);
  return ()->{balances.put(from,balance(from).subtract(amount));credit(dest,amount);};
 }
 void credit(String id,BigInteger amount){balances.put(id,balance(id).add(amount));}
 static int epoch(long t){
  LocalDate d=Instant.ofEpochSecond(t).atZone(ZoneOffset.UTC).toLocalDate(),a=LocalDate.of(2026,1,1);
  int e=0;while(!d.isBefore(a=a.plusMonths(68).plusDays(1)))e++;return e;
 }
 byte[] recipe(long stamp,byte[] tx,byte[] cred){
  byte[] seed=Frost.shake(Spend.join(ascii("FINUX/Q1337/CHALLENGE/V1\0"),NET,tip,num(height+1),num(epoch(stamp))),64);
  return Frost.recipe(Frost.shake(domain("production",Spend.join(seed,num(stamp),Spend.hash(512,tx),Spend.hash(512,cred))),32));
 }
 public interface Stop{boolean cancel();}
 public byte[] produce(MLDSAPrivateKeyParameters miner,byte[] cred,byte[] tx,Stop stop)throws Exception{
  return produceAt(miner,cred,tx,now(),stop);
 }
 byte[] produceAt(MLDSAPrivateKeyParameters miner,byte[] cred,byte[] tx,long stamp,Stop stop)throws Exception{
  ok(height<LIMIT&&stamp>=time+300&&stamp<=now());validate(tx);
  byte[] key=miner.getPublicKey();ok(Frost.authorized(cred,key,stamp));
  byte[] r=recipe(stamp,tx,cred);SHA3Digest digest=new SHA3Digest(512);
  for(int i=0;i<2496000;i+=16384){
   if(stop.cancel())throw new InterruptedException();
   byte[] pcm=Frost.pcmChunk(r,i,Math.min(16384,2496000-i));digest.update(pcm,0,pcm.length);
  }
  byte[] hash=new byte[64];digest.doFinal(hash,0);
  for(long n=0;n<2000000;n++){
   if(stop.cancel())throw new InterruptedException();
   byte[] w=Frost.work(r,key,n);
   if(WorkTarget.accepts(w,65536))return Spend.join(num(stamp),cred,Frost.note(miner,cred,r,n,hash),tx);
  }
  throw new IOException("Work limit");
 }
 void apply(byte[] block){
  ok(height<LIMIT&&block.length>=Qclouds.SIZE&&block.length<=Qclouds.SIZE+7400);
  long stamp=ByteBuffer.wrap(block).getLong();ok(stamp>=Math.max(1767225600L,time+300)&&stamp<=now());
  byte[] note=Arrays.copyOf(block,Qclouds.SIZE),cred=Arrays.copyOfRange(note,8,8+Frost.CRED_BYTES),tx=Arrays.copyOfRange(block,Qclouds.SIZE,block.length);
  ok(Arrays.equals(recipe(stamp,tx,cred),Qclouds.recipe(note)));
  Runnable effect=validate(tx);ok(Qclouds.valid(note,now()));
  BigInteger pay=FIRST.shiftRight(epoch(stamp)).min(CAP.subtract(issued)),storage=pay.divide(BigInteger.TEN);
  effect.run();
  credit(Spend.hex(Spend.address(Arrays.copyOf(cred,Spend.PUBLIC_BYTES))),pay.subtract(storage));
  issued=issued.add(pay);reserved=reserved.add(storage);
  tip=Spend.hash(512,domain("block",Spend.join(tip,block)));time=stamp;height++;
 }
 public static byte[] append(byte[] history,byte[] block){
  return Spend.join(history,ByteBuffer.allocate(4).putInt(block.length).array(),block);
 }
 public static Lab replay(byte[] bytes){
  ok(bytes.length<=MAX);Lab s=new Lab();ByteBuffer b=ByteBuffer.wrap(bytes);
  while(b.hasRemaining()){int length=b.getInt();ok(length<=32000);s.apply(take(b,length));}
  return s;
 }
 public static boolean extendsChain(byte[] old,byte[] proposed){
  return proposed.length>old.length&&Arrays.equals(old,Arrays.copyOf(proposed,old.length));
 }
}
