"""Tests for FOTA/1. Run from the repo root: python3 -m unittest discover -s fota/tests"""
import io
import json
import os
import sys
import tarfile
import tempfile
import threading
import time
import unittest
import zipfile
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import fota  # noqa: E402
from fota import Device, FotaError, SigningKey, build_release, verify_manifest  # noqa: E402

PRODUCT = "frostbox"


def make_tar(path: Path, files: dict) -> Path:
    with tarfile.open(path, "w:gz") as t:
        for name, body in files.items():
            data = body.encode()
            info = tarfile.TarInfo(name)
            info.size = len(data)
            t.addfile(info, io.BytesIO(data))
    return path


class Base(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp())
        self.key = SigningKey.generate()
        self.trust = {"protocol": fota.PROTOCOL, "threshold": 1, "keys": [self.key.public_entry()]}
        self.dist = self.tmp / "dist"
        self.root = self.tmp / "device"
        self.root.mkdir()
        (self.root / "trust.json").write_text(json.dumps(self.trust))
        self.dev = Device(self.root, PRODUCT)

    def release(self, version, seq, files=None, **kw):
        payload = make_tar(self.tmp / f"app-{version}.tar.gz", files or {"VERSION": version})
        return build_release(payload, self.dist, [self.key], product=PRODUCT, channel="stable",
                             version=version, sequence=seq, **kw)

    @property
    def manifest(self):
        return str(self.dist / "manifest.json")

    def quiet(self, *_):
        pass


class SigningTests(Base):
    def test_roundtrip_and_key_file(self):
        doc = self.release("1.0.0", 1)
        self.assertEqual(verify_manifest(doc, self.trust)["version"], "1.0.0")
        kf = self.tmp / "k.key"
        self.key.save(kf)
        self.assertEqual(oct(kf.stat().st_mode & 0o777), "0o600")
        self.assertEqual(SigningKey.load(kf).key_id, self.key.key_id)

    def test_both_signatures_are_required(self):
        doc = self.release("1.0.0", 1)
        for alg in ("ed25519", "ml_dsa_87"):
            bad = json.loads(json.dumps(doc))
            sig = bytearray.fromhex(bad["signatures"][0][alg])
            sig[5] ^= 1
            bad["signatures"][0][alg] = sig.hex()
            with self.assertRaises(FotaError, msg=alg):
                verify_manifest(bad, self.trust)

    def test_tampered_body_rejected(self):
        doc = self.release("1.0.0", 1)
        doc["signed"]["sequence"] = 99
        with self.assertRaises(FotaError):
            verify_manifest(doc, self.trust)

    def test_unknown_key_rejected(self):
        other = SigningKey.generate()
        payload = make_tar(self.tmp / "x.tar.gz", {"a": "b"})
        doc = build_release(payload, self.tmp / "o", [other], product=PRODUCT, channel="stable",
                            version="6.6.6", sequence=1)
        with self.assertRaises(FotaError):
            verify_manifest(doc, self.trust)

    def test_threshold_two_of_two(self):
        second = SigningKey.generate()
        trust = {"protocol": fota.PROTOCOL, "threshold": 2,
                 "keys": [self.key.public_entry(), second.public_entry()]}
        doc = self.release("1.0.0", 1)
        with self.assertRaises(FotaError):
            verify_manifest(doc, trust)
        doc2 = fota.sign_manifest(doc["signed"], [self.key, second])
        self.assertEqual(verify_manifest(doc2, trust)["sequence"], 1)


