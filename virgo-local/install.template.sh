#!/usr/bin/env bash
# Virgo local install: small open model + SmartassV2-style governor.
# Run on the VPS as root, e.g. from your laptop:
#   ssh root@SERVER_IP 'bash -s' < virgo-install.sh
# Everything listens on 127.0.0.1 only. Re-running is safe.
set -euo pipefail
echo ">> [VIRGO] installing"
[ "$(id -u)" = 0 ] || { echo "run as root"; exit 1; }

export DEBIAN_FRONTEND=noninteractive
apt-get update -qq
apt-get install -y -qq curl unzip python3 libgomp1 ca-certificates >/dev/null

id virgo >/dev/null 2>&1 || useradd --system --home /opt/virgo --shell /usr/sbin/nologin virgo
install -d -o virgo -g virgo /opt/virgo /opt/virgo/models /opt/virgo/bin

# ---- governor files (embedded)
echo "__GOVERNOR_B64__" | base64 -d > /opt/virgo/virgo_governor.py
echo "__BRAIN_B64__" | base64 -d > /opt/virgo/virgo_brain.py
echo "__DASHBOARD_B64__" | base64 -d > /opt/virgo/dashboard.html
[ -f /opt/virgo/governor.json ] || cat > /opt/virgo/governor.json <<'JSON'
{
  "explorer": "",
  "ground_live": true
}
JSON
chown virgo:virgo /opt/virgo/*.py /opt/virgo/*.html /opt/virgo/governor.json

# ---- model server: llama.cpp prebuilt, falls back to a source build
if [ ! -x /opt/virgo/bin/llama-server ]; then
  echo ">> [VIRGO] getting llama.cpp"
  tmp=$(mktemp -d)
  url=$(curl -fsSL https://api.github.com/repos/ggml-org/llama.cpp/releases/latest \
        | grep -o '"browser_download_url": *"[^"]*bin-ubuntu-x64\.zip"' | head -1 | cut -d'"' -f4 || true)
  if [ -n "$url" ] && curl -fsSL "$url" -o "$tmp/l.zip" && unzip -q "$tmp/l.zip" -d "$tmp/x"; then
    bin=$(find "$tmp/x" -name llama-server -type f | head -1)
    cp -a "$(dirname "$bin")"/. /opt/virgo/bin/
  else
    echo ">> [VIRGO] no prebuilt found, building (slow on small boxes)"
    apt-get install -y -qq build-essential cmake git >/dev/null
    git clone --depth 1 https://github.com/ggml-org/llama.cpp "$tmp/src"
    cmake -S "$tmp/src" -B "$tmp/src/build" -DLLAMA_CURL=OFF -DCMAKE_BUILD_TYPE=Release >/dev/null
    cmake --build "$tmp/src/build" --target llama-server -j1
    cp -a "$tmp/src/build/bin"/. /opt/virgo/bin/
  fi
  rm -rf "$tmp"
fi
chmod 755 /opt/virgo/bin/llama-server

# ---- pick the model by RAM (Frost.ai tiers): 0.5B on small boxes, 1.5B on 4 GB+
mem_mb=$(awk '/MemTotal/{print int($2/1024)}' /proc/meminfo)
# SHA-256 pins are the Hugging Face LFS object ids for these exact files; a
# model that does not match is never loaded.
if [ "$mem_mb" -ge 3500 ]; then
  name=qwen2.5-1.5b-instruct-q4_k_m.gguf; repo=Qwen2.5-1.5B-Instruct-GGUF; size=1117320736
  sha=6a1a2eb6d15622bf3c96857206351ba97e1af16c30d7a74ee38970e434e9407e
else
  name=qwen2.5-0.5b-instruct-q4_k_m.gguf; repo=Qwen2.5-0.5B-Instruct-GGUF; size=491400032
  sha=74a4da8c9fdbcd15bd1f6d01d621410d31c6fc00986f5eb687824e7b93d7a9db
fi
model=/opt/virgo/models/$name
if ! echo "$sha  $model" | sha256sum -c --status 2>/dev/null; then
  echo ">> [VIRGO] downloading $name"
  curl -fL --retry 3 -o "$model.part" "https://huggingface.co/Qwen/$repo/resolve/main/$name"
  [ "$(stat -c %s "$model.part")" = "$size" ] || { echo "model size wrong"; rm -f "$model.part"; exit 1; }
  echo "$sha  $model.part" | sha256sum -c --status || { echo "model SHA-256 mismatch, refusing it"; rm -f "$model.part"; exit 1; }
  mv "$model.part" "$model"; chown virgo:virgo "$model"
fi
cores=$(nproc)

# ---- services
cat > /etc/systemd/system/virgo-llm.service <<EOF
[Unit]
Description=Virgo model server (llama.cpp, loopback only)
After=network.target
[Service]
User=virgo
ExecStart=/opt/virgo/bin/llama-server -m $model --host 127.0.0.1 --port 8081 -c 2048 -t $cores --parallel 2
Environment=LD_LIBRARY_PATH=/opt/virgo/bin
CPUAccounting=yes
CPUQuota=$((cores*30))%
MemoryMax=$((mem_mb*60/100))M
Nice=10
Restart=on-failure
[Install]
WantedBy=multi-user.target
EOF

cat > /etc/systemd/system/virgo-governor.service <<'EOF'
[Unit]
Description=Virgo SmartassV2-style governor and API (loopback only)
After=virgo-llm.service
[Service]
User=virgo
ExecStart=/usr/bin/python3 /opt/virgo/virgo_governor.py
Environment=VIRGO_CONFIG=/opt/virgo/governor.json
Restart=on-failure
[Install]
WantedBy=multi-user.target
EOF

# the governor may change only the model server's CPU quota
echo 'virgo ALL=(root) NOPASSWD: /usr/bin/systemctl set-property --runtime virgo-llm.service CPUQuota=*' > /etc/sudoers.d/virgo-governor
chmod 440 /etc/sudoers.d/virgo-governor
visudo -cf /etc/sudoers.d/virgo-governor >/dev/null

systemctl daemon-reload
systemctl enable --now virgo-llm.service virgo-governor.service
systemctl restart virgo-governor.service
sleep 3
for i in $(seq 1 60); do curl -fs 127.0.0.1:8081/health >/dev/null 2>&1 && break; sleep 2; done
curl -fs 127.0.0.1:8090/governor/status | head -c 300; echo
echo ">> [VIRGO] DONE. Dashboard from your laptop: ssh -L 8090:127.0.0.1:8090 root@SERVER_IP  then open http://localhost:8090"
