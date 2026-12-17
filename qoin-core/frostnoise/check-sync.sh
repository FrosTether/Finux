#!/bin/bash
set -eu
T=${TOOLS:-../android-tools}
cp="out/classes:$T/bcprov-jdk18on-1.80.jar"
root=$(mktemp -d)
trap 'kill ${a:-} ${b:-} 2>/dev/null || true; rm -rf "$root"' EXIT
mkdir "$root/a" "$root/b"
if [ $# -gt 0 ];then cp "$1" "$root/a/history.fqc";else java -cp "$cp" me.qoin.pq.Trial "$root/a";fi
peer(){ java -cp "$cp" me.qoin.pq.Peer "$@"; }
java -cp "$cp" me.qoin.pq.Peer serve "$root/a" 18770 &
a=$!
for i in {1..30}; do test -e "$root/a/peer.pub" && break; sleep .5;done
java -cp "$cp" me.qoin.pq.Peer serve "$root/b" 18771 18770 "$root/a/peer.pub" &
b=$!
for i in {1..40}; do test -e "$root/b/history.fqc" && break; sleep .5;done
cmp "$root/a/history.fqc" "$root/b/history.fqc"
java -cp "$cp" me.qoin.pq.ChannelProbe 18770 "$root/a/peer.pub"
kill "$b"; wait "$b" || true
peer verify "$root/b/history.fqc"
cp "$root/b/history.fqc" "$root/wrong"
python3 -c 'import sys;p=sys.argv[1];d=bytearray(open(p,"rb").read());d[-1]^=1;open(p,"wb").write(d)' "$root/wrong"
if peer verify "$root/wrong" 2>/dev/null;then exit 1;fi
java -cp "$cp" me.qoin.pq.Peer serve "$root/b" 18771 18770 "$root/a/peer.pub" &
b=$!
sleep 4
kill -0 "$a";kill -0 "$b"
cmp "$root/a/history.fqc" "$root/b/history.fqc"
echo 'PASS two processes, identical verified history, tamper rejection and restart'
