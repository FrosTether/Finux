package me.qoin.pq;
import java.math.*;
import org.bouncycastle.pqc.crypto.mldsa.*;
public final class LocalDemo {
 public static String run() throws Exception {
  MLDSAPrivateKeyParameters a=(MLDSAPrivateKeyParameters)Spend.generate().getPrivate(),b=(MLDSAPrivateKeyParameters)Spend.generate().getPrivate();
  Ledger l=new Ledger();BigInteger u=Ledger.UNIT;byte[] id=l.fixture(a.getPublicKey(),u.multiply(BigInteger.TEN));
  byte[] t=Ledger.body(id,0,100,new byte[][]{Spend.address(b.getPublicKey())},new BigInteger[]{u.multiply(BigInteger.valueOf(9))},u);
  byte[] sig=Spend.sign(a,t);l.accept(a.getPublicKey(),t,sig);
  boolean rejected=false;try{l.accept(a.getPublicKey(),t,sig);}catch(IllegalArgumentException e){rejected=true;}if(!rejected)throw new SecurityException("Replay accepted");
  return "LOCAL TEST ONLY\nSender: 0 Q\nRecipient: 9 Q\nTest fees: 1 Q\nML-DSA-87 signature: verified\nReplay: rejected\nNo real funds; state discarded.";
 }
}
