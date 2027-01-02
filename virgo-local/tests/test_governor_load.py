"""Exercise Virgo's concurrency limits without starting llama.cpp or systemd."""
import http.client
import os
import socket
import subprocess
import sys
import threading
import unittest
from concurrent.futures import ThreadPoolExecutor
from unittest.mock import patch

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import virgo_governor as virgo


def governor(**settings):
    cfg = dict(virgo.DEFAULTS, dry_run=True, awake_ideal=2)
    cfg.update(settings)
    with patch.object(virgo.os, "cpu_count", return_value=4), \
            patch.object(virgo, "mem_info", return_value={"MemTotal": 4096, "MemAvailable": 2048}):
        return virgo.Governor(cfg)


class QuotaTests(unittest.TestCase):
    def test_admission_and_status_do_not_wait_for_systemd(self):
        gov = governor(dry_run=False)
        started = threading.Event()
        resume = threading.Event()
        targets = []

        def command(cmd, **kwargs):
            targets.append(cmd[-1])
            if len(targets) == 1:
                started.set()
                self.assertTrue(resume.wait(3))
            else:
                gov.cfg["dry_run"] = True  # end after the second command

        with patch.object(virgo.subprocess, "run", side_effect=command), ThreadPoolExecutor(2) as pool:
            worker = pool.submit(gov.run_quota_worker)
            try:
                self.assertTrue(started.wait(1))
                self.assertTrue(pool.submit(gov.acquire).result(timeout=1))
                self.assertIsNone(pool.submit(gov.status).result(timeout=1)["applied_quota"])
                with gov.lock:
                    gov.set_step(3, "busy")
                    gov.set_step(1, "host needs room")
                gov.release()
            finally:
                resume.set()
            worker.result(timeout=2)
        self.assertEqual(targets, ["CPUQuota=60%", "CPUQuota=120%"])
        self.assertEqual(gov.status()["applied_quota"], 120)

    def test_failed_quota_is_not_reported_as_applied(self):
        gov = governor(dry_run=False)

        def fail(cmd, **kwargs):
            with gov.lock:
                gov.set_step(1, "new target during failure")
            gov.cfg["dry_run"] = True
            raise subprocess.CalledProcessError(1, cmd)

        with patch.object(virgo.subprocess, "run", side_effect=fail):
            gov.run_quota_worker()
        self.assertIsNone(gov.status()["applied_quota"])

    def test_dry_run_never_changes_system_limits(self):
        with patch.object(virgo.subprocess, "run") as command:
            gov = governor()
            gov.acquire()
            gov.run_quota_worker()
            gov.release()
            command.assert_not_called()


class AdmissionTests(unittest.TestCase):
    def test_queue_limit(self):
        for value in (-1, 65, "8", True):
            with self.subTest(value=value), self.assertRaises(ValueError):
                governor(max_queued=value)
        gov = governor(max_queued=0)
        self.assertTrue(gov.acquire())
        self.assertFalse(gov.acquire(timeout=1))
        gov.release()
        self.assertEqual(gov.status()["refused"], 1)

    def test_timeout_frees_queue_entry(self):
        gov = governor(max_queued=1)
        self.assertTrue(gov.acquire())
        self.assertFalse(gov.acquire(timeout=0))
        self.assertEqual(gov.status()["queued"], 0)
        gov.release()

    def test_waiters_wake_on_release_slot_growth_or_memory_pressure(self):
        for reason in ("release", "growth", "memory"):
            with self.subTest(reason=reason), ThreadPoolExecutor(1) as pool:
                gov = governor(max_queued=1)
                self.assertTrue(gov.acquire())
                waiting = threading.Event()
                wait = gov.cond.wait

                def signal_wait(timeout):
                    waiting.set()
                    return wait(timeout)

                with patch.object(gov.cond, "wait", side_effect=signal_wait):
                    pending = pool.submit(gov.acquire, timeout=3)
                    self.assertTrue(waiting.wait(1))
                    self.assertEqual(gov.status()["queued"], 1)
                    self.assertFalse(gov.acquire(timeout=0.1))
                    if reason == "release":
                        gov.release()
                    elif reason == "growth":
                        with gov.lock:
                            gov.set_step(3, "busy")
                    else:
                        gov.free_mb = 0
                        with patch.object(gov, "sample"):
                            gov.tick()
                    self.assertEqual(pending.result(timeout=1), reason != "memory")
                self.assertEqual(gov.status()["queued"], 0)


class HTTPTests(unittest.TestCase):
    def test_connection_limit_and_recovery(self):
        entered = threading.Event()
        released = threading.Event()

        class Server(virgo.Server):
            def process_request_thread(self, request, address):
                entered.set()
                super().process_request_thread(request, address)
                released.set()

        with Server(("127.0.0.1", 0), virgo.Handler, max_workers=1) as server:
            threading.Thread(target=server.serve_forever, daemon=True).start()
            try:
                with socket.create_connection(server.server_address, timeout=2):
                    self.assertTrue(entered.wait(1))
                    with socket.create_connection(server.server_address, timeout=2) as excess:
                        self.assertIn(b"503 Service Unavailable", excess.makefile("rb").readline())
                self.assertTrue(released.wait(1))
                conn = http.client.HTTPConnection(*server.server_address, timeout=2)
                try:
                    conn.request("GET", "/")
                    with conn.getresponse() as response:
                        self.assertEqual(response.status, 200)
                        response.read()
                finally:
                    conn.close()
            finally:
                server.shutdown()
