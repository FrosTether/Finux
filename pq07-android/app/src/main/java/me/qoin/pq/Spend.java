package me.qoin.pq;

import java.io.*;
import java.math.BigInteger;
import java.nio.*;
import java.nio.charset.StandardCharsets;
import java.security.*;
import java.util.Arrays;
import javax.crypto.*;
import javax.crypto.spec.*;
import org.bouncycastle.crypto.AsymmetricCipherKeyPair;
import org.bouncycastle.crypto.digests.SHA3Digest;
import org.bouncycastle.crypto.params.ParametersWithRandom;
import org.bouncycastle.pqc.crypto.mldsa.*;

/** Experimental transparent testnet spending primitive. No real funds. */
public final class Spend {
    public static final int PUBLIC_BYTES=2592, SIGNATURE_BYTES=4627, SECRET_BYTES=4896;
    private static final byte[] MAGIC="QOINPQ07".getBytes(StandardCharsets.US_ASCII);
    private static final byte[] CHAIN=hash(256,"FINUX-QOIN-PQ07-LOCAL-TESTNET".getBytes(StandardCharsets.US_ASCII));
    public static byte[] magic(){return MAGIC.clone();}
    public static byte[] chain(){return CHAIN.clone();}
    private static final byte[] VAULT="QOINVLT7".getBytes(StandardCharsets.US_ASCII);
    private static final byte[] DOMAIN="FINUX/QOIN/PQ07/SPEND\0".getBytes(StandardCharsets.US_ASCII);
    private static final int ITER=600000;
    private static final SecureRandom RNG=new SecureRandom();
    public static byte[] hash(int bits, byte[] b) { SHA3Digest d=new SHA3Digest(bits); d.update(b,0,b.length); byte[] r=new byte[bits/8];d.doFinal(r,0);return r; }
    public static byte[] join(byte[]... bs) {int n=0;for(byte[] b:bs)n+=b.length;ByteBuffer z=ByteBuffer.allocate(n);for(byte[] b:bs)z.put(b);return z.array();}
    public static String hex(byte[] b){char[] out=new char[b.length*2];String h="0123456789abcdef";for(int i=0;i<b.length;i++){int v=b[i]&255;out[2*i]=h.charAt(v>>>4);out[2*i+1]=h.charAt(v&15);}return new String(out);}
    public static byte[] unhex(String s){s=s.trim();if(s.length()%2!=0||s.length()>40000||!s.matches("[0-9a-fA-F]+"))throw new IllegalArgumentException("Invalid hex");byte[] r=new byte[s.length()/2];for(int i=0;i<r.length;i++)r[i]=(byte)Integer.parseInt(s.substring(2*i,2*i+2),16);return r;}
    public static byte[] random(int n){byte[] b=new byte[n];RNG.nextBytes(b);return b;}
    public static AsymmetricCipherKeyPair generate(){MLDSAKeyPairGenerator g=new MLDSAKeyPairGenerator();g.init(new MLDSAKeyGenerationParameters(RNG,MLDSAParameters.ml_dsa_87));return g.generateKeyPair();}
    public static byte[] address(byte[] pub){if(pub.length!=PUBLIC_BYTES)throw new IllegalArgumentException("Wrong public key size");return hash(512,pub);}
    public static byte[] sign(MLDSAPrivateKeyParameters priv,byte[] body)throws Exception{describe(body);MLDSASigner s=new MLDSASigner();s.init(true,new ParametersWithRandom(priv,RNG));byte[] m=join(DOMAIN,body);s.update(m,0,m.length);return s.generateSignature();}
    public static boolean verify(byte[] pub,byte[] body,byte[] sig){try{describe(body);if(pub.length!=PUBLIC_BYTES||sig.length!=SIGNATURE_BYTES)return false;MLDSASigner s=new MLDSASigner();s.init(false,new MLDSAPublicKeyParameters(MLDSAParameters.ml_dsa_87,pub));byte[] m=join(DOMAIN,body);s.update(m,0,m.length);return s.verifySignature(sig);}catch(Exception e){return false;}}
    private static byte[] get(ByteBuffer b,int n){byte[] out=new byte[n];b.get(out);return out;}
    private static BigInteger amount(ByteBuffer b){return new BigInteger(1,get(b,16));}
    private static final BigInteger CAP=new BigInteger("33000000000000000000");
    private static String q(BigInteger a){return new java.math.BigDecimal(a,12).toPlainString();}
    public static String describe(byte[] body){
        try{ByteBuffer b=ByteBuffer.wrap(body);if(!Arrays.equals(get(b,8),MAGIC)||!Arrays.equals(get(b,32),CHAIN))throw new IllegalArgumentException("Not PQ07 testnet");long epoch=b.getLong(),expiry=b.getLong();if(epoch!=0||expiry<1)throw new IllegalArgumentException("Invalid testnet epoch/expiry");String input=hex(get(b,32));int idx=b.getInt();if(idx<0)throw new IllegalArgumentException("Invalid output index");int n=b.get()&255;if(n<1||n>2||body.length!=93+80*n+16)throw new IllegalArgumentException("Invalid transaction size");StringBuilder out=new StringBuilder("TESTNET ONLY\nInput: "+input+":"+idx+"\nExpires at height: "+expiry+"\n");BigInteger sum=BigInteger.ZERO;for(int i=0;i<n;i++){String dest=hex(get(b,64));BigInteger a=amount(b);if(a.signum()<=0||a.compareTo(CAP)>0)throw new IllegalArgumentException("Invalid amount");sum=sum.add(a);out.append("Output "+(i+1)+": "+q(a)+" Q\n"+dest+"\n");}BigInteger fee=amount(b);if(sum.add(fee).compareTo(CAP)>0||b.hasRemaining())throw new IllegalArgumentException("Invalid total");return out+"Fee: "+q(fee)+" Q\n";}catch(java.nio.BufferUnderflowException e){throw new IllegalArgumentException("Truncated body");}
    }
    private static byte[] derive(char[] pass,byte[] salt)throws Exception{if(pass.length<12||pass.length>1024)throw new IllegalArgumentException("At least 12 characters; use a long unique passphrase.");PBEKeySpec s=new PBEKeySpec(pass,salt,ITER,256);try{return SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256").generateSecret(s).getEncoded();}finally{s.clearPassword();}}
    public static byte[] seal(MLDSAPrivateKeyParameters key,char[] pass)throws Exception{byte[] salt=random(16),iv=random(12),header=join(VAULT,salt,iv),k=derive(pass,salt),raw=key.getEncoded();try{if(raw.length!=SECRET_BYTES)throw new IllegalStateException("Unexpected secret format");Cipher c=Cipher.getInstance("AES/GCM/NoPadding");c.init(Cipher.ENCRYPT_MODE,new SecretKeySpec(k,"AES"),new GCMParameterSpec(128,iv));c.updateAAD(header);return join(header,c.doFinal(raw));}finally{Arrays.fill(k,(byte)0);Arrays.fill(raw,(byte)0);}}
    public static MLDSAPrivateKeyParameters open(byte[] vault,char[] pass)throws Exception{if(vault.length!=36+SECRET_BYTES+16||!Arrays.equals(Arrays.copyOfRange(vault,0,8),VAULT))throw new IllegalArgumentException("Invalid vault");byte[] k=derive(pass,Arrays.copyOfRange(vault,8,24)),raw=null;try{Cipher c=Cipher.getInstance("AES/GCM/NoPadding");c.init(Cipher.DECRYPT_MODE,new SecretKeySpec(k,"AES"),new GCMParameterSpec(128,Arrays.copyOfRange(vault,24,36)));c.updateAAD(Arrays.copyOfRange(vault,0,36));raw=c.doFinal(Arrays.copyOfRange(vault,36,vault.length));return new MLDSAPrivateKeyParameters(MLDSAParameters.ml_dsa_87,raw);}finally{Arrays.fill(k,(byte)0);if(raw!=null)Arrays.fill(raw,(byte)0);}}
    private Spend(){}
}
