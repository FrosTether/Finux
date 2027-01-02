#!/usr/bin/env python3
"""Google Qoin: a single-user Unix file wallet. Test units, no real value."""
from __future__ import annotations

import argparse
from datetime import date, datetime, timezone
import fcntl
import hashlib
import json
import os
from pathlib import Path
import secrets
import subprocess
import sys
import tempfile

from cryptography.exceptions import InvalidSignature
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import ed25519, mldsa

NOTICE = "Google Qoin · test units, no real value"
MAX_AMOUNT = 2**48 - 1


def encode(obj):
    return json.dumps(obj, sort_keys=True, separators=(",", ":"), allow_nan=False).encode()


def digest(obj):
    return hashlib.sha256(encode(obj)).hexdigest()


def require(condition, reason):
    if not condition:
        raise ValueError(reason)


def read(path, limit=None):
    with path.open("rb") as stream:
        data = stream.read() if limit is None else stream.read(limit + 1)
    require(limit is None or len(data) <= limit, "file too large")
    obj = json.loads(data)
    require(isinstance(obj, dict) and encode(obj) == data, "invalid file format")
    return obj


def sync_dir(path):
    fd = os.open(path, os.O_RDONLY | os.O_DIRECTORY)
    try:
        os.fsync(fd)
    finally:
        os.close(fd)


def write(path, obj, *, exclusive=False):
    fd, tmp = tempfile.mkstemp(dir=path.parent)
    try:
        with os.fdopen(fd, "wb") as stream:
            stream.write(encode(obj))
            stream.flush()
            os.fsync(stream.fileno())
        if exclusive:
            os.link(tmp, path)  # Never overwrite someone else's payment.
        else:
            os.replace(tmp, path)
        sync_dir(path.parent)
    finally:
        Path(tmp).unlink(missing_ok=True)


def generate():
    return {"ed": secrets.token_hex(32), "ml": secrets.token_hex(32)}


class Keys:
    def __init__(self, seeds):
        self.ed = ed25519.Ed25519PrivateKey.from_private_bytes(bytes.fromhex(seeds["ed"]))
        self.ml = mldsa.MLDSA87PrivateKey.from_seed_bytes(bytes.fromhex(seeds["ml"]))
        self.public = {
            "ed": self.ed.public_key().public_bytes_raw().hex(),
            "ml": self.ml.public_key().public_bytes(
                serialization.Encoding.Raw, serialization.PublicFormat.Raw
            ).hex(),
        }
        self.id = digest(self.public)

    def sign(self, domain, body):
        message = domain + encode(body)
        return {"body": body, "ed": self.ed.sign(message).hex(),
                "ml": self.ml.sign(message).hex()}


def verify(public, domain, signed):
    require(set(signed) == {"body", "ed", "ml"}, "invalid signature envelope")
    body = signed["body"]
    message = domain + encode(body)
    ed = ed25519.Ed25519PublicKey.from_public_bytes(bytes.fromhex(public["ed"]))
    ml = mldsa.MLDSA87PublicKey.from_public_bytes(bytes.fromhex(public["ml"]))
    ed.verify(bytes.fromhex(signed["ed"]), message)
    ml.verify(bytes.fromhex(signed["ml"]), message)
    return body


NOTE = b"FINUX/GQ-TEST/1/note\0"
PAYMENT = b"FINUX/GQ-TEST/1/payment\0"


def utc_today():
    return datetime.now(timezone.utc).date()


def initialize(home, shared=None, today=None):
    home.mkdir(mode=0o700, parents=True, exist_ok=True)
    require(not any(home.iterdir()), "init needs an empty wallet directory")
    home.chmod(0o700)
    mint = shared or home / "mint"
    if shared:
        require((mint / "mint.key").is_file(), "shared mint not found")
    else:
        mint.mkdir(mode=0o700)
        write(mint / "mint.key", generate(), exclusive=True)
        write(mint / "spent.json", {"serials": []}, exclusive=True)
    for folder in ("notes", "outbox", "checkpoints"):
        (home / folder).mkdir(mode=0o700)
    write(home / "wallet.key", generate(), exclusive=True)
    write(home / "epoch.json", {"start": (today or utc_today()).isoformat(),
                                "cycle_days": 365, "rotations": 0})
    write(home / "config.json", {"mint": str(mint), "id": Keys(read(mint / "mint.key")).id})


