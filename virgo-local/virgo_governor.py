#!/usr/bin/env python3
"""Virgo governor: a SmartassV2-style load governor for the local Virgo model.

SmartassV2 (the Android CPU governor) ramps the CPU straight to an "ideal"
speed when the phone is awake and busy, steps up further only while load stays
high, steps down slowly when load drops, and parks at a low "sleep ideal" when
the screen is off.

Virgo does the same thing, but its "frequency" is the CPU share the model
server may use (systemd CPUQuota on virgo-llm.service), plus how many requests
run at once and how long an answer may be. Its "screen off" is no requests for
a while. On top of that it keeps headroom for whatever else runs on the VPS
(the Qoin node, for example) and refuses new work when memory runs low.

Standard library only. It also serves the chat API proxy and a live dashboard.
"""
import http.client
import http.server
import json
import os
import socketserver
import subprocess
import threading
import time
import signal
import urllib.parse

HERE = os.path.dirname(os.path.abspath(__file__))
CONFIG_PATH = os.environ.get("VIRGO_CONFIG", os.path.join(HERE, "governor.json"))

DEFAULTS = {
    "bind": "127.0.0.1",
    "port": 8090,
    "upstream": "127.0.0.1:8081",
    "llm_unit": "virgo-llm.service",
    "sample_ms": 500,
    # SmartassV2 tunables, same names where they map
    "up_rate_ms": 1000,          # min time between two step-ups
    "down_rate_ms": 4000,        # min time between two step-downs
    "ramp_up_step": 1,           # steps to climb per up decision
    "ramp_down_step": 1,         # steps to drop per down decision
    "max_cpu_load": 80,          # % of current quota used -> climb
    "min_cpu_load": 35,          # % of current quota used -> drop
    "sleep_after_s": 60,         # no requests this long = "screen off"
    "awake_ideal": None,         # step index; None = picked from tier
    "sleep_ideal": 0,
    # Host protection
    "reserve_cpu_pct": 25,       # % of one core always left for other work
    "min_free_mb": 250,          # below this, refuse new requests
    "system_prompt": "You are Virgo, the open source assistant of the Finux project. Answer clearly and briefly.",
    "dry_run": False,            # True = never call systemctl (testing)
    "token": "",                 # required when bind is not loopback
    # Spare-CPU FrostQoin miner: runs `frostweaver NODE LOCK --weave` while Virgo
    # sleeps or idles and pauses it the moment a question comes in. Test chain only.
    "miner": {
        "enabled": False,
        "frostweaver": "frostweaver",
        "node": "127.0.0.1:47101",   # a shared-reward (OM-REHEARSAL) node
        "lock": "",                  # your payout lock, hex; miner stays off without it
    },
}


def load_config():
    cfg = dict(DEFAULTS)
    try:
        with open(CONFIG_PATH) as f:
            cfg.update(json.load(f))
    except FileNotFoundError:
        pass
    for key in ("bind", "upstream", "token"):
        env = os.environ.get("VIRGO_" + key.upper())
        if env:
            cfg[key] = env
    if os.environ.get("VIRGO_PORT"):
        cfg["port"] = int(os.environ["VIRGO_PORT"])
    if os.environ.get("VIRGO_DRY_RUN") == "1":
        cfg["dry_run"] = True
    return cfg


# ---------------------------------------------------------------- device tier
def mem_info():
    out = {}
    try:
        with open("/proc/meminfo") as f:
            for line in f:
                k, v = line.split(":", 1)
                out[k] = int(v.split()[0]) // 1024  # MB
    except OSError:
        pass
    return out


def device_tier(cores, total_mb):
    """Same three tiers as the Frost.ai adaptive kernel."""
    if cores >= 8 and total_mb > 6000:
        return "APEX"
    if cores >= 4 and total_mb > 3000:
        return "CORE"
    return "LITE"


def build_steps(cores, tier):
    """The 'frequency table'. Each step: CPU quota %, parallel requests, token cap."""
    top = cores * 100
    fractions = [0.15, 0.30, 0.50, 0.70, 0.85, 1.0]
    steps = []
    for i, frac in enumerate(fractions):
        quota = max(10, int(top * frac))
        slots = 1 if i < 3 or tier == "LITE" else 2
        tokens = [96, 192, 320, 512, 768, 1024][i]
        if tier == "LITE":
            tokens = min(tokens, 512)
        steps.append({"quota": quota, "slots": slots, "max_tokens": tokens})
    return steps


