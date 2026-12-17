package me.qoin.pq;
import java.io.*;
import java.net.*;
import java.nio.*;
import java.nio.file.*;
import java.nio.channels.*;
import java.security.SecureRandom;
import java.util.*;
import javax.crypto.*;
import javax.crypto.spec.*;
import org.bouncycastle.pqc.crypto.mlkem.*;
import org.bouncycastle.pqc.crypto.mldsa.*;
import com.sun.net.httpserver.HttpServer;

/** Local test replica, explicit peer key pinning. No wallet or remote write RPC. */
public final class Peer {
 static final int K=1568,S=Spend.SIGNATURE_BYTES;
 static final SecureRandom rng=new SecureRandom();
 static byte[] crypt(int op,byte[] secret,byte[] pk,byte[] capsule,byte[] data)throws Exception{
  byte[] aad=Lab.domain("replica",Spend.join(pk,capsule));
  byte[] key=Frost.shake(Spend.join(aad,secret),32);
  try{
   Cipher c=Cipher.getInstance("AES/GCM/NoPadding");
   c.init(op,new SecretKeySpec(key,"AES"),new GCMParameterSpec(128,Arrays.copyOf(Spend.hash(512,aad),12)));
   c.updateAAD(aad);return c.doFinal(data);
  }finally{Arrays.fill(secret,(byte)0);Arrays.fill(key,(byte)0);}
 }
 static byte[] answer(byte[] pk,byte[] history,MLDSAPrivateKeyParameters node)throws Exception{
  Lab.ok(pk.length==K);
  var enc=new MLKEMGenerator(rng).generateEncapsulated(new MLKEMPublicKeyParameters(MLKEMParameters.ml_kem_1024,pk));
  try{
   byte[] cap=enc.getEncapsulation();
   byte[] body=Spend.join(cap,crypt(Cipher.ENCRYPT_MODE,enc.getSecret(),pk,cap,history));
   return Spend.join(body,Lab.sign(node,Lab.domain("response",Spend.join(pk,body))));
  }finally{enc.destroy();}
 }
 static byte[] fetch(int port,byte[] pin)throws Exception{
  var gen=new MLKEMKeyPairGenerator();gen.init(new MLKEMKeyGenerationParameters(rng,MLKEMParameters.ml_kem_1024));
  var pair=gen.generateKeyPair();byte[] pk=((MLKEMPublicKeyParameters)pair.getPublic()).getEncoded();
  HttpURLConnection c=(HttpURLConnection)new URI("http://127.0.0.1:"+port+"/lab12").toURL().openConnection(Proxy.NO_PROXY);
  c.setConnectTimeout(3000);c.setReadTimeout(10000);c.setInstanceFollowRedirects(false);c.setDoOutput(true);
  try{
   try(var o=c.getOutputStream()){o.write(pk);}
   Lab.ok(c.getResponseCode()==200);
   try(var in=c.getInputStream()){
    byte[] r=in.readNBytes(Lab.MAX+K+S+17);Lab.ok(r.length>=K+S+16&&r.length<=Lab.MAX+K+S+16);
    byte[] body=Arrays.copyOf(r,r.length-S),cap=Arrays.copyOf(r,K);
    Lab.verify(pin,Lab.domain("response",Spend.join(pk,body)),Arrays.copyOfRange(r,body.length,r.length));
    var dec=new MLKEMExtractor((MLKEMPrivateKeyParameters)pair.getPrivate());
    return crypt(Cipher.DECRYPT_MODE,dec.extractSecret(cap),pk,cap,Arrays.copyOfRange(body,K,body.length));
   }
  }finally{c.disconnect();}
 }
 static byte[] read(Path p)throws IOException{Lab.ok(Files.size(p)<=Lab.MAX);return Files.readAllBytes(p);}
 static void save(Path p,byte[] raw)throws IOException{
  Path t=Files.createTempFile(p.getParent(),"journal",".tmp");
  try{
   try(FileChannel c=FileChannel.open(t,StandardOpenOption.WRITE)){ByteBuffer b=ByteBuffer.wrap(raw);while(b.hasRemaining())c.write(b);c.force(true);}
   Files.move(t,p,StandardCopyOption.ATOMIC_MOVE,StandardCopyOption.REPLACE_EXISTING);
  }finally{Files.deleteIfExists(t);}
 }
 public static void main(String[] a)throws Exception{
  if(a.length<2)throw new IllegalArgumentException("verify FILE | serve DIR PORT [SOURCE_PORT PIN_FILE]");
  if(a[0].equals("verify")){System.out.println(Lab.replay(read(Path.of(a[1]))).summary());return;}
  Lab.ok(a[0].equals("serve")&&(a.length==3||a.length==5));
  Path dir=Files.createDirectories(Path.of(a[1])),p=dir.resolve("history.fqc"),key=dir.resolve("peer.key");
  try(FileChannel lock=FileChannel.open(dir.resolve("lab.lock"),StandardOpenOption.CREATE,StandardOpenOption.WRITE);FileLock l=lock.tryLock()){
   Lab.ok(l!=null);
   if(!Files.exists(key))save(key,((MLDSAPrivateKeyParameters)Spend.generate().getPrivate()).getEncoded());
   var node=new MLDSAPrivateKeyParameters(MLDSAParameters.ml_dsa_87,read(key));
   save(dir.resolve("peer.pub"),node.getPublicKey());
   byte[] history=Files.exists(p)?read(p):new byte[0];
   Lab state=Lab.replay(history);System.out.println(state.summary());
   var current=new java.util.concurrent.atomic.AtomicReference<byte[]>(history);
   var http=HttpServer.create(new InetSocketAddress("127.0.0.1",Integer.parseInt(a[2])),8);
   http.createContext("/lab12",e->{try(e){
    if(!e.getRequestMethod().equals("POST")||!e.getRequestURI().toString().equals("/lab12")){e.sendResponseHeaders(400,-1);return;}
    byte[] req=e.getRequestBody().readNBytes(K+1);if(req.length!=K){e.sendResponseHeaders(400,-1);return;}
    byte[] response=answer(req,current.get(),node);e.sendResponseHeaders(200,response.length);e.getResponseBody().write(response);
   }catch(Exception ignored){}});
   http.start();
   System.out.println("Frostnoise loopback port "+a[2]);System.out.flush();
   byte[] pin=a.length==5?read(Path.of(a[4])):null;
   while(true){
    try{
     if(pin!=null){
      byte[] next=fetch(Integer.parseInt(a[3]),pin);
      if(!Arrays.equals(history,next)){
       Lab.ok(Lab.extendsChain(history,next));Lab checked=Lab.replay(next);
       save(p,next);current.set(next);history=next;System.out.println(checked.summary());
      }
     }
    }catch(Exception x){System.err.println("Peer unreachable or extension rejected");}
    Thread.sleep(3000);
   }
  }
 }
}
