"""Token and public-bind checks for the governor.

Run from the repository root:  python3 -m unittest discover -s virgo-local/tests -v
"""
import os
import subprocess
import sys
import unittest

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
GOVERNOR = os.path.join(HERE, "virgo_governor.py")


def start(env_extra):
    env = dict(os.environ, VIRGO_DRY_RUN="1", VIRGO_PORT="0", VIRGO_CONFIG="/nonexistent.json")
    env.update(env_extra)
    return subprocess.run(
        [sys.executable, GOVERNOR], env=env, capture_output=True, text=True, timeout=10
    )


class PublicBindTests(unittest.TestCase):
    def test_public_bind_without_token_refused(self):
        r = start({"VIRGO_BIND": "0.0.0.0"})
        self.assertNotEqual(r.returncode, 0)
        self.assertIn("without a token", r.stderr)

    def test_public_bind_with_short_token_refused(self):
        r = start({"VIRGO_BIND": "0.0.0.0", "VIRGO_TOKEN": "short-token"})
        self.assertNotEqual(r.returncode, 0)
        self.assertIn("256 bits", r.stderr)


if __name__ == "__main__":
    unittest.main()