def recover(mint):
    """Replay the trusted mint's committed file replacements under its lock."""
    pending = mint / "pending.json"
    if not pending.exists():
        return
    tx = read(pending)
    home = Path(tx["home"])
    write(mint / "spent.json", {"serials": tx["spent"]})
    for name, obj in tx["files"].items():
        write(home / name, obj)
    for serial in tx["remove"]:
        (home / "notes" / f"{serial}.note").unlink(missing_ok=True)
    sync_dir(home / "notes")
    pending.unlink()
    sync_dir(mint)


class Wallet:
    """Use only while holding the shared mint lock. One operation per instance."""

    def __init__(self, home, mint):
        self.home, self.mint = home, mint
        self.keys = Keys(read(home / "wallet.key"))
        self.issuer = Keys(read(mint / "mint.key"))
        require(self.issuer.id == read(home / "config.json")["id"], "mint changed")
        self.spent = set(read(mint / "spent.json")["serials"])
        self.notes = {}
        for path in sorted((home / "notes").glob("*.note")):
            serial, value = self.validate(read(path, 32768), self.keys.id)
            require(path.name == f"{serial}.note", "incorrect note filename")
            self.notes[serial] = value
        self.total = sum(self.notes.values())

    def validate(self, note, owner):
        body = verify(self.issuer.public, NOTE, note)
        require(body["owner"] == owner, "wrong note owner")
        serial, amount = body["serial"], body["amount"]
        require(serial not in self.spent, "note already spent")
        require(type(amount) is int and 0 < amount <= MAX_AMOUNT and
                amount.bit_count() == 1, "invalid denomination")
        return serial, amount

    def issue(self, amount, owner):
        require(0 <= amount <= MAX_AMOUNT, "balance limit exceeded")
        while amount:
            value = amount & -amount
            amount -= value
            yield self.issuer.sign(NOTE, {"serial": secrets.token_hex(32),
                                          "amount": value, "owner": owner})

    def replace(self, balance, *, received=(), epoch=None, files=None):
        # Consolidate into at most 48 denominations, consuming all old serials.
        files = dict(files or {})
        owner = self.keys.id
        if epoch:
            files["wallet.key"] = generate()
            owner = Keys(files["wallet.key"]).id
        notes = list(self.issue(balance, owner))
        for note in notes:
            files[f"notes/{note['body']['serial']}.note"] = note
        if epoch:
            files["epoch.json"] = epoch
            files[f"checkpoints/{epoch['rotations']}.json"] = {
                "count": len(notes), "total": balance, "owner": owner,
                "notes_sha256": digest(sorted(notes, key=lambda n: n["body"]["serial"])),
            }
        spent = self.spent.union(self.notes, received)
        write(self.mint / "pending.json", {
            "home": str(self.home), "remove": list(self.notes),
            "spent": sorted(spent), "files": files,
        }, exclusive=True)
        recover(self.mint)

    def pay(self, amount, output):
        require(0 < amount <= self.total, "insufficient balance or invalid amount")
        require(output.suffix == ".gq" and not os.path.lexists(output)
                and output.parent.is_dir(), "choose a new .gq file in an existing folder")
        notes = list(self.issue(amount, self.keys.id))
        payment = {"sender": self.keys.public,
                   "transfer": self.keys.sign(PAYMENT, {"notes": notes})}
        backup = f"outbox/{digest(payment)}.gq"
        self.replace(self.total - amount, files={backup: payment})
        try:
            write(output, payment, exclusive=True)
        except OSError as exc:
            raise ValueError(f"payment issued; export failed, recover {self.home / backup}") from exc
        return f"Paid {amount} to bearer file {output}"

    def receive(self, path):
        payment = read(path, 1024 * 1024)
        require(set(payment) == {"sender", "transfer"}, "invalid payment")
        sender = payment["sender"]
        body = verify(sender, PAYMENT, payment["transfer"])
        notes = body["notes"]
        require(isinstance(notes, list) and 1 <= len(notes) <= 48, "invalid payment size")
        received = {}
        for note in notes:
            serial, value = self.validate(note, digest(sender))
            require(serial not in received and serial not in self.notes, "duplicate note")
            received[serial] = value
        amount = sum(received.values())
        self.replace(self.total + amount, received=received)
        return f"Received {amount}"


