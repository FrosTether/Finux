"""What Grayson's Qoiner does to a GTA VI story save, on top of Save Garage's engine and FrostGTA's story.py.

It sets the cash and checking rows that story.py supports to $0, can put one of the game's own looks on Lucia or Jason,
and checks its own work. A save can't hold a scanned face, a wallet key or a QOIN balance, so nothing of the sort is
written. The original bytes are never changed: make() returns a new file.
"""
import hashlib
import json

import charlooks as L
import money as m
import story as S

NAMES = {'lucia': 'Lucia', 'jason': 'Jason'}
PARTS = ('face', 'hair', 'body')
MONEY = ('cash', 'bank')
_open = {}


def slots(data):
    return json.dumps(S.describe(bytes(data)))


def _state(entry):
    if entry.get('tested'):
        return 'worked'
    return 'players' if entry.get('playerConfirmed') else 'untested'


def _looks(js):
    found = L.read(js)
    out = {}
    for who in NAMES:
        c = found['characters'][who]
        rows = [] if c['problem'] else [
            {'id': p['id'], 'name': p['name'], 'state': _state(p)}
            for p in found['presets'][who] if p['id'] != 'own' and any(x in PARTS for x in p.get('parts', PARTS))]
        rows.sort(key=lambda r: (('worked', 'players', 'untested').index(r['state']), r['name'].lower()))
        out[who] = {'problem': c['problem'], 'looks': rows}
    return out


def _sections(js):
    ents, secs, *_ = m._load(js)
    return [(e[0], s) for e, s in zip(ents, secs)]


def open_slot(data, slot, key):
    data = bytes(data)
    js, raw, keys = S.unpack(data, slot, bytes(key) if key else b'')
    rows = S.fields(js)
    _open.clear()
    _open.update(js=js, raw=raw, keys=keys, slot=slot, source=data)
    if raw is None:
        formats = ['jsav']
    else:
        formats = ['full', 'blobs', 'asav'] if S.whole_profile(data) else ['asav', 'blobs', 'profile']
    money = [{'who': ('lucia', 'jason')[r['inv']], 'label': r['label'], 'value': r['value']}
             for r in rows.values() if r['kind'] in MONEY]
    return json.dumps({'money': money, 'characters': _looks(js), 'formats': formats})


def practice():
    return S.practice()


def make(options):
    """-> (filename, bytes, report json). options: {'who', 'look': id or None, 'format': one of
    open_slot's formats}."""
    o = json.loads(options)
    S.require(_open, 'Open a save first.')
    who, look = o.get('who'), o.get('look')
    S.require(who in NAMES, 'Choose Lucia or Jason.')
    js, raw, keys, slot = (_open[k] for k in ('js', 'raw', 'keys', 'slot'))
    before = S.fields(js)
    zero = {k: 0 for k, r in before.items() if r['kind'] in MONEY and r['value'] != 0}
    S.require(all(before[k]['low'] == 0 for k in zero), 'This save has money that can’t be set to $0.')
    out = S.change(js, zero) if zero else js
    allowed = {m.SEC_INV, m.SEC_STAT, m.SEC_LEDGER} if zero else set()
    if look:
        entry = next((p for p in L.read(js)['presets'][who] if p['id'] == look), None)
        S.require(entry, 'That look isn’t made for this character.')
        parts = [x for x in PARTS if x in entry.get('parts', PARTS)]
        out, log = L.apply(out, {'experimental': True, who: {'preset': look, 'parts': parts}})
        S.require(log, 'This character already has that look.')
        out = m.repad(out)
        allowed |= {L.LOOKS, m.SEC_INV, L.DIRECTOR}
    S.require(out != js, 'Nothing to change: the balance is already $0 and no look was chosen.')
    after = S.fields(out)
    S.require(all(r['value'] == 0 for r in after.values() if r['kind'] in MONEY), 'The balance didn’t read back as $0.')
    S.require(all(after.get(k, {}).get('value') == r['value'] for k, r in before.items() if r['kind'] == 'ammo'),
              'Something else in the save changed.')
    old, new = _sections(js), _sections(out)
    S.require([h for h, _ in old] == [h for h, _ in new] and
              all(a == b or h in allowed for (h, a), (_, b) in zip(old, new)), 'Something else in the save changed.')
    name, packed = _pack(out, raw, keys, o.get('format'), _open['source'])
    report = {'slot': slot, 'sha256': hashlib.sha256(packed).hexdigest(), 'zeroed': len(zero), 'look': look,
              'original': hashlib.sha256(raw if raw is not None else js).hexdigest()}
    return name, packed, json.dumps(report)


def _pack(js, raw, keys, mode, source):
    """story.export's packing, for a save that is already changed."""
    x, p = S.x, S.p
    if raw is None:
        return 'qoiner-story.jsav', js
    h = S.check(raw)
    new = x.encode(js, raw, keys)
    S.require(x.decode(new, keys)[0] == js and S.check(new).slot == h.slot, 'Container verification failed.')
    if mode == 'asav':
        return h.slot + '-qoiner.asav', new
    if mode == 'full':              # a Victory import replaces every save, so this one carries the others along unchanged
        return h.slot + '-full-profile-qoiner.zip', S.export_profile(source, new, h.slot, js, keys)
    S.require(mode in ('profile', 'blobs'), 'Unknown format.')
    archive, _ = (p.victory_import if mode == 'profile' else p.xbox_zip)(new, h.slot, js, keys)
    S.require(S.slots(archive) == {h.slot: new}, 'Archive verification failed.')
    return h.slot + '-' + mode + '-qoiner.zip', archive


def message(error):
    """What to tell the person about a failed step."""
    known = {'verify_failed': 'The change didn’t read back correctly, so nothing was exported.',
             'looks_layout': 'This save stores its looks in a way Qoiner doesn’t know. Export without a look.',
             'xbox_keys_missing': 'This save is encrypted. Choose your game-format key file.'}
    code = str(error).split(':')[0]
    return known.get(code, str(error))
