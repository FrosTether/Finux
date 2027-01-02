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
import hmac
import http.client
import http.server
import json
import os
import socketserver
import subprocess
import threading
import time
import urllib.parse

import virgo_brain as brain

HERE = os.path.dirname(os.path.abspath(__file__))
# secrets.token_urlsafe(32) is 43 characters: 256 bits, which stays at 128 bits
# of security even against a quantum search (Grover halves the exponent).
MIN_PUBLIC_TOKEN = 43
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
    "max_queued": 8,             # waiting requests, in addition to active slots
    "system_prompt": "You are Virgo, the open source assistant of the Finux project. Answer clearly and briefly.",
    "dry_run": False,            # True = never call systemctl (testing)
    "token": "",                 # required when bind is not loopback
    # Grounding: which knowledge sections reach the model, and whether live
    # chain facts may be attached from a read-only FrostExplorer API.
    "knowledge": None,           # None = every section; a list narrows it
    "explorer": "",              # e.g. "http://127.0.0.1:7831"; empty = off
    "explorer_ttl_s": 20,        # seconds a fetched chain fact stays fresh
    "ground_live": True,         # attach chain facts to questions that ask for them
    "history_turns": 6,          # earlier turns kept for follow-up questions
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


def knowledge_sections(tier):
    """How much project knowledge this tier can afford in a context window.

    A 0.5B LITE box gets the chain facts, the hard limits and the identity, so
    it stays correct about the things people ask most. Bigger boxes get the
    rest.
    """
    if tier == "LITE":
        return ["chain", "limits"]
    if tier == "CORE":
        return ["chain", "resonance", "wallet", "virgo", "limits"]
    return list(brain.DEFAULT_SECTIONS)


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
        self.max_queued = cfg["max_queued"]
        if type(self.max_queued) is not int or not 0 <= self.max_queued <= 64:
            raise ValueError("max_queued must be an integer from 0 to 64")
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
        if cfg.get("knowledge") is None:
            cfg["knowledge"] = knowledge_sections(self.tier)
        self.step = self.sleep_ideal
        self.state = "sleep"
        self.lock = threading.Lock()
        self.cond = threading.Condition(self.lock)
        self.quota_changed = threading.Condition(self.lock)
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
        self.free_mb = mem.get("MemAvailable")
        self.ceiling = len(self.steps) - 1
        self.history = []          # last ~10 minutes of samples
        self.events = []
        self._prev_stat = None
        self._prev_unit = None
        self._prev_t = None
        self.feed = brain.ExplorerFeed(cfg["explorer"], ttl=cfg["explorer_ttl_s"])
        self.grounded = 0          # requests that carried live chain facts
        self.live_error = ""

    # -- helpers
    def log(self, msg):
        stamp = time.strftime("%H:%M:%S")
        self.events.append(f"{stamp} {msg}")
        del self.events[:-40]
        print(f"[virgo-governor] {msg}", flush=True)

    def current(self):
        return self.steps[self.step]

    def run_quota_worker(self):
        """One writer, no backlog: after each command pick up the latest target."""
        while not self.cfg["dry_run"]:
            with self.quota_changed:
                self.quota_changed.wait_for(lambda: self.current()["quota"] != self.applied_quota)
                quota = self.current()["quota"]
            # Never hold the admission lock while waiting on systemd.
            cmd = ["sudo", "-n", "/usr/bin/systemctl", "set-property", "--runtime",
                   self.cfg["llm_unit"], f"CPUQuota={quota}%"]
            try:
                subprocess.run(cmd, check=True, timeout=5,
                               stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
            except (OSError, subprocess.SubprocessError):
                with self.quota_changed:
                    # A timeout leaves the effective limit unknown. Retry, but
                    # don't delay a new target (especially a lower ceiling).
                    self.applied_quota = None
                    self.log(f"could not set CPU quota {quota}%, retrying")
                    self.quota_changed.wait_for(lambda: self.current()["quota"] != quota, timeout=5)
            else:
                with self.lock:
                    self.applied_quota = quota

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
        self.quota_changed.notify()
        if self.current()["slots"] > self.steps[old]["slots"]:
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
        quota = self.applied_quota or self.current()["quota"]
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
            if self.queued and self.low_memory():
                self.cond.notify_all()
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
                self.set_step(min(self.step + cfg["ramp_up_step"], self.ceiling), "load high")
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
            except Exception as exc:  # keep governing even if one sample fails
                self.log(f"sample error: {exc}")
            time.sleep(self.cfg["sample_ms"] / 1000.0)

    # -- admission control
    def low_memory(self):
        return self.free_mb is not None and self.free_mb < self.cfg["min_free_mb"]

    def acquire(self, timeout=120):
        with self.lock:
            self.last_request = time.time()
            if self.low_memory():
                self.refused += 1
                return False
            if self.state != "awake":
                self.state = "awake"
                if self.step < self.awake_ideal:
                    self.set_step(min(self.awake_ideal, self.ceiling), "wake to ideal")
            if self.active >= self.current()["slots"]:
                if self.queued >= self.max_queued:
                    self.refused += 1
                    return False
                self.queued += 1
                try:
                    ready = self.cond.wait_for(
                        lambda: self.active < self.current()["slots"] or self.low_memory(), timeout
                    )
                finally:
                    self.queued -= 1
                if not ready or self.low_memory():
                    self.refused += 1
                    return False
            self.active += 1
            return True

    def release(self):
        with self.lock:
            self.active -= 1
            self.served += 1
            self.last_request = time.time()
            self.cond.notify()

    # -- grounding
    def ground(self, question):
        """System prompt for this question, plus a count of live facts attached.

        The knowledge sections always fit. The live chain snapshot is only
        fetched when the question asks about the chain, so an idle dashboard
        never turns into a polling loop against the explorer.
        """
        sections = self.cfg.get("knowledge")
        live, note = "", ""
        if self.cfg["ground_live"] and self.feed.enabled and brain.wants_chain(question):
            live, note = self.feed.snapshot(question)
        self.live_error = note
        extra = []
        if self.cfg.get("system_prompt"):
            extra.append(self.cfg["system_prompt"])
        if live:
            extra.append(live)
        elif self.feed.enabled and self.cfg["ground_live"] and brain.wants_chain(question):
            extra.append(
                "The live chain feed is unavailable right now ("
                + (note or "no answer")
                + "). Say that the numbers are unavailable instead of guessing."
            )
        prompt = brain.build_system_prompt(sections, "\n\n".join(extra))
        return prompt, bool(live)

    def status(self):
        with self.lock:
            return {
                "tier": self.tier, "cores": self.cores, "total_mb": self.total_mb,
                "state": self.state, "step": self.step, "ceiling": self.ceiling,
                "applied_quota": self.applied_quota,
                "awake_ideal": self.awake_ideal, "sleep_ideal": self.sleep_ideal,
                "current": self.current(), "steps": self.steps,
                "sys_load": round(self.sys_load, 1), "llm_load": round(self.llm_load, 1),
                "llm_quota_use": round(self.llm_quota_use, 1), "free_mb": self.free_mb,
                "active": self.active, "queued": self.queued, "max_queued": self.max_queued,
                "served": self.served, "refused": self.refused,
                "grounded": self.grounded,
                "live": {
                    "enabled": self.feed.enabled,
                    "error": self.live_error,
                },
                "dry_run": self.cfg["dry_run"], "events": list(self.events[-15:]),
                "history": self.history[-240:],
            }


# ---------------------------------------------------------------- HTTP side
GOV = None
CFG = None


class Handler(http.server.BaseHTTPRequestHandler):
    server_version = "VirgoGovernor/1.0"
    timeout = 30  # idle client sockets must not permanently occupy a worker

    def log_message(self, fmt, *args):
        pass

    def authorized(self):
        if not CFG.get("token"):
            return True
        sent = self.headers.get("Authorization", "").encode()
        return hmac.compare_digest(sent, ("Bearer " + CFG["token"]).encode())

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
                asked = " ".join(
                    str(m.get("content") or "") for m in msgs if m.get("role") == "user"
                )
                system, live = GOV.ground(asked)
                # The governor owns the system prompt: it carries the project
                # knowledge and the live facts, so a client cannot replace it.
                rest = [m for m in msgs if m.get("role") != "system"]
                turns = brain.recent_turns(rest, CFG["history_turns"])
                req["messages"] = [{"role": "system", "content": system}] + turns
                if live:
                    GOV.grounded += 1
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
    request_queue_size = 64

    def __init__(self, address, handler, max_workers):
        self.workers = threading.BoundedSemaphore(max_workers)
        super().__init__(address, handler)

    def process_request(self, request, client_address):
        # Admission inside do_POST alone would still spawn an unbounded number
        # of threads for clients waiting to send their headers or request body.
        if not self.workers.acquire(blocking=False):
            try:
                request.setblocking(False)
                request.sendall(b"HTTP/1.0 503 Service Unavailable\r\n"
                                b"Retry-After: 1\r\nContent-Length: 0\r\n\r\n")
            except OSError:
                pass
            finally:
                self.shutdown_request(request)
            return
        try:
            super().process_request(request, client_address)
        except Exception:
            self.workers.release()
            raise

    def process_request_thread(self, request, client_address):
        try:
            super().process_request_thread(request, client_address)
        finally:
            self.workers.release()


def main():
    global GOV, CFG
    CFG = load_config()
    loopback = CFG["bind"] in ("127.0.0.1", "localhost", "::1")
    if not loopback and not CFG.get("token"):
        raise SystemExit("Refusing to listen on a public address without a token (set VIRGO_TOKEN).")
    if not loopback and len(CFG["token"]) < MIN_PUBLIC_TOKEN:
        raise SystemExit(
            f"A public token needs at least {MIN_PUBLIC_TOKEN} characters (256 bits). Make one with: "
            "python3 -c 'import secrets; print(secrets.token_urlsafe(32))'"
        )
    GOV = Governor(CFG)
    GOV.log(f"tier {GOV.tier}, {GOV.cores} cores, {GOV.total_mb} MB, awake ideal step {GOV.awake_ideal}")
    GOV.log(f"knowledge sections: {', '.join(CFG['knowledge'])}")
    if GOV.feed.enabled:
        GOV.log(f"live chain facts: read-only from {GOV.feed.base_url}")
    if not CFG["dry_run"]:
        threading.Thread(target=GOV.run_quota_worker, daemon=True).start()
    threading.Thread(target=GOV.run, daemon=True).start()
    # Leave four handlers for status, health and fast refusals when chat is full.
    workers = GOV.max_queued + max(step["slots"] for step in GOV.steps) + 4
    srv = Server((CFG["bind"], CFG["port"]), Handler, workers)
    GOV.log(f"listening on {CFG['bind']}:{CFG['port']} -> model at {CFG['upstream']}")
    srv.serve_forever()


if __name__ == "__main__":
    main()
