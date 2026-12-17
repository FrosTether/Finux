package me.qoin.pq;
import java.nio.*;
import java.util.Arrays;
/** Local archive interchange format. Timestamp is an observation, not a consensus proof. */
public final class Qclouds {
 public static final int SIZE=8+Frost.CRED_BYTES+Frost.NOTE_BYTES;
 public static byte[] pack(byte[] credential,byte[] note,long now){
  if(!Frost.verifyNote(credential,note,now))throw new IllegalArgumentException("invalid note");
  return Spend.join(ByteBuffer.allocate(8).putLong(now).array(),credential,note);
 }
 public static boolean valid(byte[] data,long now){
  if(data.length!=SIZE)return false;long observed=ByteBuffer.wrap(data).getLong();if(observed<=0||observed>now)return false;
  return Frost.verifyNote(Arrays.copyOfRange(data,8,8+Frost.CRED_BYTES),Arrays.copyOfRange(data,8+Frost.CRED_BYTES,data.length),observed);
 }
 public static byte[] recipe(byte[] data){if(data.length!=SIZE)throw new IllegalArgumentException();return Arrays.copyOfRange(data,8+Frost.CRED_BYTES+64,8+Frost.CRED_BYTES+104);}
 private Qclouds(){}
}
