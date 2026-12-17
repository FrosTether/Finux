"""Development-only fork choice for fully validated blocks. Not a network node."""
from dataclasses import dataclass

MAX_TARGET = (1 << 256) - 1

@dataclass(frozen=True)
class Header:
    block_id: bytes
    parent: bytes
    target: int

class ForkChoice:
    def __init__(self, genesis: bytes, validate):
        if type(genesis) is not bytes or len(genesis) != 32 or not callable(validate):
            raise ValueError('invalid genesis or validator')
        self.genesis = self.tip = genesis
        self._validate = validate
        self._nodes = {genesis: (None, 0, 0)}

    def add(self, h: Header):
        if (not isinstance(h, Header) or type(h.block_id) is not bytes or
                len(h.block_id) != 32 or type(h.parent) is not bytes or
                len(h.parent) != 32 or type(h.target) is not int or
                not 1 <= h.target <= MAX_TARGET):
            raise ValueError('invalid header')
        if h.block_id in self._nodes:
            raise ValueError('duplicate block')
        if h.parent not in self._nodes:
            raise ValueError('unknown parent')
        # The caller MUST independently validate canonical hash, expected target,
        # PoW, timestamps and all transactions against the candidate branch state.
        if self._validate(h, self.ancestry(h.parent)) is not True:
            raise ValueError('block validation failed')
        _, height, work = self._nodes[h.parent]
        self._nodes[h.block_id] = (h.parent, height + 1,
                                  work + (1 << 256) // (h.target + 1))
        old = self.tip
        if self._nodes[h.block_id][2] > self._nodes[old][2]:
            self.tip = h.block_id
        return self.reorg(old, self.tip)

    def ancestry(self, tip):
        result = []
        while tip is not None:
            result.append(tip)
            tip = self._nodes[tip][0]
        return tuple(reversed(result))

    def reorg(self, old, new):
        a, b = self.ancestry(old), self.ancestry(new)
        i = 0
        while i < min(len(a), len(b)) and a[i] == b[i]:
            i += 1
        return tuple(reversed(a[i:])), b[i:]

if __name__ == '__main__':
    import unittest
    def ident(n): return n.to_bytes(32, 'big')
    class Tests(unittest.TestCase):
        def setUp(self):
            self.c = ForkChoice(ident(0), lambda h, path: h.block_id != ident(9))
        def add(self, n, p, t=MAX_TARGET):
            return self.c.add(Header(ident(n), ident(p), t))
        def test_heavier_shorter_branch(self):
            self.add(1, 0); self.add(2, 1)
            self.assertEqual(self.add(3, 0, MAX_TARGET // 4),
                             ((ident(2), ident(1)), (ident(3),)))
            self.assertEqual(self.c.tip, ident(3))
        def test_equal_work_retains_tip(self):
            self.add(1, 0); self.assertEqual(self.add(2, 0), ((), ()))
            self.assertEqual(self.c.tip, ident(1))
        def test_invalid_does_not_mutate(self):
            for n,p,t in [(9,0,MAX_TARGET),(2,7,MAX_TARGET),(3,0,0),(4,0,True)]:
                with self.assertRaises(ValueError): self.add(n,p,t)
            self.assertEqual(self.c.tip, ident(0))
            self.add(1,0)
            with self.assertRaises(ValueError): self.add(1,0)
        def test_extension(self):
            self.assertEqual(self.add(1,0), ((), (ident(1),)))
            self.assertEqual(self.add(2,1), ((), (ident(2),)))
    unittest.main()