def tick(wallet, today):
    epoch = read(wallet.home / "epoch.json")
    elapsed = (today - date.fromisoformat(epoch["start"])).days
    days = epoch["cycle_days"]
    require(type(days) is int and days > 0 and elapsed >= 0, "invalid wallet date or cycle")
    period, day = divmod(elapsed, 4 * days + 1)
    off = day == 4 * days
    due = period + int(off)
    require(0 <= epoch["rotations"] <= due, "clock predates wallet rollover")
    while epoch["rotations"] < due:
        epoch["rotations"] += 1
        wallet.replace(wallet.total, epoch=epoch)
        wallet = Wallet(wallet.home, wallet.mint)
    state = "leap day (off)" if off else f"cycle {1 + day // days}/4, day {1 + day % days}/{days}"
    return wallet, off, f"{state}; rotations: {due}; balance: {wallet.total}"


def confirm_neuro(board):
    # Bound native driver setup as well as sampling; no wallet material is passed.
    label = "simulated board" if board == -1 else f"board {board}"
    print(f"BrainFlow {label}: 2 s baseline, then 2 s gesture. Not proof of intent.",
          file=sys.stderr)
    try:
        result = subprocess.run(
            [sys.executable, Path(__file__).with_name("neuro.py"), str(board)],
            timeout=15, check=False,
        )
    except subprocess.TimeoutExpired:
        raise ValueError("signal timeout; payment declined") from None
    require(result.returncode == 0, "no confirmation; payment declined")


def run(home, args, clock=utc_today):
    if args.command == "init":
        initialize(home, args.mint.resolve() if args.mint else None, clock())
        return f"Initialized {home}"
    mint = Path(read(home / "config.json")["mint"])
    with (mint / "lock").open("a") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        recover(mint)
        today = clock()
        wallet, off, status = tick(Wallet(home, mint), today)
        if args.command in ("tick", "status"):
            return status
        require(not off or args.command == "balance", "leap day: wallet off until next UTC day")
        if args.command == "pay":
            if args.confirm == "neuro":
                require(0 < args.amount <= wallet.total, "invalid payment amount")
                confirm_neuro(args.board if args.board is not None else -1)
                require(clock() == today, "UTC date changed; retry payment")
            else:
                require(args.board is None, "--board requires --confirm neuro")
            return wallet.pay(args.amount, args.file)
        if args.command == "receive":
            return wallet.receive(args.file)
        total = wallet.total
        if args.command == "mint":
            require(args.amount > 0, "mint amount must be positive")
            total += args.amount
            wallet.replace(total)
        elif args.command == "change":
            wallet.replace(total)
        return f"Balance: {total}"


def main():
    parser = argparse.ArgumentParser(description=NOTICE)
    commands = parser.add_subparsers(dest="command", required=True)
    commands.add_parser("init").add_argument("--mint", type=Path, help="existing local mint folder")
    commands.add_parser("mint").add_argument("amount", type=int)
    commands.add_parser("balance")
    commands.add_parser("status")
    commands.add_parser("tick", help="catch up missed leap-day rollovers")
    commands.add_parser("change", help="exchange current notes for fresh denominations")
    pay = commands.add_parser("pay")
    pay.add_argument("amount", type=int)
    pay.add_argument("file", type=Path)
    pay.add_argument("--confirm", choices=["neuro"], help="require an experimental alpha rise")
    pay.add_argument("--board", type=int, help="BrainFlow board ID (default: -1, synthetic)")
    commands.add_parser("receive").add_argument("file", type=Path)
    args = parser.parse_args()
    os.umask(0o077)
    home = Path(os.environ.get("GQ_HOME", "~/.googleqoin")).expanduser().resolve()
    print(NOTICE, file=sys.stderr)
    try:
        print(run(home, args))
    except InvalidSignature:
        parser.error("invalid signature")
    except (OSError, ValueError, TypeError, KeyError, RecursionError) as exc:
        parser.error(f"operation refused: {exc}")


if __name__ == "__main__":
    main()
