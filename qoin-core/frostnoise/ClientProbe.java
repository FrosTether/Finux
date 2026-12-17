package me.qoin.pq;
import org.bouncycastle.pqc.crypto.mldsa.*;
public class ClientProbe{
 public static void main(String[] a)throws Exception{
  var n=new NodeClient(a[0]);var k=(MLDSAPrivateKeyParameters)Spend.generate().getPrivate();
  System.out.println(n.frostnoise());
  System.out.println(n.register("frosttest",Identity.claim("frosttest",k),Spend.address(k.getPublicKey())));
 }
}
