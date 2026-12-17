import unittest
from datetime import date
from consensus import *
class ConsensusTests(unittest.TestCase):
    def test_amount_width(self): self.assertGreater(CAP,2**64-1); self.assertLess(CAP,2**128)
    def test_initial(self): self.assertEqual(reward(0,0),(13_370_133_700_000,12_033_120_330_000,1_337_013_370_000))
    def test_halving(self): self.assertEqual(reward(0,1)[0],INITIAL//2)
    def test_tail(self): self.assertEqual(reward(0,1000)[0],TAIL)
    def test_cap(self): self.assertEqual(reward(CAP,0),(0,0,0)); self.assertEqual(reward(CAP-7,0),(7,7,0))
    def test_conservation(self):
        for e in range(30):
            for remain in [0,1,9,10,TAIL,INITIAL,CAP]:
                s,m,n=reward(CAP-remain,e); self.assertEqual(s,m+n); self.assertLessEqual(s,remain)
    def test_invalid(self):
        for i,e in [(-1,0),(CAP+1,0),(0,-1),(True,0),(0,1.2)]:
            with self.assertRaises(ValueError): reward(i,e)
    def test_calendar(self): self.assertEqual(epoch_boundary(date(2024,6,30)),date(2030,3,1))
    def test_phases(self): self.assertEqual(sum(PHASE_SECONDS),BLOCK_SECONDS)
    def test_challenge(self):
        a=challenge(bytes(32),bytes(64),1,0); self.assertEqual(len(a),64); self.assertNotEqual(a,challenge(bytes(32),bytes(64),2,0)); self.assertEqual(a,challenge(bytes(32),bytes(64),1,0)); self.assertIn(mode(a),(174,285,396,417,528,639,741,852,963))
if __name__=='__main__': unittest.main()
