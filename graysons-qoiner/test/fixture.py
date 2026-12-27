"""A made-up story save with money, ammo and looks, for the tests. No player data and no game key.

The money and ammo come from story.practice(); the looks section comes from Save Garage's own synthetic test save, kept
in looks-section.json.
"""
import io
import pathlib
import struct
import zipfile

import story as s
from story import m, x

LOOKS = 0x9653b39d
KEYS = x.Keys(bytes(range(32)), bytes(range(16)), tuple(range(8)), tuple(range(8, 16)))


def jsav():
    base = s.practice()
    ents, secs, gaps, head, tail = m._load(base)
    looks = (pathlib.Path(__file__).parent / 'looks-section.json').read_bytes()
    at = 2                              # before the script blocks
    ents = ents[:at] + [[LOOKS, 1, 0, 0, 0]] + ents[at:]
    secs = secs[:at] + [looks] + secs[at:]
    gaps = gaps[:1] + [b','] + gaps[1:]
    start = 16 + 20 * len(ents)
    head = bytearray(b'JSAV' + struct.pack('<III', 3, 3, 1) + bytes(20 * len(ents)) + x.BODY_MAGIC)
    assert len(head) == start + len(x.BODY_MAGIC)
    return m._rebuild(bytes(head), ents, secs, gaps, tail, 0)


def asav(slot=3):
    h = bytearray(x.HDR)
    struct.pack_into('<4s7I', h, 0, b'ASAV', 2, 1, 3, x.STORY_FLAGS, x.HDR, 0, 0)
    h[0x128:0x130] = b'SARC%04d' % slot
    struct.pack_into('<I', h, 0x15c, slot)
    struct.pack_into('<I', h, 0x160, x.header_checksum(h))
    return x.encode(jsav(), h, KEYS)


def profile():
    """A Victory-style ZIP with two slots."""
    one, _ = s.p.victory_import(asav(3), 'SARC0003', jsav(), KEYS)
    both, _ = s.p.victory_import(asav(4), 'SARC0004', jsav(), KEYS, s.whole_profile(one))
    return both
