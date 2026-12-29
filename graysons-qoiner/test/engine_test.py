"""The save step, run with ordinary Python. usage: python3 engine_test.py <the unpacked save-engine.pyz>

With ordinary Python, delete the unpacked cryptography folder first, so the real package is used.
"""
import json
import pathlib
import sys
import unittest
from unittest.mock import patch

HERE = pathlib.Path(__file__).resolve().parent
sys.path[:0] = [str(HERE), sys.argv.pop(1)]
import fixture as F  # noqa: E402
import qoiner_bridge as Q  # noqa: E402
import story as s  # noqa: E402
from story import m, x  # noqa: E402

KEY = x.keys_json(F.KEYS).encode()


def money(js):
    return {k: r['value'] for k, r in s.fields(js).items() if r['kind'] != 'ammo'}


class Save(unittest.TestCase):
    def make(self, **o):
        name, data, report = Q.make(json.dumps(o))
        return name, data, json.loads(report)

    def test_zero(self):
        save = F.jsav()
        seen = json.loads(Q.open_slot(save, 'JSAV', None))
        self.assertTrue(any(r['value'] for r in seen['money']))
        _, out, report = self.make(who='lucia')
        self.assertEqual(set(money(out).values()), {0})
        self.assertEqual(sum(m.scan(out)['stats']), 0)
        self.assertEqual(report['zeroed'], 4)
        self.assertEqual({k: r['value'] for k, r in s.fields(out).items() if r['kind'] == 'ammo'},
                         {k: r['value'] for k, r in s.fields(save).items() if r['kind'] == 'ammo'})

    def test_looks(self):
        save = F.jsav()
        seen = json.loads(Q.open_slot(save, 'JSAV', None))['characters']
        for who in ('lucia', 'jason'):
            self.assertIsNone(seen[who]['problem'])
            good = [r for r in seen[who]['looks'] if r['state'] != 'untested']
            self.assertTrue(good and len(seen[who]['looks']) > 500)
            for row in good:
                Q.open_slot(save, 'JSAV', None)
                _, out, report = self.make(who=who, look=row['id'])
                self.assertEqual(set(money(out).values()), {0})
                now = Q.L.read(out)['characters']
                self.assertEqual(now[who]['now'], row['id'], row)
                other = 'jason' if who == 'lucia' else 'lucia'
                self.assertEqual(now[other]['now'], Q.L.read(save)['characters'][other]['now'])
        with self.assertRaises(s.Problem):
            self.make(who='jason', look='mandy')

    def test_encrypted_keeps_other_slots(self):
        with patch.object(x, 'KEYS_FINGERPRINT', x.keys_fingerprint(F.KEYS)):
            whole = F.profile()
            self.assertEqual([r[0] for r in json.loads(Q.slots(whole))], ['SARC0003', 'SARC0004'])
            with self.assertRaises(s.Problem):
                Q.open_slot(whole, 'SARC0003', None)
            self.assertEqual(json.loads(Q.open_slot(whole, 'SARC0003', KEY))['formats'][0], 'full')
            _, out, _ = self.make(who='lucia', look='mandy', format='full')
            old, new = s.slots(whole), s.slots(out)
            self.assertEqual(old['SARC0004'], new['SARC0004'])
            self.assertEqual(set(money(s.unpack(out, 'SARC0003', KEY)[0]).values()), {0})
            for mode in ('blobs', 'asav', 'profile'):
                _, out, _ = self.make(who='lucia', format=mode)
                self.assertEqual(set(money(s.unpack(out, 'SARC0003', KEY)[0]).values()), {0})

    def test_nothing_private(self):
        """The export has no room for identity data: the same save and choices always give the same bytes."""
        Q.open_slot(F.jsav(), 'JSAV', None)
        self.assertEqual(self.make(who='lucia', look='mandy')[1], self.make(who='lucia', look='mandy')[1])

    def test_practice(self):
        seen = json.loads(Q.open_slot(Q.practice(), 'JSAV', None))
        self.assertTrue(seen['characters']['lucia']['problem'])
        self.assertEqual(set(money(self.make(who='jason')[1]).values()), {0})


if __name__ == '__main__':
    unittest.main()
