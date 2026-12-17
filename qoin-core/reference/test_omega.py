import tempfile
import unittest
import wave
from pathlib import Path
from unittest.mock import patch
import omega_policy as p
import omega_resonance as r

class Policy(unittest.TestCase):
    def test_cap(self):
        self.assertEqual(p.CAP,27_670_116_110_564_327_422)
        self.assertEqual(p.reward(0),p.INITIAL)
        self.assertEqual(p.reward(p.CAP),0)
        self.assertEqual(p.reward(p.CAP-1),1)
        self.assertEqual(p.reward(p.CAP-10**15),p.TAIL)
    def test_encoding(self):
        for n in (0,1,2**64,p.CAP):
            self.assertEqual(p.decode_amount(p.encode_amount(n)),n)
        for n in (-1,True,p.CAP+1):
            with self.assertRaises(ValueError): p.encode_amount(n)
        for raw in (b"",bytes(15),bytes(17),bytes([255])*16):
            with self.assertRaises(ValueError): p.decode_amount(raw)
    def test_monotonic(self):
        rewards=[p.reward(p.CAP*i//1000) for i in range(1001)]
        self.assertEqual(rewards,sorted(rewards,reverse=True))

class Audio(unittest.TestCase):
    def test_roundtrip(self):
        with tempfile.TemporaryDirectory() as d, patch.object(r,"SECONDS",1):
            path=Path(d)/"test.wav"
            chain,block=bytes(32),bytes(range(32))
            a=r.write(path,chain,block,7,"delta")
            self.assertEqual(a,r.write(path,chain,block,7,"delta"))
            self.assertTrue(r.verify(path,chain,block,7,"delta"))
            self.assertFalse(r.verify(path,chain,block,7,"alpha"))
            self.assertNotEqual(a,r.write(path,chain,block,8,"delta"))
            with wave.open(str(path),"rb") as f:
                params=f.getparams()
                data=bytearray(f.readframes(f.getnframes()))
            data[17]^=1
            with wave.open(str(path),"wb") as f:
                f.setparams(params)
                f.writeframes(data)
            self.assertFalse(r.verify(path,chain,block,8,"delta"))
    def test_tones(self):
        from itertools import islice
        tones=list(islice(r.tones(bytes(32),bytes(32),0),100))
        self.assertTrue(set(tones)<=set(r.TONES))
        self.assertGreater(len(set(tones)),1)
    def test_sine(self):
        self.assertEqual([r.sine(i<<30) for i in range(4)],[0,8192,0,-8192])

if __name__=="__main__": unittest.main()
