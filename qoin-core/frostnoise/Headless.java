package me.qoin.pq;
import java.nio.file.*;import java.util.*;import java.io.*;
import org.bouncycastle.pqc.crypto.mldsa.*;
import org.bouncycastle.crypto.digests.SHA3Digest;
public final class Headless {
 static byte[] bounded(Path p)throws Exception{try(InputStream in=Files.newInputStream(p)){byte[] b=in.readNBytes(Qclouds.SIZE+1);if(b.length!=Qclouds.SIZE)throw new IOException("Invalid record length");return b;}}
 static String archive(Path dir,byte[] raw)throws Exception{
  if(!Qclouds.valid(raw,System.currentTimeMillis()/1000))throw new SecurityException("Invalid local test note");
  Files.createDirectories(dir);String id=Spend.hex(Spend.hash(512,Arrays.copyOfRange(raw,8+Frost.CRED_BYTES,raw.length)));Path target=dir.resolve(id+".qnote");
  if(Files.exists(target)){if(!Qclouds.valid(bounded(target),System.currentTimeMillis()/1000))throw new IOException("Existing record invalid");return id;}
  Path tmp=Files.createTempFile(dir,"note-",".tmp");try{Files.write(tmp,raw);Files.move(tmp,target,StandardCopyOption.ATOMIC_MOVE);}finally{Files.deleteIfExists(tmp);}return id;
 }
 static void check(boolean b){if(!b)throw new AssertionError();}
 static void test()throws Exception{
  var w=(MLDSAPrivateKeyParameters)Spend.generate().getPrivate();var m=(MLDSAPrivateKeyParameters)Spend.generate().getPrivate();
  byte[] c=Frost.issue(w,m.getPublicKey()),r=Frost.recipe(new byte[32]);SHA3Digest d=new SHA3Digest(512);
  for(int i=0;i<2496000;i+=16384){byte[] b=Frost.pcmChunk(r,i,Math.min(16384,2496000-i));d.update(b,0,b.length);}byte[] h=new byte[64];d.doFinal(h,0);
  long n=0;for(;n<2000000;n++){byte[] a=Frost.work(r,m.getPublicKey(),n);if(a[0]==0&&a[1]==0)break;}check(n<2000000);
  long now=System.currentTimeMillis()/1000;byte[] note=Frost.note(m,c,r,n,h),raw=Qclouds.pack(c,note,now);check(Qclouds.valid(raw,now));check(Arrays.equals(r,Qclouds.recipe(raw)));Path dir=Files.createTempDirectory("qclouds-test-");String id=archive(dir,raw);check(id.equals(archive(dir,raw)));check(Arrays.equals(raw,bounded(dir.resolve(id+".qnote"))));byte[] bad=raw.clone();bad[bad.length-1]^=1;check(!Qclouds.valid(bad,now));check(!Qclouds.valid(Arrays.copyOf(raw,raw.length-1),now));check(!Qclouds.valid(raw,now-1));Files.delete(dir.resolve(id+".qnote"));Files.delete(dir);System.out.println("PASS: 7 archive checks (verification, recipe, idempotency, persisted bytes, signature tamper, truncation, future timestamp)");
 }
 public static void main(String[] a)throws Exception{if(a.length==1&&a[0].equals("selftest")){Frostnoise.main(new String[]{"selftest"});test();return;}if(a.length==2&&a[0].equals("import")){System.out.println("Verified local test note: "+archive(Path.of("qclouds-testnet/notes"),bounded(Path.of(a[1]))));return;}if(a.length==2&&a[0].equals("verify")){if(!Qclouds.valid(bounded(Path.of(a[1])),System.currentTimeMillis()/1000))throw new SecurityException("Invalid note");System.out.println("Verified local test note. No spendable reward.");return;}if(a.length==0){Frostnoise.main(new String[0]);return;}throw new IllegalArgumentException("Usage: [selftest|import FILE|verify FILE]");}
}
