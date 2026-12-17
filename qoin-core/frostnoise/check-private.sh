#!/bin/bash
set -eu
T=${TOOLS:-../android-tools}
cp="out/classes:$T/bcprov-jdk18on-1.80.jar:$T/json-20240303.jar"
tmp=$(mktemp -d)
trap 'kill ${node:-} ${proxy:-} 2>/dev/null || true; rm -rf "$tmp"' EXIT
openssl req -new -newkey rsa:3072 -x509 -days 1 -nodes -subj /CN=localhost -addext subjectAltName=DNS:localhost,IP:127.0.0.1 -keyout "$tmp/key" -out "$tmp/crt" 2>/dev/null
keytool -importcert -noprompt -alias local -keystore "$tmp/localstore" -storepass testonly -file "$tmp/crt"
python3 - "$tmp" <<'PY' &
import http.server,sys,ssl,http.client
class Test(http.server.BaseHTTPRequestHandler):
 def do_GET(self):
  c=http.client.HTTPConnection('127.0.0.1',8789,timeout=5)
  n=int(self.headers.get('Content-Length','0'))
  c.request(self.command,self.path,self.rfile.read(n))
  r=c.getresponse();self.send_response(r.status);self.end_headers();self.wfile.write(r.read());c.close()
 do_POST=do_GET
s=http.server.HTTPServer(('127.0.0.1',18443),Test)
ctx=ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
ctx.load_cert_chain(sys.argv[1]+'/crt',sys.argv[1]+'/key')
s.socket=ctx.wrap_socket(s.socket,server_side=True)
s.serve_forever()
PY
proxy=$!
for i in 1 2; do
 java -cp "$cp" me.qoin.pq.Frostnoise "$tmp/registry" &
 node=$!
 sleep 1
 java -Djavax.net.ssl.trustStore="$tmp/localstore" -Djavax.net.ssl.trustStorePassword=testonly -cp "$cp" me.qoin.pq.ClientProbe https://127.0.0.1:18443
 kill "$node";wait "$node" || true
done
