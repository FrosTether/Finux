package me.qoin.pq;
import org.junit.Test;
import org.json.JSONObject;
import static org.junit.Assert.*;
public class NodeClientTest {
 @Test public void endpoints(){assertEquals("node.example",NodeClient.endpoint("https://node.example:443/").getHost());for(String s:new String[]{"http://node.example","https://user:pw@node.example","https://node.example/path","https://node.example/?x=1","https://node.example/#frag","file:///etc/passwd"}){try{NodeClient.endpoint(s);fail(s);}catch(IllegalArgumentException expected){}}}
 @Test public void upstreamNeverClaimsQoin()throws Exception{JSONObject info=new JSONObject().put("height",100L).put("mainnet",true);JSONObject last=new JSONObject().put("block_header",new JSONObject().put("height",99L).put("hash","ab".repeat(32)));String s=NodeClient.describeUpstream(info,last);assertTrue(s.contains("Reported chain height: 100"));assertTrue(s.contains("Not QOIN blocks or balances"));}
 @Test public void malformedHeaderRejected()throws Exception{JSONObject info=new JSONObject().put("height",100L);JSONObject last=new JSONObject().put("block_header",new JSONObject().put("height",99L).put("hash","not a hash"));try{NodeClient.describeUpstream(info,last);fail();}catch(java.io.IOException expected){}}
}
