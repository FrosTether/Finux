package tech.finux.qoinmobile;
import java.security.*;
import java.security.spec.*;
import javax.crypto.*;
import javax.crypto.spec.*;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import org.bouncycastle.jce.provider.BouncyCastleProvider;
import org.bouncycastle.jcajce.spec.MLDSAParameterSpec;
public final class VaultCrypto{
 private static final Provider BC=new BouncyCastleProvider();
 private static final SecureRandom RNG=new SecureRandom();
 private static final byte[] MAGIC="QOINLAB1".getBytes(StandardCharsets.US_ASCII);
 public static KeyPair create()throws Exception{KeyPairGenerator g=KeyPairGenerator.getInstance("ML-DSA",BC);g.initialize(MLDSAParameterSpec.ml_dsa_87,RNG);return g.generateKeyPair();}
 public static byte[] sign(PrivateKey k,byte[] b)throws Exception{Signature s=Signature.getInstance("ML-DSA-87",BC);s.initSign(k,RNG);s.update(b);return s.sign();}
 public static boolean verify(PublicKey k,byte[] b,byte[] sig)throws Exception{Signature s=Signature.getInstance("ML-DSA-87",BC);s.initVerify(k);s.update(b);return s.verify(sig);}
 static SecretKeySpec key(char[] pass,byte[] salt)throws Exception{PBEKeySpec s=new PBEKeySpec(pass,salt,600000,256);byte[] k=null;try{k=SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256").generateSecret(s).getEncoded();return new SecretKeySpec(k,"AES");}finally{s.clearPassword();if(k!=null)Arrays.fill(k,(byte)0);}}
 public static byte[] seal(KeyPair pair,char[] pass)throws Exception{byte[] salt=new byte[16],iv=new byte[12];RNG.nextBytes(salt);RNG.nextBytes(iv);byte[] p=pair.getPrivate().getEncoded(),q=pair.getPublic().getEncoded();
 byte[] plain=ByteBuffer.allocate(8+p.length+q.length).putInt(p.length).put(p).putInt(q.length).put(q).array();
 try{Cipher c=Cipher.getInstance("AES/GCM/NoPadding");c.init(Cipher.ENCRYPT_MODE,key(pass,salt),new GCMParameterSpec(128,iv));c.updateAAD(MAGIC);byte[] enc=c.doFinal(plain);return ByteBuffer.allocate(36+enc.length).put(MAGIC).put(salt).put(iv).put(enc).array();}finally{Arrays.fill(p,(byte)0);Arrays.fill(plain,(byte)0);}}
 public static KeyPair open(byte[] data,char[] pass)throws Exception{if(data.length<60||data.length>32768)throw new GeneralSecurityException("Invalid backup size");ByteBuffer b=ByteBuffer.wrap(data);byte[] m=new byte[8],salt=new byte[16],iv=new byte[12];b.get(m).get(salt).get(iv);if(!MessageDigest.isEqual(m,MAGIC))throw new GeneralSecurityException("Invalid backup format");
 byte[] enc=new byte[b.remaining()];b.get(enc);Cipher c=Cipher.getInstance("AES/GCM/NoPadding");c.init(Cipher.DECRYPT_MODE,key(pass,salt),new GCMParameterSpec(128,iv));c.updateAAD(MAGIC);byte[] plain=c.doFinal(enc);byte[] p=null;
 try{ByteBuffer x=ByteBuffer.wrap(plain);int n=x.getInt();if(n<32||n>20000||n>x.remaining()-4)throw new GeneralSecurityException("Invalid private key");p=new byte[n];x.get(p);int k=x.getInt();if(k<32||k>8192||k!=x.remaining())throw new GeneralSecurityException("Invalid public key");byte[] q=new byte[k];x.get(q);KeyFactory f=KeyFactory.getInstance("ML-DSA-87",BC);KeyPair pair=new KeyPair(f.generatePublic(new X509EncodedKeySpec(q)),f.generatePrivate(new PKCS8EncodedKeySpec(p)));byte[] test="QOINLAB1 pair check".getBytes(StandardCharsets.US_ASCII);if(!verify(pair.getPublic(),test,sign(pair.getPrivate(),test)))throw new GeneralSecurityException("Key pair mismatch");return pair;}finally{Arrays.fill(plain,(byte)0);if(p!=null)Arrays.fill(p,(byte)0);}}
 public static String address(PublicKey k)throws Exception{byte[] h=MessageDigest.getInstance("SHA-256").digest(k.getEncoded());StringBuilder b=new StringBuilder("qtest_");for(byte x:h)b.append(String.format(java.util.Locale.ROOT,"%02x",x&255));return b.toString();}
 public static String alias(String s){String n=s.trim().toLowerCase(java.util.Locale.ROOT).replaceFirst("\\.frostchain$","");if(!n.matches("[a-z0-9][a-z0-9-]{1,30}[a-z0-9]"))throw new IllegalArgumentException("Use 3–32 letters/digits, interior hyphens");return n+".frostchain";}
}
