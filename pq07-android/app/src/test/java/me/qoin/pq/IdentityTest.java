package me.qoin.pq;
import org.junit.Test;
import static org.junit.Assert.*;
import org.bouncycastle.pqc.crypto.mldsa.MLDSAPrivateKeyParameters;
public class IdentityTest {
 @Test public void canonicalNames(){assertEquals("voluntaryistj.qoin.me",Identity.canonical(" VoluntaryistJ.QOIN.ME "));assertEquals("abc.qoin.me",Identity.canonical("abc"));for(String s:new String[]{"ab","-abc","abc-","abc..qoin.me","аbc","a b c"}){try{Identity.canonical(s);fail(s);}catch(IllegalArgumentException expected){}}}
 @Test public void restoreOriginalKeyAndRejectWrongPassword()throws Exception{char[] p="long test passphrase for alpha".toCharArray();MLDSAPrivateKeyParameters k=(MLDSAPrivateKeyParameters)Spend.generate().getPrivate();byte[] raw=Identity.create("voluntaryistj",k,Spend.seal(k,p));Identity i=Identity.parse(raw);assertEquals("voluntaryistj.qoin.me",i.handle);assertArrayEquals(k.getPublicKey(),i.unlock(p).getPublicKey());try{i.unlock("wrong passphrase for alpha".toCharArray());fail();}catch(Exception expected){}raw[20]^=1;try{Identity.parse(raw);fail();}catch(Exception expected){}}
 @Test public void mismatchedVaultFails()throws Exception{char[] p="long test passphrase for alpha".toCharArray();MLDSAPrivateKeyParameters a=(MLDSAPrivateKeyParameters)Spend.generate().getPrivate(),b=(MLDSAPrivateKeyParameters)Spend.generate().getPrivate();Identity i=Identity.parse(Identity.create("alice",a,Spend.seal(b,p)));try{i.unlock(p);fail();}catch(SecurityException expected){}}
}
