package me.qoin.pq;
import java.nio.*;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Arrays;
import org.bouncycastle.crypto.params.ParametersWithRandom;
import org.bouncycastle.pqc.crypto.mldsa.*;
import org.bouncycastle.crypto.digests.SHAKEDigest;

/** Offline testnet production credential. No spend authority or on-chain registration. */
public final class Frost {
 private static final byte[] DOMAIN="FINUX/PQ08/PRODUCTION/TESTONLY\0".getBytes(StandardCharsets.US_ASCII);
 private static final byte[] NOTE="FINUX/PQ08/NOTE/TESTONLY\0".getBytes(StandardCharsets.US_ASCII);
 public static final int CRED_BYTES=2*Spend.PUBLIC_BYTES+Spend.SIGNATURE_BYTES+8;
 private static byte[] signature(MLDSAPrivateKeyParameters k,byte[] domain,byte[] data)throws Exception{
  MLDSASigner s=new MLDSASigner();s.init(true,new ParametersWithRandom(k,new java.security.SecureRandom()));s.update(domain,0,domain.length);s.update(data,0,data.length);return s.generateSignature();
 }
 private static boolean verify(byte[] pub,byte[] domain,byte[] data,byte[] sig){
  try{MLDSASigner s=new MLDSASigner();s.init(false,new MLDSAPublicKeyParameters(MLDSAParameters.ml_dsa_87,pub));s.update(domain,0,domain.length);s.update(data,0,data.length);return s.verifySignature(sig);}catch(Exception e){return false;}
 }
 public static byte[] issue(MLDSAPrivateKeyParameters wallet,byte[] miner)throws Exception{
  if(miner.length!=Spend.PUBLIC_BYTES)throw new IllegalArgumentException("Miner public key");
  long expires=System.currentTimeMillis()/1000+86400*7;
  byte[] body=Spend.join(wallet.getPublicKey(),miner,ByteBuffer.allocate(8).putLong(expires).array());
  return Spend.join(body,signature(wallet,DOMAIN,body));
 }
 public static boolean authorized(byte[] c,byte[] miner,long now){
  if(c.length!=CRED_BYTES||miner.length!=Spend.PUBLIC_BYTES)return false;
  int n=2*Spend.PUBLIC_BYTES+8;
  byte[] w=Arrays.copyOfRange(c,0,Spend.PUBLIC_BYTES);
  long expires=ByteBuffer.wrap(c,2*Spend.PUBLIC_BYTES,8).getLong();
  return expires>now&&expires-now<=86400*7L&&MessageDigest.isEqual(miner,Arrays.copyOfRange(c,Spend.PUBLIC_BYTES,2*Spend.PUBLIC_BYTES))&&verify(w,DOMAIN,Arrays.copyOf(c,n),Arrays.copyOfRange(c,n,c.length));
 }
 public static byte[] shake(byte[] b,int n){SHAKEDigest d=new SHAKEDigest(256);d.update(b,0,b.length);byte[] out=new byte[n];d.doFinal(out,0,n);return out;}
 /** Fixed-point triangle-wave synthesis, 16 kHz stereo, 156 seconds. Exact from recipe. */
 public static byte[] recipe(byte[] challenge){if(challenge.length!=32)throw new IllegalArgumentException();return Spend.join("QLC156V1".getBytes(StandardCharsets.US_ASCII),challenge);}
 public static int mode(byte[] r){for(int counter=0;;counter++){byte[] b=shake(Spend.join(r,ByteBuffer.allocate(4).putInt(counter).array()),32);for(byte v:b){int x=v&255;if(x<252)return x%9;}}}
 public static final int[] MODES={174,285,396,417,528,639,741,852,963};
 private static int wave(long phase){int p=(int)(phase&65535);return p<32768?p-16384:49152-p;}
 public static byte[] pcmChunk(byte[] r,int start,int count){
  if(r.length!=40||!Arrays.equals(Arrays.copyOf(r,8),"QLC156V1".getBytes(StandardCharsets.US_ASCII))||start<0||count<0||count>16384||start+count>2496000)throw new IllegalArgumentException("recipe");
  long f=MODES[mode(r)];ByteBuffer b=ByteBuffer.allocate(count*4).order(ByteOrder.LITTLE_ENDIAN);
  for(int i=start;i<start+count;i++){long l=(long)i*f*65536/16000,rr=(long)i*(f*100+1111)*65536/1600000;int env=Math.min(1600,Math.min(i,2495999-i));b.putShort((short)(wave(l)*env/6400));b.putShort((short)(wave(rr)*env/6400));}return b.array();
 }
 public static byte[] note(MLDSAPrivateKeyParameters miner,byte[] credential,byte[] recipe,long nonce,byte[] audioHash)throws Exception{
  if(!authorized(credential,miner.getPublicKey(),System.currentTimeMillis()/1000)||audioHash.length!=64)throw new IllegalArgumentException("Production not authorized");
  byte[] body=Spend.join(Spend.hash(512,credential),recipe,audioHash,ByteBuffer.allocate(8).putLong(nonce).array());
  return Spend.join(body,signature(miner,NOTE,body));
 }
 public static byte[] work(byte[] r,byte[] miner,long nonce){return shake(Spend.join(NOTE,r,Spend.hash(512,miner),ByteBuffer.allocate(8).putLong(nonce).array()),32);}
 private Frost(){}
}