# ---------------------------------------------------------------- CPU sampling
def read_proc_stat():
    with open("/proc/stat") as f:
        parts = f.readline().split()[1:]
    vals = list(map(int, parts))
    idle = vals[3] + (vals[4] if len(vals) > 4 else 0)
    return sum(vals), idle


def unit_cpu_usec(unit):
    """CPU time used by the model server's cgroup (cgroup v2)."""
    for path in (
        f"/sys/fs/cgroup/system.slice/{unit}/cpu.stat",
        f"/sys/fs/cgroup/cpu,cpuacct/system.slice/{unit}/cpuacct.usage",
    ):
        try:
            with open(path) as f:
                text = f.read()
            if path.endswith("cpu.stat"):
                for line in text.splitlines():
                    if line.startswith("usage_usec"):
                        return int(line.split()[1])
            else:
                return int(text.strip()) // 1000
        except (OSError, ValueError):
            continue
    return None


class Governor:
    def __init__(self, cfg):
        self.cfg = cfg
        self.cores = os.cpu_count() or 1
        mem = mem_info()
        self.total_mb = mem.get("MemTotal", 2048)
        self.tier = device_tier(self.cores, self.total_mb)
        self.steps = build_steps(self.cores, self.tier)
        ideal = cfg["awake_ideal"]
        if ideal is None:
            ideal = {"LITE": 1, "CORE": 2, "APEX": 3}[self.tier]
        self.awake_ideal = min(int(ideal), len(self.steps) - 1)
        self.sleep_ideal = min(int(cfg["sleep_ideal"]), self.awake_ideal)
        self.step = self.sleep_ideal
        self.state = "sleep"
        self.lock = threading.Lock()
        self.cond = threading.Condition(self.lock)
        self.active = 0
        self.queued = 0
        self.served = 0
        self.refused = 0
        self.last_request = 0.0
        self.last_up = 0.0
        self.last_down = 0.0
        self.applied_quota = None
        self.sys_load = 0.0
        self.llm_load = 0.0       # % of one core
        self.llm_quota_use = 0.0  # % of current quota
        self.free_mb = mem.get("MemAvailable", 0)
        self.ceiling = len(self.steps) - 1
        self.history = []          # last ~10 minutes of samples
        self.events = []
        self._prev_stat = None
        self._prev_unit = None
        self._prev_t = None
        self.miner = None
        self.apply_quota(force=True)

    # -- helpers
    def log(self, msg):
        stamp = time.strftime("%H:%M:%S")
        self.events.append(f"{stamp} {msg}")
        del self.events[:-40]
        print(f"[virgo-governor] {msg}", flush=True)

    def current(self):
        return self.steps[self.step]

    def apply_quota(self, force=False):
        quota = self.current()["quota"]
        if not force and quota == self.applied_quota:
            return
        self.applied_quota = quota
        if self.cfg["dry_run"]:
            return
        cmd = ["sudo", "-n", "/usr/bin/systemctl", "set-property", "--runtime",
               self.cfg["llm_unit"], f"CPUQuota={quota}%"]
        try:
            subprocess.run(cmd, check=False, timeout=5,
                           stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        except (OSError, subprocess.TimeoutExpired):
            pass

    def set_step(self, new, why):
        new = max(0, min(new, len(self.steps) - 1))
        if new == self.step:
            return
        old = self.step
        self.step = new
        now = time.time()
        if new > old:
            self.last_up = now
        else:
            self.last_down = now
        self.apply_quota()
        self.cond.notify_all()
        s = self.current()
        self.log(f"step {old}->{new} ({why}) quota {s['quota']}% slots {s['slots']} tokens {s['max_tokens']}")

    # -- sampling
    def sample(self):
        now = time.time()
        total, idle = read_proc_stat()
        unit = unit_cpu_usec(self.cfg["llm_unit"])
        if self._prev_stat:
            dt_total = total - self._prev_stat[0]
            dt_idle = idle - self._prev_stat[1]
            if dt_total > 0:
                self.sys_load = 100.0 * (dt_total - dt_idle) / dt_total  # % of whole box
            if unit is not None and self._prev_unit is not None and self._prev_t:
                wall = now - self._prev_t
                if wall > 0:
                    self.llm_load = (unit - self._prev_unit) / 1e6 / wall * 100.0
        self._prev_stat = (total, idle)
        self._prev_unit = unit
        self._prev_t = now
        quota = self.current()["quota"]
        self.llm_quota_use = min(100.0, 100.0 * self.llm_load / quota) if quota else 0.0
        self.has_cgroup = unit is not None
        if unit is None:
            # No cgroup numbers (container or test): treat busy as full use and
            # count the whole box as Virgo's, so the ceiling stays open.
            self.llm_quota_use = 100.0 if self.active else 0.0
            self.llm_load = self.sys_load / 100.0 * self.cores * 100 if self.active else 0.0
        self.free_mb = mem_info().get("MemAvailable", self.free_mb)

    def compute_ceiling(self):
        """Highest step that still leaves headroom for the rest of the VPS."""
        box_pct = self.cores * 100
        used_by_box = self.sys_load / 100.0 * box_pct
        other = max(0.0, used_by_box - self.llm_load)
        room = box_pct - other - self.cfg["reserve_cpu_pct"]
        ceiling = 0
        for i, s in enumerate(self.steps):
            if s["quota"] <= room:
                ceiling = i
        return ceiling

    def tick(self):
        self.sample()
        cfg = self.cfg
        now = time.time()
        with self.lock:
            demand = self.active + self.queued
            self.ceiling = self.compute_ceiling()
            if demand:
                self.state = "awake"
            elif now - self.last_request > cfg["sleep_after_s"]:
                if self.state != "sleep":
                    self.log("no requests, going to sleep ideal")
                self.state = "sleep"
            elif self.state == "sleep":
                pass
            else:
                self.state = "idle"

            floor = self.awake_ideal if self.state == "awake" else self.sleep_ideal
            if self.state == "sleep" and self.step > self.sleep_ideal:
                self.set_step(self.sleep_ideal, "sleep")
            elif self.state == "awake" and self.step < self.awake_ideal:
                # SmartassV2: jump straight to the ideal speed on wake
                self.set_step(min(self.awake_ideal, self.ceiling), "wake to ideal")
            elif (self.state == "awake"
                  and (self.llm_quota_use >= cfg["max_cpu_load"] or self.queued > 0)
                  and now - self.last_up >= cfg["up_rate_ms"] / 1000.0
                  and self.step < self.ceiling):
                self.set_step(self.step + cfg["ramp_up_step"], "load high")
            elif (self.llm_quota_use <= cfg["min_cpu_load"] and not self.queued and self.step > floor
                  and now - max(self.last_down, self.last_up) >= cfg["down_rate_ms"] / 1000.0):
                self.set_step(max(floor, self.step - cfg["ramp_down_step"]), "load low")
            if self.step > self.ceiling:
                self.set_step(self.ceiling, "host needs room")

            s = self.current()
            self.history.append({
                "t": round(now, 1), "step": self.step, "quota": s["quota"],
                "sys": round(self.sys_load, 1), "llm": round(self.llm_load, 1),
                "active": self.active, "queued": self.queued, "free_mb": self.free_mb,
            })
            del self.history[:-1200]

    def run(self):
        while True:
            try:
                self.tick()
                if self.miner is not None:
                    self.miner.tick(self.cfg["sample_ms"] / 1000.0)
            except Exception as exc:  # keep governing even if one sample fails
                self.log(f"sample error: {exc}")
            time.sleep(self.cfg["sample_ms"] / 1000.0)

    # -- admission control
    def acquire(self, timeout=120):
        with self.lock:
            self.last_request = time.time()
            if self.free_mb and self.free_mb < self.cfg["min_free_mb"]:
                self.refused += 1
                self.log(f"refused request, only {self.free_mb} MB free")
                return False
            self.queued += 1
            if self.state != "awake":
                self.state = "awake"
                if self.step < self.awake_ideal:
                    self.set_step(min(self.awake_ideal, self.ceiling), "wake to ideal")
            deadline = time.time() + timeout
            while self.active >= self.current()["slots"]:
                left = deadline - time.time()
                if left <= 0:
                    self.queued -= 1
                    self.refused += 1
                    return False
                self.cond.wait(left)
            self.queued -= 1
            self.active += 1
            return True

    def release(self):
        with self.lock:
            self.active -= 1
            self.served += 1
            self.last_request = time.time()
            self.cond.notify_all()

    def status(self):
        with self.lock:
            return {
                "tier": self.tier, "cores": self.cores, "total_mb": self.total_mb,
                "state": self.state, "step": self.step, "ceiling": self.ceiling,
                "awake_ideal": self.awake_ideal, "sleep_ideal": self.sleep_ideal,
                "current": self.current(), "steps": self.steps,
                "sys_load": round(self.sys_load, 1), "llm_load": round(self.llm_load, 1),
                "llm_quota_use": round(self.llm_quota_use, 1), "free_mb": self.free_mb,
                "active": self.active, "queued": self.queued,
                "served": self.served, "refused": self.refused,
                "dry_run": self.cfg["dry_run"], "events": list(self.events[-15:]),
                "miner": self.miner.status() if self.miner else None,
                "history": self.history[-240:],
            }


# ---------------------------------------------------------------- spare-CPU miner
class Miner:
    """Gives Virgo's idle CPU to FrostQoin share mining.

    Like SmartassV2 handing the CPU back when the screen turns off: while Virgo
    is asleep or idle the miner runs at the lowest priority; when a request
    arrives it is paused (SIGSTOP) and resumed (SIGCONT) when Virgo is idle again.
    """

    def __init__(self, cfg, gov):
        self.cfg = dict(DEFAULTS["miner"], **(cfg.get("miner") or {}))
        self.gov = gov
        self.proc = None
        self.paused = False
        self.started = 0
        self.mining_s = 0.0
        self.lines = []
        self.note = ""

    @property
    def enabled(self):
        return bool(self.cfg.get("enabled") and self.cfg.get("lock"))

    def _reader(self, proc):
        for raw in proc.stdout:
            line = raw.decode(errors="replace").strip()
            if line:
                self.lines.append(time.strftime("%H:%M:%S ") + line[:200])
                del self.lines[:-20]

    def _start(self):
        cmd = ["nice", "-n", "19", self.cfg["frostweaver"], self.cfg["node"], self.cfg["lock"], "--weave"]
        try:
            self.proc = subprocess.Popen(cmd, stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
        except OSError as exc:
            self.note = f"could not start frostweaver: {exc}"
            self.proc = None
            return
        self.started += 1
        self.paused = False
        self.note = ""
        threading.Thread(target=self._reader, args=(self.proc,), daemon=True).start()
        self.gov.log(f"miner started on {self.cfg['node']}")

    def _signal(self, sig):
        try:
            self.proc.send_signal(sig)
        except (OSError, AttributeError):
            pass

    def tick(self, dt):
        if not self.enabled:
            self.note = "off (set miner.enabled and miner.lock in governor.json)"
            return
        busy = self.gov.state == "awake" or (
            self.gov.free_mb and self.gov.free_mb < self.gov.cfg["min_free_mb"])
        if self.proc is not None and self.proc.poll() is not None:
            self.gov.log(f"miner exited with code {self.proc.returncode}")
            self.proc = None
            if self.started >= 20:
                self.note = "stopped after 20 restarts; check the node address and lock"
                self.cfg["enabled"] = False
                return
        if busy:
            if self.proc is not None and not self.paused:
                self._signal(signal.SIGSTOP)
                self.paused = True
                self.gov.log("miner paused, Virgo is answering")
            return
        if self.proc is None:
            self._start()
        elif self.paused:
            self._signal(signal.SIGCONT)
            self.paused = False
            self.gov.log("miner resumed, Virgo is idle")
        if self.proc is not None:
            self.mining_s += dt

    def stop(self):
        if self.proc is not None:
            self._signal(signal.SIGCONT)
            self.proc.terminate()

    def status(self):
        running = self.proc is not None and self.proc.poll() is None
        return {
            "enabled": self.enabled,
            "state": "off" if not self.enabled else ("paused" if self.paused else ("mining" if running else "waiting")),
            "node": self.cfg.get("node"), "mining_minutes": round(self.mining_s / 60, 1),
            "restarts": max(0, self.started - 1), "note": self.note, "log": self.lines[-8:],
        }


# ---------------------------------------------------------------- HTTP side
GOV = None
CFG = None


class Handler(http.server.BaseHTTPRequestHandler):
    server_version = "VirgoGovernor/1.0"

    def log_message(self, fmt, *args):
        pass

    def authorized(self):
        if not CFG.get("token"):
            return True
        return self.headers.get("Authorization", "") == "Bearer " + CFG["token"]

    def send_json(self, code, obj):
        body = json.dumps(obj).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        path = urllib.parse.urlparse(self.path).path
        if path in ("/", "/dashboard"):
            with open(os.path.join(HERE, "dashboard.html"), "rb") as f:
                body = f.read()
            self.send_response(200)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
        elif path == "/governor/status":
            if not self.authorized():
                return self.send_json(401, {"error": "token required"})
            self.send_json(200, GOV.status())
        elif path in ("/health", "/v1/models"):
            self.proxy("GET", path, None)
        else:
            self.send_json(404, {"error": "not found"})

    def do_POST(self):
        path = urllib.parse.urlparse(self.path).path
        if path not in ("/v1/chat/completions", "/v1/completions", "/completion"):
            return self.send_json(404, {"error": "not found"})
        if not self.authorized():
            return self.send_json(401, {"error": "token required"})
        length = int(self.headers.get("Content-Length") or 0)
        if length > 1_000_000:
            return self.send_json(413, {"error": "request too large"})
        try:
            req = json.loads(self.rfile.read(length) or b"{}")
        except json.JSONDecodeError:
            return self.send_json(400, {"error": "bad json"})
        if not GOV.acquire():
            return self.send_json(503, {"error": "Virgo is busy or low on memory, try again"})
        try:
            cap = GOV.current()["max_tokens"]
            if path == "/completion":
                req["n_predict"] = min(int(req.get("n_predict") or cap), cap)
            else:
                req["max_tokens"] = min(int(req.get("max_tokens") or cap), cap)
            if path == "/v1/chat/completions":
                msgs = req.get("messages") or []
                if not any(m.get("role") == "system" for m in msgs):
                    req["messages"] = [{"role": "system", "content": CFG["system_prompt"]}] + msgs
            self.proxy("POST", path, json.dumps(req).encode())
        finally:
            GOV.release()

    def proxy(self, method, path, body):
        host, port = CFG["upstream"].rsplit(":", 1)
        try:
            conn = http.client.HTTPConnection(host, int(port), timeout=600)
            headers = {"Content-Type": "application/json"} if body else {}
            conn.request(method, path, body=body, headers=headers)
            resp = conn.getresponse()
        except OSError:
            return self.send_json(502, {"error": "model server is not running"})
        self.send_response(resp.status)
        ctype = resp.getheader("Content-Type", "application/json")
        self.send_header("Content-Type", ctype)
        length = resp.getheader("Content-Length")
        if length:
            self.send_header("Content-Length", length)
            self.end_headers()
            self.wfile.write(resp.read())
        else:
            # streamed answer (server-sent events): pass chunks straight through
            self.send_header("Connection", "close")
            self.end_headers()
            while True:
                chunk = resp.read1(4096) if hasattr(resp, "read1") else resp.read(4096)
                if not chunk:
                    break
                self.wfile.write(chunk)
                self.wfile.flush()
            self.close_connection = True
        conn.close()


class Server(socketserver.ThreadingMixIn, http.server.HTTPServer):
    daemon_threads = True
    allow_reuse_address = True


def main():
    global GOV, CFG
    CFG = load_config()
    loopback = CFG["bind"] in ("127.0.0.1", "localhost", "::1")
    if not loopback and not CFG.get("token"):
        raise SystemExit("Refusing to listen on a public address without a token (set VIRGO_TOKEN).")
    GOV = Governor(CFG)
    GOV.miner = Miner(CFG, GOV)
    signal.signal(signal.SIGTERM, lambda *_: (GOV.miner.stop(), os._exit(0)))
    GOV.log(f"tier {GOV.tier}, {GOV.cores} cores, {GOV.total_mb} MB, awake ideal step {GOV.awake_ideal}")
    threading.Thread(target=GOV.run, daemon=True).start()
    srv = Server((CFG["bind"], CFG["port"]), Handler)
    GOV.log(f"listening on {CFG['bind']}:{CFG['port']} -> model at {CFG['upstream']}")
    srv.serve_forever()


if __name__ == "__main__":
    main()
