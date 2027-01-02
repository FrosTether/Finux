import os
from argparse import Namespace
from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch

from cryptography.exceptions import InvalidSignature

from googleqoin import gq


class WalletTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        base = Path(tmp.name)
        self.a, self.b, self.file = base / "a", base / "b", base / "payment.gq"
        self.start = gq.utc_today()
        self.day = 0
        self.cmd("init", mint=None)
        self.cmd("init", self.b, mint=self.a / "mint")
        self.cmd("mint", amount=19)

    def cmd(self, command, home=None, **kwargs):
        args = Namespace(command=command, file=self.file, board=None, confirm=None)
        vars(args).update(kwargs)
        return gq.run(home or self.a, args, lambda: self.start + timedelta(days=self.day))

    def notes(self):
        return sorted((self.a / "notes").glob("*.note"))

    def test_files_and_change(self):
        self.assertEqual((self.a / "wallet.key").stat().st_mode & 0o777, 0o600)
        before = self.notes()
        self.assertEqual(sorted(gq.read(p)["body"]["amount"] for p in before), [1, 2, 16])
        self.assertEqual(self.cmd("change"), "Balance: 19")
        self.assertTrue(set(before).isdisjoint(self.notes()))
        self.assertEqual(set(gq.read(self.a / "mint/spent.json")["serials"]),
                         {p.stem for p in before})

    def test_payment_conservation_and_replay(self):
        self.cmd("pay", amount=7)
        self.assertEqual(self.cmd("balance"), "Balance: 12")
        self.assertEqual(self.cmd("receive", self.b), "Received 7")
        copy = next((self.a / "outbox").glob("*.gq"))
        with self.assertRaisesRegex(ValueError, "spent"):
            self.cmd("receive", file=copy)
        self.assertEqual(self.cmd("balance", self.b), "Balance: 7")
        self.assertEqual(self.cmd("balance"), "Balance: 12")

    def test_payment_race(self):
        self.cmd("pay", amount=19)

        def redeem(_):
            return subprocess.run(
                [sys.executable, gq.__file__, "receive", self.file],
                env=dict(os.environ, GQ_HOME=str(self.b)), capture_output=True, timeout=90)

        with ThreadPoolExecutor(max_workers=2) as pool:
            outputs = list(pool.map(redeem, range(2)))
        self.assertEqual(sorted(p.returncode for p in outputs), [0, 2], outputs)
        self.assertIn(b"already spent", b"".join(p.stderr for p in outputs))
        self.assertEqual(self.cmd("balance", self.b), "Balance: 19")

    def test_note_tamper(self):
        path = self.notes()[0]
        note = gq.read(path)
        note["body"]["amount"] *= 2
        gq.write(path, note)
        with self.assertRaises(InvalidSignature):
            self.cmd("change")

    def test_wrong_mint_and_both_transfer_signatures(self):
        self.cmd("pay", amount=5)
        other = self.a.parent / "other"
        self.cmd("init", other, mint=None)
        with self.assertRaises(InvalidSignature):
            self.cmd("receive", other)
        original = self.file.read_bytes()
        for field in ("ed", "ml"):
            self.file.write_bytes(original)
            obj = gq.read(self.file)
            sig = obj["transfer"][field]
            obj["transfer"][field] = ("0" if sig[0] != "0" else "1") + sig[1:]
            gq.write(self.file, obj)
            with self.assertRaises(InvalidSignature):
                self.cmd("receive", self.b)
        self.assertEqual(self.cmd("balance", self.b), "Balance: 0")

    def test_refusals_preserve_value(self):
        for amount in (0, -1, 20):
            with self.assertRaises(ValueError):
                self.cmd("pay", amount=amount)
        self.file.write_text("keep")
        with self.assertRaises(ValueError):
            self.cmd("pay", amount=1)
        self.assertEqual(self.file.read_text(), "keep")
        with self.assertRaises(ValueError):
            self.cmd("mint", amount=gq.MAX_AMOUNT)
        self.assertEqual(self.cmd("balance"), "Balance: 19")

    def test_restart_after_interrupted_exchange(self):
        write = gq.write

        def interrupt(path, *args, **kwargs):
            if path.suffix == ".note":
                raise OSError("interrupted")
            return write(path, *args, **kwargs)

        with patch.object(gq, "write", side_effect=interrupt), self.assertRaises(OSError):
            self.cmd("pay", amount=7)
        self.assertEqual(self.cmd("balance"), "Balance: 12")
        backup = next((self.a / "outbox").glob("*.gq"))
        self.assertEqual(self.cmd("receive", self.b, file=backup), "Received 7")

    def test_leap_day(self):
        for cycle in range(4):
            self.day = cycle * 365
            self.assertIn(f"cycle {cycle+1}/4, day 1/365", self.cmd("status"))
        self.day = 1459
        self.cmd("pay", amount=4)
        old_key = (self.a / "wallet.key").read_bytes()
        old_notes = self.notes()
        self.day = 1460
        for op in ("pay", "receive", "mint", "change"):
            with self.assertRaisesRegex(ValueError, "leap day"):
                self.cmd(op, amount=1)
        self.assertEqual(self.cmd("balance"), "Balance: 15")
        key = (self.a / "wallet.key").read_bytes()
        self.assertNotEqual(key, old_key)
        self.assertTrue(set(old_notes).isdisjoint(self.notes()))
        checkpoint = gq.read(self.a / "checkpoints/1.json")
        self.assertEqual(checkpoint["total"], 15)
        self.assertEqual(checkpoint["count"], 4)
        self.assertEqual(checkpoint["notes_sha256"], gq.digest([gq.read(p) for p in self.notes()]))
        self.assertIn("rotations: 1", self.cmd("tick"))
        self.day = 1461
        self.assertIn("cycle 1/4, day 1/365", self.cmd("status"))
        self.assertEqual((self.a / "wallet.key").read_bytes(), key)
        self.assertEqual(self.cmd("receive", self.b), "Received 4")
        self.day = 2921
        self.assertIn("leap day (off); rotations: 2", self.cmd("tick"))

    def test_missed_days(self):
        self.day = 3 * 1461 + 10
        self.assertEqual(self.cmd("balance"), "Balance: 19")
        self.assertEqual(len(list((self.a / "checkpoints").glob("*.json"))), 3)
        self.day = 120
        with self.assertRaisesRegex(ValueError, "predates"):
            self.cmd("mint", amount=1)

    def test_confirmation_gate(self):
        with patch.object(gq.subprocess, "run") as driver:
            driver.return_value.returncode = 1
            with self.assertRaisesRegex(ValueError, "declined"):
                self.cmd("pay", amount=5, confirm="neuro")
            driver.side_effect = subprocess.TimeoutExpired("neuro.py", 15)
            with self.assertRaisesRegex(ValueError, "timeout"):
                self.cmd("pay", amount=5, confirm="neuro")
            self.assertFalse(self.file.exists())
            self.assertEqual(self.cmd("balance"), "Balance: 19")
            driver.side_effect = None
            driver.return_value.returncode = 0
            self.cmd("pay", amount=5, confirm="neuro", board=0)
            self.assertEqual(driver.call_args.args[0][-1], "0")
            self.assertEqual(self.cmd("receive", self.b), "Received 5")
