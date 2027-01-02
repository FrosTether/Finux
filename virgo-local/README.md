# Virgo local

Virgo running on your own VPS with no cloud API keys: a small open model
(Qwen2.5 Instruct, Apache-2.0, GGUF Q4_K_M) served by llama.cpp, behind a
governor modelled on the SmartassV2 Android CPU governor.

| Piece | File | What it does |
|---|---|---|
| Governor + API | `virgo_governor.py` | OpenAI-style `/v1/chat/completions` proxy, admission control, live status at `/governor/status` |
| Dashboard | `dashboard.html` | Served at `/` by the governor: state, quota steps, CPU chart, a prompt box |
| Installer | `install.template.sh` → `virgo-install.sh` | Builds a one-file installer with the two files above embedded |
| Test stand-in | `fake_llm.py` | Fake model server that burns CPU, for testing the governor |

## How the governor maps SmartassV2

| SmartassV2 | Virgo |
|---|---|
| CPU frequency table | Steps of systemd `CPUQuota` on `virgo-llm.service`, each with a parallel-request limit and an answer-length cap |
| `awake_ideal_freq` | Wake jumps straight to the tier's ideal step |
| `up_rate_us` / `ramp_up_step` | Climb one step at a time while the model uses ≥80% of its quota or requests are waiting |
| `down_rate_us` / `ramp_down_step` | Drop one step every 4 s while use is ≤35% |
| `sleep_ideal_freq` (screen off) | No requests for 60 s → park at step 0 |
| `max_cpu_load` / `min_cpu_load` | Same names in `governor.json` |
| (thermal limits) | Ceiling that keeps 25% of a core plus everything other services use (the Qoin node) free; refuses new requests below 250 MB free memory |

Device tiers follow the Frost.ai adaptive kernel: LITE, CORE, APEX. A 2-core,
2 GB VPS is LITE and gets the 0.5B model; 4 GB or more gets the 1.5B model.

## Install

From a computer that can SSH to the VPS as root:

```
bash make_installer.sh
ssh root@SERVER_IP 'bash -s' < virgo-install.sh
```

Everything binds to 127.0.0.1. To see the dashboard, open a tunnel
(`ssh -L 8090:127.0.0.1:8090 root@SERVER_IP`) and browse to
http://localhost:8090. To serve it publicly, set `"bind"` and `"token"` in
`/opt/virgo/governor.json`; the governor refuses a public bind with no token.

## Test without a model

```
python3 fake_llm.py 18081 3 &
echo '{"port":18090,"upstream":"127.0.0.1:18081","dry_run":true}' > /tmp/g.json
VIRGO_CONFIG=/tmp/g.json python3 virgo_governor.py
```

## Spare-CPU FrostQoin mining (test chain)

While Virgo sleeps or idles, the governor runs `frostweaver NODE LOCK --weave`
at the lowest priority, so spare CPU mines shared-reward shares. The moment a
question comes in, the miner is paused, and it resumes once Virgo is idle
again. It is off until `miner.enabled` and `miner.lock` are set in
`/opt/virgo/governor.json`; point `miner.node` at an OM-REHEARSAL node. Test
coins only: mainnet has no genesis yet.
