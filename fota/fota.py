#!/usr/bin/env python3
"""FOTA/1 — Frozen Over-The-Air updates for Finux devices.

One file, three jobs:

  * Publisher: ``keygen`` and ``release`` build a signed manifest for a payload.
  * Host:      ``serve`` hands a release folder out over plain HTTP (LAN/dev).
               Any static host works too: GitHub Releases, Cloudflare, surge.
  * Device:    ``check``, ``apply`` and ``rollback`` verify, stage into an A/B
               slot, health-check, switch, and roll back on failure.

Every manifest carries two signatures, Ed25519 and ML-DSA-87, and a device
accepts it only when both verify against the keys it has pinned. The host and
the network are never trusted. See PROTOCOL.md for the full spec.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import shutil
import subprocess
import sys
import tarfile
import tempfile
import time
import urllib.parse
import urllib.request
import zipfile
from dataclasses import dataclass
from pathlib import Path

from cryptography.exceptions import InvalidSignature
from cryptography.hazmat.primitives import serialization as ser
from cryptography.hazmat.primitives.asymmetric import ed25519, mldsa

PROTOCOL = "FOTA/1"
DOMAIN = b"FOTA/1 manifest\n"
MAX_MANIFEST_BYTES = 256 * 1024
INSTALL_TYPES = ("archive", "file", "trust")
SLOTS = ("A", "B")


class FotaError(Exception):
    """Any reason an update is refused. The message says which check failed."""


# ---------------------------------------------------------------- helpers

def canonical(obj) -> bytes:
    return json.dumps(obj, sort_keys=True, separators=(",", ":"), ensure_ascii=False).encode()


def hash_file(path: Path) -> dict:
    s256, s3 = hashlib.sha256(), hashlib.sha3_512()
    size = 0
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 16), b""):
            s256.update(chunk)
            s3.update(chunk)
            size += len(chunk)
    return {"size": size, "sha256": s256.hexdigest(), "sha3_512": s3.hexdigest()}


def raw_pub(key) -> bytes:
    return key.public_bytes(ser.Encoding.Raw, ser.PublicFormat.Raw)


def make_key_id(ed_pub: bytes, ml_pub: bytes) -> str:
    return hashlib.sha256(b"FOTA/1 key\n" + ed_pub + ml_pub).hexdigest()[:16]


def write_private(path: Path, data: bytes) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
    with os.fdopen(fd, "wb") as f:
        f.write(data)


def atomic_write(path: Path, data: bytes) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_name(path.name + ".tmp")
    with open(tmp, "wb") as f:
        f.write(data)
        f.flush()
        os.fsync(f.fileno())
    os.replace(tmp, path)


# ---------------------------------------------------------------- keys

@dataclass
class SigningKey:
    ed: ed25519.Ed25519PrivateKey
    ml: mldsa.MLDSA87PrivateKey

    @property
    def key_id(self) -> str:
        return make_key_id(raw_pub(self.ed.public_key()), raw_pub(self.ml.public_key()))

    def public_entry(self) -> dict:
        return {
            "key_id": self.key_id,
            "ed25519": raw_pub(self.ed.public_key()).hex(),
            "ml_dsa_87": raw_pub(self.ml.public_key()).hex(),
        }

    @classmethod
    def generate(cls) -> "SigningKey":
        return cls(ed25519.Ed25519PrivateKey.generate(), mldsa.MLDSA87PrivateKey.generate())

    @classmethod
    def load(cls, path: Path) -> "SigningKey":
        d = json.loads(Path(path).read_text())
        if d.get("protocol") != PROTOCOL:
            raise FotaError("not a FOTA/1 signing key")
        return cls(
            ed25519.Ed25519PrivateKey.from_private_bytes(bytes.fromhex(d["ed25519_seed"])),
            mldsa.MLDSA87PrivateKey.from_seed_bytes(bytes.fromhex(d["ml_dsa_87_seed"])),
        )

    def save(self, path: Path) -> None:
        nope = ser.NoEncryption()
        d = {
            "protocol": PROTOCOL,
            "key_id": self.key_id,
            "ed25519_seed": self.ed.private_bytes(ser.Encoding.Raw, ser.PrivateFormat.Raw, nope).hex(),
            "ml_dsa_87_seed": self.ml.private_bytes(ser.Encoding.Raw, ser.PrivateFormat.Raw, nope).hex(),
        }
        write_private(Path(path), (json.dumps(d, indent=2) + "\n").encode())


def load_trust(obj) -> dict:
    """Parse and check a trust file: the public keys a device pins."""
    if obj.get("protocol") != PROTOCOL:
        raise FotaError("trust file is not FOTA/1")
    keys = obj.get("keys") or []
    threshold = int(obj.get("threshold", 1))
    if threshold < 1 or threshold > len(keys):
        raise FotaError("trust file threshold doesn't fit its keys")
    for k in keys:
        ed, ml = bytes.fromhex(k["ed25519"]), bytes.fromhex(k["ml_dsa_87"])
        if make_key_id(ed, ml) != k["key_id"]:
            raise FotaError(f"trust key {k['key_id']} doesn't match its public keys")
    return obj


# ---------------------------------------------------------------- manifests

def sign_manifest(signed: dict, keys: list[SigningKey]) -> dict:
    msg = DOMAIN + canonical(signed)
    return {
        "signed": signed,
        "signatures": [
            {"key_id": k.key_id, "ed25519": k.ed.sign(msg).hex(), "ml_dsa_87": k.ml.sign(msg).hex()}
            for k in keys
        ],
    }


def verify_manifest(doc: dict, trust: dict) -> dict:
    """Return the signed body if enough pinned keys signed it with BOTH algorithms."""
    trust = load_trust(trust)
    signed = doc.get("signed")
    if not isinstance(signed, dict):
        raise FotaError("manifest has no signed body")
    msg = DOMAIN + canonical(signed)
    pinned = {k["key_id"]: k for k in trust["keys"]}
    good = set()
    for sig in doc.get("signatures") or []:
        k = pinned.get(sig.get("key_id"))
        if not k or sig["key_id"] in good:
            continue
        try:
            ed25519.Ed25519PublicKey.from_public_bytes(bytes.fromhex(k["ed25519"])).verify(
                bytes.fromhex(sig["ed25519"]), msg)
            mldsa.MLDSA87PublicKey.from_public_bytes(bytes.fromhex(k["ml_dsa_87"])).verify(
                bytes.fromhex(sig["ml_dsa_87"]), msg)
        except (InvalidSignature, ValueError, KeyError):
            continue
        good.add(sig["key_id"])
    if len(good) < int(trust.get("threshold", 1)):
        raise FotaError(f"signature check failed ({len(good)} of {trust.get('threshold', 1)} keys)")
    if signed.get("protocol") != PROTOCOL:
        raise FotaError("manifest is not FOTA/1")
    return signed


def build_release(payload: Path, out_dir: Path, keys: list[SigningKey], *, product: str,
                  channel: str, version: str, sequence: int, install: str = "archive",
                  expires_days: float = 30, notes: str = "", now: float | None = None) -> dict:
    if install not in INSTALL_TYPES:
        raise FotaError(f"install type must be one of {INSTALL_TYPES}")
    if install == "trust":
        load_trust(json.loads(Path(payload).read_text()))
    now = time.time() if now is None else now
    out_dir = Path(out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    payload = Path(payload)
    dest = out_dir / payload.name
    if dest.resolve() != payload.resolve():
        shutil.copyfile(payload, dest)
    signed = {
        "protocol": PROTOCOL,
        "product": product,
        "channel": channel,
        "version": version,
        "sequence": int(sequence),
        "created": int(now),
        "expires": int(now + expires_days * 86400),
        "install": install,
        "payload": {"file": payload.name, **hash_file(dest)},
        "notes": notes,
    }
    doc = sign_manifest(signed, keys)
    atomic_write(out_dir / "manifest.json", (json.dumps(doc, indent=2) + "\n").encode())
    return doc


# ---------------------------------------------------------------- transport

def fetch(src: str, dest: Path | None = None, limit: int = MAX_MANIFEST_BYTES, timeout: float = 30) -> bytes | None:
    """Read a URL or local path, refusing anything bigger than ``limit``."""
    if "://" in src and not src.startswith("file://"):
        if not src.startswith(("https://", "http://")):
            raise FotaError("only http(s) and file sources are allowed")
        stream = urllib.request.urlopen(urllib.request.Request(src, headers={"User-Agent": "fota/1"}),
                                        timeout=timeout)
    else:
        stream = open(urllib.parse.urlparse(src).path if src.startswith("file://") else src, "rb")
    with stream:
        out = open(dest, "wb") if dest else None
        buf, total = [], 0
        try:
            for chunk in iter(lambda: stream.read(1 << 16), b""):
                total += len(chunk)
                if total > limit:
                    raise FotaError("download is larger than the manifest allows")
                (out.write(chunk) if out else buf.append(chunk))
        finally:
            if out:
                out.close()
    return None if dest else b"".join(buf)


def sibling(manifest_src: str, name: str) -> str:
    if "/" in name or "\\" in name or name in ("", ".", ".."):
        raise FotaError("payload file name must be a plain name")
    if "://" in manifest_src:
        return urllib.parse.urljoin(manifest_src, urllib.parse.quote(name))
    return str(Path(manifest_src).parent / name)


# ---------------------------------------------------------------- device

class Device:
    """One product's update state on a device.

    Layout under ``root``::

        trust.json        pinned public keys (put there at provisioning)
        state.json        installed sequence/version, active slot, history
        slots/A, slots/B  the two install slots
        current -> slots/A|B
        incoming/         downloads in progress
    """

    def __init__(self, root: Path, product: str, channel: str = "stable"):
        self.root = Path(root)
        self.product, self.channel = product, channel

    # state ---------------------------------------------------------------
    @property
    def state_path(self) -> Path:
        return self.root / "state.json"

    def state(self) -> dict:
        if self.state_path.exists():
            return json.loads(self.state_path.read_text())
        return {"sequence": 0, "version": None, "slot": None, "previous_slot": None,
                "previous": None, "failed": []}

    def save_state(self, st: dict) -> None:
        atomic_write(self.state_path, (json.dumps(st, indent=2) + "\n").encode())

    def trust(self) -> dict:
        p = self.root / "trust.json"
        if not p.exists():
            raise FotaError(f"no trust.json in {self.root}; copy your public trust file there first")
        return json.loads(p.read_text())

    def switch(self, slot: str) -> None:
        link = self.root / "current"
        tmp = self.root / "current.tmp"
        if tmp.is_symlink() or tmp.exists():
            tmp.unlink()
        os.symlink(Path("slots") / slot, tmp)
        os.replace(tmp, link)

    # checks --------------------------------------------------------------
    def check(self, manifest_src: str, now: float | None = None) -> dict:
        """Verify a manifest and say whether it is new. Downloads nothing big."""
        now = time.time() if now is None else now
        doc = json.loads(fetch(manifest_src))
        signed = verify_manifest(doc, self.trust())
        if signed.get("product") != self.product:
            raise FotaError(f"manifest is for {signed.get('product')}, not {self.product}")
        if signed.get("channel") != self.channel:
            raise FotaError(f"manifest is for channel {signed.get('channel')}, not {self.channel}")
        if signed.get("install") not in INSTALL_TYPES:
            raise FotaError("unknown install type")
        if int(signed["expires"]) <= now:
            raise FotaError("manifest has expired (a host may be replaying an old one)")
        st = self.state()
        seq = int(signed["sequence"])
        if seq <= int(st["sequence"]):
            raise FotaError(f"sequence {seq} is not newer than installed {st['sequence']}")
        if seq in st.get("failed", []):
            raise FotaError(f"sequence {seq} failed its health check here before; skipping it")
        return signed

    def download(self, manifest_src: str, signed: dict) -> Path:
        p = signed["payload"]
        inbox = self.root / "incoming"
        inbox.mkdir(parents=True, exist_ok=True)
        dest = inbox / f"{signed['sequence']}-{Path(p['file']).name}"
        fetch(sibling(manifest_src, p["file"]), dest=dest, limit=int(p["size"]), timeout=300)
        got = hash_file(dest)
        if got != {"size": p["size"], "sha256": p["sha256"], "sha3_512": p["sha3_512"]}:
            dest.unlink(missing_ok=True)
            raise FotaError("payload doesn't match the signed size and hashes")
        return dest

    # install -------------------------------------------------------------
    def _unpack(self, payload: Path, slot_dir: Path, kind: str, name: str) -> None:
        if slot_dir.exists():
            shutil.rmtree(slot_dir)
        slot_dir.mkdir(parents=True)
        if kind == "file":
            shutil.copyfile(payload, slot_dir / name)
            return
        if zipfile.is_zipfile(payload):
            with zipfile.ZipFile(payload) as z:
                base = slot_dir.resolve()
                for member in z.namelist():
                    target = (slot_dir / member).resolve()
                    if base != target and base not in target.parents:
                        raise FotaError(f"archive entry {member!r} points outside the slot")
                z.extractall(slot_dir)
        elif tarfile.is_tarfile(payload):
            with tarfile.open(payload) as t:
                try:
                    t.extractall(slot_dir, filter="data")
                except tarfile.FilterError as e:
                    raise FotaError(f"unsafe archive entry: {e}") from e
        else:
            raise FotaError("archive payload is neither zip nor tar")

    def _health(self, cmd: str | None, slot_dir: Path, timeout: float) -> bool:
        if not cmd:
            return True
        env = dict(os.environ, FOTA_SLOT=str(slot_dir), FOTA_ROOT=str(self.root))
        try:
            return subprocess.run(cmd, shell=True, env=env, timeout=timeout).returncode == 0
        except subprocess.TimeoutExpired:
            return False

    def apply(self, manifest_src: str, health: str | None = None, health_timeout: float = 120,
              now: float | None = None, log=print) -> dict:
        signed = self.check(manifest_src, now=now)
        log(f"FOTA: {signed['product']} {signed['version']} (sequence {signed['sequence']}) verified")
        payload = self.download(manifest_src, signed)
        st = self.state()
        try:
            if signed["install"] == "trust":
                new_trust = load_trust(json.loads(payload.read_text()))
                atomic_write(self.root / "trust.json", (json.dumps(new_trust, indent=2) + "\n").encode())
                st.update(sequence=int(signed["sequence"]))
                self.save_state(st)
                log("FOTA: trust keys rotated")
                return st

            target = "B" if st.get("slot") == "A" else "A"
            slot_dir = self.root / "slots" / target
            self._unpack(payload, slot_dir, signed["install"], signed["payload"]["file"])

            if not self._health(health, slot_dir, health_timeout):
                st.setdefault("failed", []).append(int(signed["sequence"]))
                self.save_state(st)
                raise FotaError("new slot failed its health check; still on the old one")

            old = st.get("slot")
            self.switch(target)
            if not self._health(health, self.root / "current", health_timeout):
                if old:
                    self.switch(old)
                st.setdefault("failed", []).append(int(signed["sequence"]))
                self.save_state(st)
                raise FotaError("health check failed after the switch; rolled back")

            st.update(previous_slot=old, previous={"version": st.get("version"), "sequence": st.get("sequence")},
                      slot=target, version=signed["version"], sequence=int(signed["sequence"]),
                      installed_at=int(time.time()))
            self.save_state(st)
            log(f"FOTA: now running {signed['version']} from slot {target}")
            return st
        finally:
            payload.unlink(missing_ok=True)

    def rollback(self, log=print) -> dict:
        st = self.state()
        prev = st.get("previous_slot")
        if not prev or not (self.root / "slots" / prev).exists():
            raise FotaError("no previous slot to roll back to")
        self.switch(prev)
        # Keep the sequence as is, so an attacker can't use a rollback to
        # get an older signed manifest accepted again.
        st.setdefault("failed", []).append(int(st["sequence"]))
        st.update(slot=prev, previous_slot=st.get("slot"),
                  version=(st.get("previous") or {}).get("version"))
        self.save_state(st)
        log(f"FOTA: rolled back to slot {prev}")
        return st


# ---------------------------------------------------------------- CLI

def main(argv=None) -> int:
    ap = argparse.ArgumentParser(prog="fota", description="Frozen Over-The-Air updates (FOTA/1)")
    sub = ap.add_subparsers(dest="cmd", required=True)

    g = sub.add_parser("keygen", help="make a signing key and its public trust file")
    g.add_argument("--out", default="fota-keys")

    r = sub.add_parser("release", help="sign a payload into a release folder")
    r.add_argument("payload")
    r.add_argument("--key", action="append", required=True, help="signing key file (repeat for more signers)")
    r.add_argument("--product", required=True)
    r.add_argument("--channel", default="stable")
    r.add_argument("--version", required=True)
    r.add_argument("--sequence", type=int, help="must go up with every release (default: last + 1)")
    r.add_argument("--install", choices=INSTALL_TYPES, default="archive")
    r.add_argument("--expires-days", type=float, default=30)
    r.add_argument("--notes", default="")
    r.add_argument("--out", default="dist")

    v = sub.add_parser("verify", help="check a manifest against a trust file")
    v.add_argument("manifest")
    v.add_argument("--trust", required=True)

    s = sub.add_parser("serve", help="serve a release folder over HTTP (LAN or testing)")
    s.add_argument("dir", nargs="?", default="dist")
    s.add_argument("--port", type=int, default=8080)

    for name, helptext in (("check", "verify the latest manifest and say if it is new"),
                           ("apply", "verify, install into the spare slot, health-check, switch"),
                           ("rollback", "switch back to the previous slot"),
                           ("status", "show what is installed")):
        c = sub.add_parser(name, help=helptext)
        c.add_argument("--root", required=True, help="device state folder, e.g. /var/lib/fota/finux")
        c.add_argument("--product", required=True)
        c.add_argument("--channel", default="stable")
        if name in ("check", "apply"):
            c.add_argument("--manifest", required=True, help="manifest URL or path")
        if name == "apply":
            c.add_argument("--health", help="command that must exit 0; $FOTA_SLOT is the new slot")
            c.add_argument("--health-timeout", type=float, default=120)

    a = ap.parse_args(argv)
    try:
        if a.cmd == "keygen":
            out = Path(a.out)
            k = SigningKey.generate()
            k.save(out / "fota-signing.key")
            trust = {"protocol": PROTOCOL, "threshold": 1, "keys": [k.public_entry()]}
            atomic_write(out / "trust.json", (json.dumps(trust, indent=2) + "\n").encode())
            print(f"key {k.key_id}: secret in {out/'fota-signing.key'} (keep it offline), "
                  f"public in {out/'trust.json'} (copy to every device)")
        elif a.cmd == "release":
            keys = [SigningKey.load(Path(p)) for p in a.key]
            seq = a.sequence
            old = Path(a.out) / "manifest.json"
            if seq is None:
                seq = json.loads(old.read_text())["signed"]["sequence"] + 1 if old.exists() else 1
            doc = build_release(Path(a.payload), Path(a.out), keys, product=a.product, channel=a.channel,
                                version=a.version, sequence=seq, install=a.install,
                                expires_days=a.expires_days, notes=a.notes)
            s_ = doc["signed"]
            print(f"signed {s_['product']} {s_['version']} sequence {s_['sequence']} -> {Path(a.out)/'manifest.json'}")
        elif a.cmd == "verify":
            signed = verify_manifest(json.loads(fetch(a.manifest)), json.loads(Path(a.trust).read_text()))
            print(json.dumps(signed, indent=2))
        elif a.cmd == "serve":
            import functools
            import http.server
            handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=a.dir)
            with http.server.ThreadingHTTPServer(("", a.port), handler) as httpd:
                print(f"FOTA: serving {a.dir} on port {a.port}")
                httpd.serve_forever()
        else:
            dev = Device(Path(a.root), a.product, a.channel)
            if a.cmd == "check":
                s_ = dev.check(a.manifest)
                print(f"update ready: {s_['version']} (sequence {s_['sequence']})")
            elif a.cmd == "apply":
                dev.apply(a.manifest, health=a.health, health_timeout=a.health_timeout)
            elif a.cmd == "rollback":
                dev.rollback()
            else:
                print(json.dumps(dev.state(), indent=2))
    except FotaError as e:
        print(f"FOTA: refused: {e}", file=sys.stderr)
        return 2
    return 0


if __name__ == "__main__":
    sys.exit(main())
