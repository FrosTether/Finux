package me.qoin.pq;
import java.nio.*;
import java.math.BigInteger;
import java.util.*;
/** Isolated, in-memory transparent test ledger. No network or real monetary issuance. */
public final class Ledger {
 public static final BigInteger UNIT=BigInteger.TEN.pow(12);
 private static final BigInteger CAP=UNIT.multiply(BigInteger.valueOf(33000000));
 private static final class Coin {final byte[] owner;final BigInteger amount;Coin(byte[] o,BigInteger a){owner=o.clone();amount=a;}}
 private final Map<String,Coin> utxo=new HashMap<>();
 private final Set<String> seen=new HashSet<>();
 private long height=1; private BigInteger issued=BigInteger.ZERO; private BigInteger fees=BigInteger.ZERO;
 public synchronized long height(){return height;}
 public synchronized void advance(long h){if(h<height)throw new IllegalArgumentException("height rollback");height=h;}
 private static String ref(byte[] id,int idx){return Spend.hex(id)+":"+idx;}
 private static byte[] read(ByteBuffer b,int n){byte[] a=new byte[n];b.get(a);return a;}
 private static BigInteger amount(ByteBuffer b){return new BigInteger(1,read(b,16));}
 private static void putAmount(ByteBuffer b,BigInteger n){if(n.signum()<0||n.compareTo(CAP)>0)throw new IllegalArgumentException("amount");byte[] a=n.toByteArray();b.put(new byte[16-a.length]);b.put(a);}
 public synchronized byte[] fixture(byte[] pub,BigInteger n){if(n.signum()<=0||issued.add(n).compareTo(CAP)>0)throw new IllegalArgumentException("fixture cap");byte[] owner=Spend.address(pub),id=Spend.random(32);String key=ref(id,0);if(utxo.containsKey(key))throw new IllegalStateException("collision");utxo.put(key,new Coin(owner,n));issued=issued.add(n);return id;}
 public synchronized BigInteger balance(byte[] pub){byte[] addr=Spend.address(pub);BigInteger total=BigInteger.ZERO;for(Coin c:utxo.values())if(Arrays.equals(c.owner,addr))total=total.add(c.amount);return total;}
 public synchronized BigInteger fees(){return fees;}
 public static byte[] body(byte[] input,int index,long expiry,byte[][] dest,BigInteger[] values,BigInteger fee){if(input.length!=32||dest.length!=values.length||dest.length<1||dest.length>2)throw new IllegalArgumentException("shape");ByteBuffer b=ByteBuffer.allocate(109+80*dest.length);b.put(Spend.magic()).put(Spend.chain()).putLong(0).putLong(expiry).put(input).putInt(index).put((byte)dest.length);for(int i=0;i<dest.length;i++){if(dest[i].length!=64)throw new IllegalArgumentException("address");b.put(dest[i]);putAmount(b,values[i]);}putAmount(b,fee);byte[] raw=b.array();Spend.describe(raw);return raw;}
 public synchronized byte[] accept(byte[] pub0,byte[] body0,byte[] sig0){
  if(pub0==null||body0==null||sig0==null||pub0.length!=Spend.PUBLIC_BYTES||sig0.length!=Spend.SIGNATURE_BYTES||(body0.length!=189&&body0.length!=269))throw new IllegalArgumentException("size");
  byte[] pub=pub0.clone(),body=body0.clone(),sig=sig0.clone();Spend.describe(body);
  ByteBuffer b=ByteBuffer.wrap(body);b.position(48);long expiry=b.getLong();if(expiry<height)throw new IllegalArgumentException("expired");byte[] input=read(b,32);int idx=b.getInt();int n=b.get()&255;String inputKey=ref(input,idx);
  byte[] id=Arrays.copyOf(Spend.hash(512,body),32);String txid=Spend.hex(id);if(seen.contains(txid))throw new IllegalArgumentException("replay");Coin c=utxo.get(inputKey);if(c==null)throw new IllegalArgumentException("missing or spent input");if(!Arrays.equals(c.owner,Spend.address(pub)))throw new IllegalArgumentException("not owner");
  ArrayList<Coin> out=new ArrayList<>();BigInteger sum=BigInteger.ZERO;for(int i=0;i<n;i++){byte[] addr=read(b,64);BigInteger a=amount(b);out.add(new Coin(addr,a));sum=sum.add(a);}BigInteger fee=amount(b);if(!sum.add(fee).equals(c.amount))throw new IllegalArgumentException("value not conserved");if(!Spend.verify(pub,body,sig))throw new IllegalArgumentException("invalid signature");
  for(int i=0;i<n;i++)if(utxo.containsKey(ref(id,i)))throw new IllegalArgumentException("output collision");
  utxo.remove(inputKey);for(int i=0;i<n;i++)utxo.put(ref(id,i),out.get(i));fees=fees.add(fee);seen.add(txid);return id;
 }
}
