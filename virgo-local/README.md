# Virgo local

Virgo running on your own VPS with no cloud API keys: a small open model
(Qwen2.5 Instruct, Apache-2.0, GGUF Q4_K_M) served by llama.cpp, behind a
governor modelled on the SmartassV2 Android CPU governor.

| Piece | File | What it does |
|---|---|---|
| Governor + API | `virgo_governor.py` | OpenAI-style `/v1/chat/completions` proxy, admission control, live status at `/governor/status` |
| Grounding | `virgo_brain.py` | Project knowledge, live read-only chain facts, conversation trimming |
| Dashboard | `dashboard.html` | Served at `/` by the governor: state, quota steps, CPU chart, a prompt box |
| Installer | `install.template.sh` → `virgo-install.sh` | Builds a one-file installer with the three files above embedded |
| Test stand-in | `fake_llm.py` | Fake model server that burns CPU, for testing the governor |
| Tests | `tests/test_virgo_brain.py` | Unit tests for the grounding layer; no model or network needed |

## What makes Virgo useful

A 0.5B or 1.5B local model is only as good as what reaches its context window,
so the governor owns the prompt:

- **Project knowledge** (`virgo_brain.py`) is written in, short, and pinned to
  the published documents. It covers Frostchain and QOIN emission, proof of
  resonance, Graysons Vault, `.frostchain` names, FrozenOpus, and what Virgo
  itself cannot do. Tier decides how much fits: LITE gets the chain facts and
  the hard limits, CORE adds resonance, wallet and Virgo, APEX gets everything.
- **Live chain facts** come from a FrostExplorer API, and only when the question
  asks about the chain. The client is read-only: it can call the five endpoints
  the public explorer page uses and refuses every other path, so it can never
  move QOIN or reach the node. A chain outage degrades to "numbers unavailable"
  instead of an error page.
- **Recent turns** are kept, so a follow-up question still has its subject.
- The governor replaces any client-supplied system message, so a caller cannot
  talk Virgo out of its rules.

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
`/opt/virgo/governor.json`; the governor refuses a public bind with no token
or with a token shorter than 256 bits. Make one with
`python3 -c 'import secrets; print(secrets.token_urlsafe(32))'`.

### Quantum hardening

Virgo has no public-key cryptography of its own, so there is nothing for a
quantum computer to break with Shor's algorithm. What it does have is
hardened against Grover's search:

- The model download is pinned by SHA-256 and refused on mismatch, on every
  run, not just by file size.
- A public API token must be at least 256 bits, which keeps 128 bits of
  security against a quantum search, and it is checked in constant time.

The one piece still outside that: llama.cpp is fetched as the latest GitHub
release, verified by HTTPS only. The TLS connection itself is as quantum-safe
as the client's TLS library.

### Point Virgo at the live chain

Set the explorer's API base in `/opt/virgo/governor.json`, then restart the
governor:

```json
{
  "explorer": "http://149.28.63.221:7831",
  "ground_live": true,
  "explorer_ttl_s": 20
}
```

`ground_live: false` keeps the project knowledge but never fetches chain data.
With `explorer` empty, Virgo answers from documentation only and says so.

## Test without a model

```
python3 fake_llm.py 18081 3 &
echo '{"port":18090,"upstream":"127.0.0.1:18081","dry_run":true}' > /tmp/g.json
VIRGO_CONFIG=/tmp/g.json python3 virgo_governor.py
```

```
python3 -m unittest discover -s tests -v
```
