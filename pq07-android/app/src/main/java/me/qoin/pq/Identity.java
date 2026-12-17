package me.qoin.pq;
import java.nio.*;
import java.nio.charset.StandardCharsets;
import java.util.*;
import org.bouncycastle.crypto.params.ParametersWithRandom;
import org.bouncycastle.pqc.crypto.mldsa.*;
/** Public signed handle + encrypted private key. No global reservation in offline alpha. */
public final class Identity {
 private static final byte[] MAGIC="QOINID09".getBytes(StandardCharsets.US_ASCII);
 private static final byte[] DOMAIN="FINUX/QOIN/IDENTITY/PQ09/LOCAL\0".getBytes(StandardCharsets.US_ASCII);
 public static final int VAULT_BYTES=36+Spend.SECRET_BYTES+16, MAX=14000;
 public final String handle; public final byte[] publicKey,vault;
 private Identity(String h,byte[] p,byte[] v){handle=h;publicKey=p;vault=v;}
 public static String canonical(String s){s=s.trim().toLowerCase(Locale.ROOT);if(s.endsWith(".qoin.me"))s=s.substring(0,s.length()-8);if(!s.matches("[a-z0-9](?:[a-z0-9-]{1,28}[a-z0-9])?")||s.length()<3)throw new IllegalArgumentException("3–30 ASCII letters, digits or interior hyphens");return s+".qoin.me";}
 private static byte[] get(ByteBuffer b,int n){byte[] a=new byte[n];b.get(a);return a;}
 public static byte[] create(String name,MLDSAPrivateKeyParameters k,byte[] vault)throws Exception{
  if(vault.length!=VAULT_BYTES)throw new IllegalArgumentException("vault");
  byte[] h=canonical(name).getBytes(StandardCharsets.US_ASCII);
  byte[] body=Spend.join(MAGIC,new byte[]{(byte)h.length},h,k.getPublicKey(),vault);
  MLDSASigner s=new MLDSASigner();s.init(true,new ParametersWithRandom(k,new java.security.SecureRandom()));s.update(DOMAIN,0,DOMAIN.length);s.update(body,0,body.length);return Spend.join(body,s.generateSignature());
 }
 public static Identity parse(byte[] raw){
  if(raw==null||raw.length>MAX||raw.length<8+1+11+Spend.PUBLIC_BYTES+VAULT_BYTES+Spend.SIGNATURE_BYTES)throw new IllegalArgumentException("backup size");
  ByteBuffer b=ByteBuffer.wrap(raw);if(!Arrays.equals(get(b,8),MAGIC))throw new IllegalArgumentException("backup format");int n=b.get()&255;if(n<11||n>38||raw.length!=9+n+Spend.PUBLIC_BYTES+VAULT_BYTES+Spend.SIGNATURE_BYTES)throw new IllegalArgumentException("backup size");
  String h=new String(get(b,n),StandardCharsets.US_ASCII);if(!h.equals(canonical(h)))throw new IllegalArgumentException("handle");
  byte[] pk=get(b,Spend.PUBLIC_BYTES),v=get(b,VAULT_BYTES),sig=get(b,Spend.SIGNATURE_BYTES);
  MLDSASigner s=new MLDSASigner();s.init(false,new MLDSAPublicKeyParameters(MLDSAParameters.ml_dsa_87,pk));s.update(DOMAIN,0,DOMAIN.length);s.update(raw,0,raw.length-sig.length);if(!s.verifySignature(sig))throw new SecurityException("Invalid backup signature");
  return new Identity(h,pk,v);
 }
 public static byte[] claim(String name,MLDSAPrivateKeyParameters k)throws Exception{
  byte[] h=canonical(name).getBytes(StandardCharsets.US_ASCII);
  byte[] body=Spend.join("QOINREG1".getBytes(StandardCharsets.US_ASCII),new byte[]{(byte)h.length},h,k.getPublicKey());
  byte[] domain="FINUX/QCLOUDS/REGISTRY/TESTNET/V1\0".getBytes(StandardCharsets.US_ASCII);
  MLDSASigner s=new MLDSASigner();s.init(true,new ParametersWithRandom(k,new java.security.SecureRandom()));s.update(domain,0,domain.length);s.update(body,0,body.length);return Spend.join(body,s.generateSignature());
 }
 public MLDSAPrivateKeyParameters unlock(char[] pass)throws Exception{MLDSAPrivateKeyParameters k=Spend.open(vault,pass);if(!java.security.MessageDigest.isEqual(k.getPublicKey(),publicKey))throw new SecurityException("Key mismatch");return k;}
}
