package me.qoin.pq;
import java.net.*;
import java.io.*;
import java.nio.charset.StandardCharsets;
import org.json.*;
/** Read-only upstream diagnostics and local-alpha name registry. Never a spending RPC. */
public final class NodeClient {
 private final URI origin;
 private static final int MAX=131072;
 public NodeClient(String input){origin=endpoint(input);}
 public static URI endpoint(String input){
  URI u=URI.create(input.trim());
  if(!"https".equalsIgnoreCase(u.getScheme())||u.getHost()==null||u.getRawUserInfo()!=null||u.getRawQuery()!=null||u.getRawFragment()!=null||!(u.getRawPath().isEmpty()||u.getRawPath().equals("/"))||u.getPort()==0||u.getPort()>65535)throw new IllegalArgumentException("Use an HTTPS origin, without path or credentials");
  return u;
 }
 private record Reply(int code,JSONObject json){}
 private Reply call(String path,String body,String type)throws Exception{
  HttpURLConnection c=(HttpURLConnection)origin.resolve(path).toURL().openConnection();
  try{c.setConnectTimeout(6000);c.setReadTimeout(6000);c.setInstanceFollowRedirects(false);c.setUseCaches(false);c.setRequestProperty("Accept","application/json");
   if(body!=null){byte[] b=body.getBytes(StandardCharsets.UTF_8);c.setRequestMethod("POST");c.setDoOutput(true);c.setRequestProperty("Content-Type",type);c.setFixedLengthStreamingMode(b.length);try(OutputStream o=c.getOutputStream()){o.write(b);}}
   int status=c.getResponseCode();if(status>=300&&status<400)throw new IOException("Redirect rejected");
   InputStream raw=status>=400?c.getErrorStream():c.getInputStream();if(raw==null)throw new IOException("Empty reply");
   try(InputStream in=raw;ByteArrayOutputStream out=new ByteArrayOutputStream()){byte[] buf=new byte[4096];int n;while((n=in.read(buf))!=-1){if(out.size()+n>MAX)throw new IOException("RPC reply too large");out.write(buf,0,n);}return new Reply(status,new JSONObject(out.toString("UTF-8")));}
  }finally{c.disconnect();}
 }
 private JSONObject rpc(String method)throws Exception{
  if(!method.equals("get_info")&&!method.equals("get_last_block_header"))throw new IllegalArgumentException();
  String body=new JSONObject().put("jsonrpc","2.0").put("id","myqoin").put("method",method).put("params",new JSONObject()).toString();
  Reply r=call("/json_rpc",body,"application/json");if(r.code!=200||r.json.has("error")||!"myqoin".equals(r.json.optString("id")))throw new IOException("RPC rejected");
  JSONObject x=r.json.getJSONObject("result");if(!"OK".equals(x.optString("status")))throw new IOException("Node not ready");return x;
 }
 public String upstream()throws Exception{return describeUpstream(rpc("get_info"),rpc("get_last_block_header"));}
 public static String describeUpstream(JSONObject info,JSONObject last)throws Exception{
  long height=info.getLong("height");JSONObject header=last.getJSONObject("block_header");long top=header.getLong("height");String hash=header.getString("hash");
  if(height<1||top<0||!hash.matches("[a-fA-F0-9]{64}"))throw new IOException("Invalid upstream header");
  String network=info.optBoolean("testnet")?"testnet":info.optBoolean("stagenet")?"stagenet":info.optBoolean("mainnet")?"mainnet":"unknown";
  return "UPSTREAM RPC / READ-ONLY\nReported network: "+network+"\nReported chain height: "+height+"\nLatest header height: "+top+"\nLatest hash: "+hash+"\nNode-reported, not independently verified. Not QOIN blocks or balances.";
 }
 public String frostnoise()throws Exception{
  Reply r=call("/status",null,null);if(r.code!=200||!"Frostnoise".equals(r.json.optString("node"))||!"local-testnet".equals(r.json.optString("network"))||!r.json.isNull("chain_height")||r.json.optBoolean("p2p",true))throw new IOException("Not a compatible local registry");
  long count=r.json.getLong("registered_names");if(count<0)throw new IOException("Invalid registry count");return "FROSTNOISE / LOCAL TEST REGISTRY\nRegistered names: "+count+"\nNo chain height or peer sync. Server-reported data.";
 }
 public String register(String handle,byte[] claim,byte[] expectedAddress)throws Exception{
  frostnoise();
  Reply r=call("/claim",Spend.hex(claim),"text/plain; charset=us-ascii");if(r.code==409)return "Name already taken on this registry. No changes to your wallet.";
  if(r.code!=200&&r.code!=201)throw new IOException("Claim rejected");
  Reply lookup=call("/name/"+Identity.canonical(handle),null,null);
  if(lookup.code!=200||!Identity.canonical(handle).equals(lookup.json.optString("handle"))||!Spend.hex(expectedAddress).equals(lookup.json.optString("address")))throw new IOException("Registry lookup did not match your public key");
  return "Name registered on selected Frostnoise test registry: "+handle+"\nNot globally reserved by consensus.";
 }
}