class DeviceTests(Base):
    def test_install_upgrade_and_rollback(self):
        self.release("1.0.0", 1)
        self.dev.apply(self.manifest, log=self.quiet)
        self.assertEqual((self.root / "current" / "VERSION").read_text(), "1.0.0")
        self.release("1.1.0", 2)
        st = self.dev.apply(self.manifest, log=self.quiet)
        self.assertEqual((st["slot"], st["previous_slot"]), ("B", "A"))
        self.assertEqual((self.root / "current" / "VERSION").read_text(), "1.1.0")
        self.dev.rollback(log=self.quiet)
        self.assertEqual((self.root / "current" / "VERSION").read_text(), "1.0.0")
        # The rolled-back release can't sneak back in, but a newer one can.
        with self.assertRaises(FotaError):
            self.dev.check(self.manifest)
        self.release("1.2.0", 3)
        self.dev.apply(self.manifest, log=self.quiet)
        self.assertEqual((self.root / "current" / "VERSION").read_text(), "1.2.0")

    def test_replay_of_old_manifest_rejected(self):
        self.release("1.0.0", 1)
        old = (self.dist / "manifest.json").read_text()
        self.dev.apply(self.manifest, log=self.quiet)
        self.release("1.1.0", 2)
        self.dev.apply(self.manifest, log=self.quiet)
        (self.dist / "manifest.json").write_text(old)
        with self.assertRaisesRegex(FotaError, "not newer"):
            self.dev.check(self.manifest)

    def test_expired_manifest_rejected(self):
        self.release("1.0.0", 1, expires_days=1)
        with self.assertRaisesRegex(FotaError, "expired"):
            self.dev.check(self.manifest, now=time.time() + 2 * 86400)

    def test_wrong_product_or_channel(self):
        self.release("1.0.0", 1)
        with self.assertRaisesRegex(FotaError, "not cookie"):
            Device(self.root, "cookie").check(self.manifest)
        with self.assertRaisesRegex(FotaError, "channel"):
            Device(self.root, PRODUCT, "beta").check(self.manifest)

    def test_swapped_payload_rejected(self):
        doc = self.release("1.0.0", 1)
        make_tar(self.dist / doc["signed"]["payload"]["file"], {"VERSION": "evil"})
        with self.assertRaisesRegex(FotaError, "doesn't match|larger"):
            self.dev.apply(self.manifest, log=self.quiet)
        self.assertFalse((self.root / "current").exists())

    def test_health_check_failure_keeps_old_slot(self):
        self.release("1.0.0", 1)
        self.dev.apply(self.manifest, log=self.quiet)
        self.release("1.1.0", 2, files={"VERSION": "1.1.0", "broken": "1"})
        with self.assertRaisesRegex(FotaError, "health"):
            self.dev.apply(self.manifest, health='test ! -e "$FOTA_SLOT/broken"', log=self.quiet)
        self.assertEqual((self.root / "current" / "VERSION").read_text(), "1.0.0")
        with self.assertRaisesRegex(FotaError, "failed its health check"):
            self.dev.check(self.manifest)

    def test_path_traversal_archive_refused(self):
        payload = make_tar(self.tmp / "evil.tar.gz", {"../../escape": "x"})
        build_release(payload, self.dist, [self.key], product=PRODUCT, channel="stable",
                      version="1.0.0", sequence=1)
        with self.assertRaises(FotaError):
            self.dev.apply(self.manifest, log=self.quiet)
        self.assertFalse((self.tmp / "escape").exists())

    def test_zip_traversal_refused(self):
        payload = self.tmp / "evil.zip"
        with zipfile.ZipFile(payload, "w") as z:
            z.writestr("../escape.txt", "x")
        build_release(payload, self.dist, [self.key], product=PRODUCT, channel="stable",
                      version="1.0.0", sequence=1)
        with self.assertRaisesRegex(FotaError, "outside"):
            self.dev.apply(self.manifest, log=self.quiet)

    def test_single_file_install(self):
        apk = self.tmp / "Cookie.apk"
        apk.write_bytes(b"PK\x03\x04 not really an apk")
        build_release(apk, self.dist, [self.key], product=PRODUCT, channel="stable",
                      version="1.0.4", sequence=1, install="file")
        self.dev.apply(self.manifest, log=self.quiet)
        self.assertEqual((self.root / "current" / "Cookie.apk").read_bytes(), apk.read_bytes())

    def test_key_rotation(self):
        new_key = SigningKey.generate()
        new_trust = self.tmp / "trust-next.json"
        new_trust.write_text(json.dumps({"protocol": fota.PROTOCOL, "threshold": 1,
                                         "keys": [new_key.public_entry()]}))
        build_release(new_trust, self.dist, [self.key], product=PRODUCT, channel="stable",
                      version="keys-2", sequence=1, install="trust")
        self.dev.apply(self.manifest, log=self.quiet)
        # The old key no longer works; the new one does.
        self.release("2.0.0", 2)
        with self.assertRaises(FotaError):
            self.dev.check(self.manifest)
        payload = make_tar(self.tmp / "v2.tar.gz", {"VERSION": "2.0.0"})
        build_release(payload, self.dist, [new_key], product=PRODUCT, channel="stable",
                      version="2.0.0", sequence=2)
        self.dev.apply(self.manifest, log=self.quiet)
        self.assertEqual((self.root / "current" / "VERSION").read_text(), "2.0.0")


class HttpAndCliTests(Base):
    def test_over_http_with_cli(self):
        keys = self.tmp / "keys"
        self.assertEqual(fota.main(["keygen", "--out", str(keys)]), 0)
        (self.root / "trust.json").write_text((keys / "trust.json").read_text())
        payload = make_tar(self.tmp / "app.tar.gz", {"VERSION": "3.0.0"})
        self.assertEqual(fota.main(["release", str(payload), "--key", str(keys / "fota-signing.key"),
                                    "--product", PRODUCT, "--version", "3.0.0", "--out", str(self.dist)]), 0)
        class Quiet(SimpleHTTPRequestHandler):
            def log_message(self, *a):
                pass
        server = ThreadingHTTPServer(("127.0.0.1", 0), partial(Quiet, directory=str(self.dist)))
        threading.Thread(target=server.serve_forever, daemon=True).start()
        try:
            url = f"http://127.0.0.1:{server.server_address[1]}/manifest.json"
            self.assertEqual(fota.main(["apply", "--root", str(self.root), "--product", PRODUCT,
                                        "--manifest", url]), 0)
        finally:
            server.shutdown()
            server.server_close()
        self.assertEqual((self.root / "current" / "VERSION").read_text(), "3.0.0")
        # Sequence auto-increments on the next release.
        fota.main(["release", str(payload), "--key", str(keys / "fota-signing.key"),
                   "--product", PRODUCT, "--version", "3.0.1", "--out", str(self.dist)])
        self.assertEqual(json.loads((self.dist / "manifest.json").read_text())["signed"]["sequence"], 2)

    def test_refusal_exit_code(self):
        self.release("1.0.0", 1)
        self.dev.apply(self.manifest, log=self.quiet)
        self.assertEqual(fota.main(["check", "--root", str(self.root), "--product", PRODUCT,
                                    "--manifest", self.manifest]), 2)


if __name__ == "__main__":
    unittest.main()
