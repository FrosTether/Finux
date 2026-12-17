import hashlib
import unittest
import porw

class TestPoRW(unittest.TestCase):
    def test_binding(self):
        h = b"WNA1\x00\x01" + bytes(186)
        n = h[:-1] + b"\x01"
        changed = h[:80] + b"\x01" + h[81:]
        self.assertEqual(len(porw.pcm(h)), 16000)
        self.assertEqual(porw.commitment(h), porw.commitment(n))
        self.assertNotEqual(porw.commitment(h), porw.commitment(changed))
        self.assertNotEqual(porw.work_input(h), porw.work_input(n))
        # Test adapter only, never a production PoW.
        fake = lambda x: hashlib.sha3_256(x).digest()
        target = 2**256-1
        self.assertTrue(porw.verify(h, porw.commitment(h), target, fake))
        self.assertFalse(porw.verify(h, bytes(64), target, fake))
        self.assertFalse(porw.verify(h, porw.commitment(h), 0, fake))
        self.assertFalse(porw.verify(h, porw.commitment(h), target, lambda x: b""))
        with self.assertRaises(ValueError):
            porw.pcm(h[:-1])

if __name__ == "__main__":
    unittest.main()
