package me.qoin.pq;
import static org.junit.Assert.*;
import org.junit.Test;
import java.math.BigInteger;
import java.util.Random;
public class WorkTest {
 @Test public void differential(){
  Random rng=new Random(66);byte[] b=new byte[32];
  for(long d:new long[]{1,2,3,255,256,65535,65536,0xffffffffL}){
   for(int i=0;i<256;i++){
    rng.nextBytes(b);
    if(i%2==0)java.util.Arrays.fill(b,0,2,(byte)0);
    assertEquals(new BigInteger(1,b).multiply(BigInteger.valueOf(d)).bitLength()<=256,WorkTarget.accepts(b,d));
   }
  }
  java.util.Arrays.fill(b,(byte)-1);b[0]=0;b[1]=0;assertTrue(WorkTarget.accepts(b,65536));
  b[1]=1;assertFalse(WorkTarget.accepts(b,65536));
 }
}
