package me.qoin.pq;
import java.io.*;
import java.nio.file.*;
import java.util.*;
import java.math.*;
import org.bouncycastle.pqc.crypto.mldsa.*;
public final class Trial {
 static MLDSAPrivateKeyParameters key(){return (MLDSAPrivateKeyParameters)Spend.generate().getPrivate();}
 static void rejects(Runnable c){try{c.run();}catch(RuntimeException e){return;}throw new AssertionError();}
 public static void main(String[] a)throws Exception{
  var user=key();var recipient=key();var miner=key();
  byte[] claim=Identity.claim("trial",user);Path dir=Path.of(a[0]);Files.createDirectories(dir);
  Files.writeString(dir.resolve("claim"),Spend.hex(claim));
  Files.writeString(dir.resolve("duplicate"),Spend.hex(Identity.claim("trial",recipient)));
  byte[] cred=Frost.issue(user,miner.getPublicKey());
  var l=new Lab();long now=Lab.now();
  byte[] first=l.order(user,"artist","claim");
  byte[] b=l.produceAt(miner,cred,first,now,()->false);
  byte[] h=Lab.append(new byte[0],b);
  l.apply(b);Lab.ok(l.lookup("artist").equals(Spend.hex(Spend.address(user.getPublicKey()))));
  System.out.println("First block validated. Waiting for second eligible timestamp.");
  String addr=Spend.hex(Spend.address(recipient.getPublicKey()));
  byte[] payment=l.order(user,addr,"1.25");
  Files.write(dir.resolve("one.fqc"),h);
  rejects(()->l.validate(first));rejects(()->l.apply(b));
  byte[] bad=payment.clone();bad[bad.length-1]^=1;rejects(()->l.validate(bad));
  while(Lab.now()<now+300)Thread.sleep(500);
  byte[] second=l.produce(miner,cred,payment,()->false);
  l.apply(second);rejects(()->l.validate(payment));
  h=Lab.append(h,second);Lab replay=Lab.replay(h);
  Lab.ok(replay.balance(addr).equals(new BigInteger("1250000000000")));
  Files.write(dir.resolve("history.fqc"),h);
  System.out.println("Two blocks, alias, payment 1.25 Q, tamper and double spend tests passed. "+replay.summary());
 }
}
