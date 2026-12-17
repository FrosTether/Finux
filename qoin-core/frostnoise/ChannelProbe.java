package me.qoin.pq;
import java.nio.file.*;
import java.util.*;
public class ChannelProbe{
 public static void main(String[] args)throws Exception{
  int port=Integer.parseInt(args[0]);byte[] pin=Peer.read(Path.of(args[1]));
  byte[] first=Peer.fetch(port,pin);
  Lab.ok(Arrays.equals(first,Peer.fetch(port,pin)));
  pin[0]^=1;
  try{Peer.fetch(port,pin);throw new AssertionError("Invalid peer pin accepted");}
  catch(IllegalArgumentException expected){System.out.println("PASS consecutive fresh channels and wrong peer rejection");}
 }
}
