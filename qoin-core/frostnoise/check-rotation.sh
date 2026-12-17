#!/bin/bash
set -eu
umask 077
root=$(mktemp -d)
trap 'kill ${pid:-} 2>/dev/null || true; rm -rf "$root"' EXIT
run(){ java -jar out/pkg/usr/share/finux-lab/Frostoise.jar "$@"; }
reject(){ if run "$@" >/dev/null 2>&1;then echo "Unexpected acceptance";exit 1;fi; }
mkdir "$root/A" "$root/B"
cp "$1" "$root/A/history.fqc"
java -jar out/pkg/usr/share/finux-lab/Frostoise.jar serve "$root/A" 18870 &
pid=$!
for i in {1..40}; do test -f "$root/A/peer.pub" && break; sleep .25;done
pin=$root/B/source.pin
cp "$root/A/peer.pub" "$pin"
reject rotate-peer "$root/A" "$root/invalid"
kill "$pid"; wait "$pid" || true;unset pid
fingerprint=$(run rotate-peer "$root/A" "$root/New")
cert="$root/New/transition.bin"
cmp "$root/A/history.fqc" "$root/New/history.fqc"
reject repin-peer "$pin" "$cert" 00
for idx in 5200 -1;do
 python3 -c 'import sys;b=bytearray(open(sys.argv[1],"rb").read());b[int(sys.argv[2])]^=1;open(sys.argv[3],"wb").write(b)' "$cert" "$idx" "$root/bad"
 reject repin-peer "$pin" "$root/bad" "$fingerprint"
done
cmp "$pin" "$root/A/peer.pub"
run repin-peer "$pin" "$cert" "$fingerprint"
cmp "$pin" "$root/New/peer.pub"
reject repin-peer "$pin" "$cert" "$fingerprint"
echo 'PASS live lock, original history, fingerprint, both signatures, rotation and replay refusal'
