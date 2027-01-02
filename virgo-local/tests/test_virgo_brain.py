"""Tests for Virgo's grounding layer and the governor's use of it.

Run from the repository root:  python3 -m unittest discover -s virgo-local/tests -v
No model, no network: the explorer is exercised through a local stub server.
"""
import http.server
import json
import os
import sys
import threading
import unittest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

import virgo_brain as brain  # noqa: E402


class StubExplorer(http.server.BaseHTTPRequestHandler):
    """Serves the five read endpoints the explorer page itself uses."""

    calls = []

    def log_message(self, *args):
        pass

    def do_GET(self):
        StubExplorer.calls.append(self.path)
        if self.path.startswith("/api/explorer/status"):
            body = {
                "height": 922, "tip": "00ab", "tipTime": 1_000_000, "now": 1_000_300,
                "nextIn": 0, "difficulty": "6706902", "generated": "12,327.14",
                "accounts": 8, "mempool": 0, "peers": 0, "coin": "QNR",
            }
        elif self.path.startswith("/api/explorer/blocks"):
            body = [{"height": 922, "minerName": "lycansemedo.frostchain", "paid": "13.37",
                     "reso": {"band": "theta"}}]
        else:
            self.send_response(404)
            self.end_headers()
            return
        data = json.dumps(body).encode()
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)


class BrainTests(unittest.TestCase):
    def test_system_prompt_has_identity_and_rules(self):
        prompt = brain.build_system_prompt()
        self.assertIn("You are Virgo", prompt)
        self.assertIn("Never invent block heights", prompt)

    def test_every_section_renders(self):
        for name in brain.DEFAULT_SECTIONS:
            self.assertIn(name, brain.KNOWLEDGE)
            self.assertTrue(brain.build_system_prompt([name]).strip())

    def test_lite_tier_keeps_the_correcting_facts(self):
        prompt = brain.build_system_prompt(["chain", "limits"])
        self.assertIn("no premine", prompt)
        self.assertIn("cannot move", prompt)
        # The supply cap is unresolved, so the prompt must not assert one.
        self.assertNotIn("33,000,000", prompt)

    def test_chain_question_detection(self):
        self.assertTrue(brain.wants_chain("who mined the last block?"))
        self.assertTrue(brain.wants_chain("what is the tip hash"))
        self.assertFalse(brain.wants_chain("say hi in one sentence"))
        self.assertFalse(brain.wants_chain(""))

    def test_history_trimming(self):
        history = [{"role": "system", "content": "x"}] + [
            {"role": "user", "content": f"q{i}"} for i in range(10)
        ]
        turns = brain.recent_turns(history, 4)
        self.assertEqual(len(turns), 4)
        self.assertEqual(turns[-1]["content"], "q9")
        self.assertTrue(all(t["role"] != "system" for t in turns))


class ExplorerTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), StubExplorer)
        cls.port = cls.server.server_address[1]
        threading.Thread(target=cls.server.serve_forever, daemon=True).start()

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown()
        cls.server.server_close()

    def setUp(self):
        StubExplorer.calls.clear()
        self.feed = brain.ExplorerFeed(f"http://127.0.0.1:{self.port}")

    def test_snapshot_reports_real_numbers(self):
        text, note = self.feed.snapshot()
        self.assertEqual(note, "")
        self.assertIn("height 922", text)
        self.assertIn("difficulty 6706902", text)
        self.assertIn("lycansemedo.frostchain", text)
        self.assertIn("next block window is open", text)

    def test_cache_avoids_hammering_the_explorer(self):
        self.feed.snapshot()
        first = len(StubExplorer.calls)
        self.feed.snapshot()
        self.assertEqual(len(StubExplorer.calls), first)

    def test_only_read_paths_are_allowed(self):
        with self.assertRaises(ValueError):
            self.feed._get("/api/explorer/send")

    def test_disabled_feed_is_silent(self):
        text, note = brain.ExplorerFeed("").snapshot()
        self.assertEqual(text, "")
        self.assertIn("disabled", note)

    def test_unreachable_feed_degrades_instead_of_raising(self):
        feed = brain.ExplorerFeed("http://127.0.0.1:9", timeout=0.5)
        text, note = feed.snapshot()
        self.assertEqual(text, "")
        self.assertIn("unreachable", note)


if __name__ == "__main__":
    unittest.main()
