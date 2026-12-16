package tech.finux.qoinmobile;
import java.security.MessageDigest;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
public final class Work {
 public static byte[] hash(byte[] c,long n) throws Exception {
 MessageDigest d=MessageDigest.getInstance("SHA-256");d.update("QOIN-LOCAL-WORK-V1".getBytes(StandardCharsets.US_ASCII));d.update(c);return d.digest(ByteBuffer.allocate(8).putLong(n).array());
 }
 public static boolean meets(byte[] h){return h.length==32&&h[0]==0&&h[1]==0;}
 public static String hex(byte[] b){StringBuilder s=new StringBuilder();for(byte x:b)s.append(String.format(java.util.Locale.ROOT,"%02x",x&255));return s.toString();}
 public static boolean verify(byte[] c,long n,byte[] h)throws Exception{return c.length==32&&n>=0&&meets(h)&&MessageDigest.isEqual(h,hash(c,n));}
}
