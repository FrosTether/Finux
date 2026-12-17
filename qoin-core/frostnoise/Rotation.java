package me.qoin.pq;
import java.nio.channels.*;
import java.nio.file.*;
import java.util.*;
import org.bouncycastle.pqc.crypto.mldsa.*;

/** Offline operator-assisted change of pinned node identity. No wallet keys. */
public final class Rotation {
 static final int N=Spend.PUBLIC_BYTES;
 static final int S=Spend.SIGNATURE_BYTES;
 static String fingerprint(byte[] pub){Lab.ok(pub.length==N);return Spend.hex(Spend.hash(512,Lab.domain("peer-pin",pub)));}
 static MLDSAPrivateKeyParameters load(Path dir)throws Exception{
  byte[] raw=Peer.read(dir.resolve("peer.key"));
  try{Lab.ok(raw.length==Spend.SECRET_BYTES);return new MLDSAPrivateKeyParameters(MLDSAParameters.ml_dsa_87,raw);}
  finally{Arrays.fill(raw,(byte)0);}
 }
 static void stage(Path current,Path next)throws Exception{
  try(FileChannel c=FileChannel.open(current.resolve("lab.lock"),StandardOpenOption.WRITE);FileLock lock=c.tryLock()){
   Lab.ok(lock!=null&&!Files.exists(next));
   var old=load(current);
   Lab.ok(Arrays.equals(old.getPublicKey(),Peer.read(current.resolve("peer.pub"))));
   Path history=current.resolve("history.fqc");
   byte[] bytes=Files.exists(history)?Peer.read(history):new byte[0];
   Lab.replay(bytes);
   var fresh=(MLDSAPrivateKeyParameters)Spend.generate().getPrivate();
   byte[] pair=Spend.join(old.getPublicKey(),fresh.getPublicKey());
   byte[] cert=Spend.join(pair,Lab.sign(old,Lab.domain("peer-retire",pair)),Lab.sign(fresh,Lab.domain("peer-accept",pair)));
   Files.createDirectory(next);
   byte[] secret=fresh.getEncoded();
   try{Peer.save(next.resolve("peer.key"),secret);}finally{Arrays.fill(secret,(byte)0);}
   Peer.save(next.resolve("peer.pub"),fresh.getPublicKey());
   Peer.save(next.resolve("history.fqc"),bytes);
   Peer.save(next.resolve("transition.bin"),cert);
   System.out.println(fingerprint(fresh.getPublicKey()));
  }
 }
 static void repin(Path pin,byte[] cert,String expected)throws Exception{
  Lab.ok(cert.length==2*(N+S));
  byte[] pair=Arrays.copyOf(cert,2*N),old=Arrays.copyOf(pair,N),fresh=Arrays.copyOfRange(pair,N,2*N);
  Lab.ok(!Arrays.equals(old,fresh)&&fingerprint(fresh).equals(expected));
  Lab.verify(old,Lab.domain("peer-retire",pair),Arrays.copyOfRange(cert,2*N,2*N+S));
  Lab.verify(fresh,Lab.domain("peer-accept",pair),Arrays.copyOfRange(cert,2*N+S,cert.length));
  Lab.ok(pin.getFileName().toString().equals("source.pin")&&!Files.isSymbolicLink(pin));
  try(FileChannel c=FileChannel.open(pin.resolveSibling("lab.lock"),StandardOpenOption.CREATE,StandardOpenOption.WRITE);FileLock lock=c.tryLock()){
   Lab.ok(lock!=null&&Arrays.equals(Peer.read(pin),old));
   Peer.save(pin.toAbsolutePath(),fresh);
  }
 }
 public static void main(String[] a)throws Exception{
  if(a.length==3&&a[0].equals("rotate-peer"))stage(Path.of(a[1]),Path.of(a[2]));
  else if(a.length==4&&a[0].equals("repin-peer"))repin(Path.of(a[1]),Peer.read(Path.of(a[2])),a[3]);
  else throw new IllegalArgumentException("rotate-peer SOURCE_DIR NEW_DIR | repin-peer DIR/source.pin TRANSITION EXPECTED_FINGERPRINT");
 }
}
