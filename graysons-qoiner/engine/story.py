"""NILeonida Story Desk. Unofficial Save Garage modification. GPLv3 + NOTICE."""
import json
import struct
import money as m
import platforms as p
import xboxsave as x

# Known full amounts in Save Garage v1.64 engine/savedit.py. Only existing rows.
CAPS = dict(pistol=100, shotgun=100, marksman=120, rifle=300, sniper=80,
            revolver=100, smg=300, mg=200, minigun=300, sporting=200,
            pistol_rubber=100, rifle_rubber=300, sniper_non_lethal=80)
AMMO = {m.joaat('ammo_'+k): k for k in CAPS}
NAMES = ['Lucia', 'Jason']


class Problem(ValueError):
    pass


def require(ok, reason):
    if not ok:
        raise Problem(reason)


def check(raw):
    h = x.parse_header(raw)
    x.check_story_header(h, len(raw))
    require(h.version == x.XBOX and h.end == len(raw), 'Choose an Xbox story save or a JSAV file.')
    require(h.slot == f'SARC{h.index:04d}' and 0 <= h.index <= 15, 'Inconsistent slot number.')
    return h


def slots(data):
    require(0 < len(data) <= p.MAX_UPLOAD, 'Choose a file up to 64 MiB.')
    if data.startswith(b'JSAV'):
        return {'JSAV': data}
    if data.startswith(b'ASAV'):
        return {check(data).slot: data}
    require(data.startswith(b'PK'), 'Open an exported ZIP, Save Game Data, ASAV or JSAV. A screenshot is not a save.')
    z, members = p.zip_members(data)
    with z:
        if any('saves' in [s.lower() for s in parts] for parts, _ in members):
            # Save to Anything backups also contain archived cloud metadata.
            # Read only the portable profile. Never mix in stale cloud blobs.
            rows = p.profile_saves(p.read_profile(z, members))
            require(all(s['asav'] for s in rows), 'Bad profile slot or header. Use a fresh export.')
            found = {s['slot']: s['asav'] for s in rows}
            require(len(found) == len(rows), 'Duplicate slot.')
        else:
            reader = p._Reader(z)
            files = {}
            for parts, info in members:
                if not info.is_dir() and parts[-1] in (x.BLOB_HEADER, x.BLOB_DATA):
                    pair = files.setdefault(tuple(parts[:-1]), {})
                    require(parts[-1] not in pair, 'Duplicate file in ZIP.')
                    pair[parts[-1]] = reader.read(info)
            found = {}
            for path, pair in files.items():
                require(len(pair) == 2, 'Incomplete slot. Select Save Game Data directly.')
                raw = pair[x.BLOB_DATA]
                h = check(raw)
                require(x.check_save_game_header(pair[x.BLOB_HEADER], raw), 'Mismatched Save Game Header.')
                require(not path or not path[-1].startswith('SARC') or path[-1] == h.slot, 'Folder and slot disagree.')
                require(h.slot not in found, 'Duplicate slot.')
                found[h.slot] = raw
    require(found, 'No Xbox story slots in this ZIP.')
    for name, raw in found.items():
        require(check(raw).slot == name, 'Slot mismatch.')
    return found


def describe(data):
    out = []
    for slot, raw in sorted(slots(data).items()):
        if slot == 'JSAV':
            out.append([slot, 'JSAV · local story file'])
        else:
            h = check(raw)
            out.append([slot, slot + ' · ' + h.title[:90] + (' · autosave (locked)' if h.index == 15 or h.autosave else '')])
    return out


def validated(js):
    require(16 <= len(js) <= x.MAX_JSAV, 'Invalid JSAV size.')
    n = sum(struct.unpack_from('<II', js, 8))
    require(1 <= n <= 4096, 'Invalid section count.')
    end = 16 + 20*n
    seen = set()
    for i in range(n):
        kind, _, _, pos, size = struct.unpack_from('<5I', js, 16 + 20*i)
        require(pos >= end and size > 0 and pos + size <= len(js), 'Overlapping or incomplete sections.')
        end = pos + size
        if kind in (m.SEC_INV, m.SEC_STAT, m.SEC_LEDGER):
            require(kind not in seen, 'Ambiguous inventory or stats.')
            seen.add(kind)
    x.check_jsav(js)
    require({m.SEC_INV, m.SEC_STAT} <= seen, 'No supported inventory and stats in this save.')


def fields(js):
    validated(js)
    info = m.scan(js)
    ents, secs, *_ = m._load(js)
    inv = secs[m._sec(ents, m.SEC_INV)]
    rows = {}
    for item in info['items']:
        n, k, kind = item['inv'], item['idx'], item['kind']
        if n not in (0, 1) or kind not in ('cash', 'bank'):
            continue
        if kind == 'bank':
            boxes = m._account(m._inventory(inv, n), kind)
            if (not boxes or item.get('stacks') or item.get('extraRows') or
                any(b['foreign'] or b['cap'] is None or b['money_row'] is None for b in boxes)):
                continue
        if not 0 <= item['value'] <= item['max']:
            continue
        rows[f'{n}-{kind}-{k}'] = dict(inv=n, idx=k, kind=kind, value=item['value'],
            label='Pocket cash' if kind == 'cash' else 'BuckMe checking', low=0, high=item['max'])
    people = json.loads(inv)['$0x7a47cb05']['$0xd3f59a5e']['$0x789bdd41']
    for n in range(min(2, len(people))):
        v = m._inventory(inv, n)
        for k, item in enumerate(v['item']):
            name = AMMO.get(item & 0xffffffff)
            if name and v['slot'][k] & 0xffffffff == m.joaat('slotid_ammo') and 0 <= v['qty'][k] <= CAPS[name]:
                rows[f'{n}-ammo-{k}'] = dict(inv=n, idx=k, kind='ammo', value=v['qty'][k],
                    label=name.replace('_',' ').capitalize()+' ammo', low=1, high=CAPS[name])
    require(rows, 'No supported cash, checking or ammo rows found.')
    return rows


def change(js, edits):
    rows = fields(js)
    require(type(edits) is dict and edits and edits.keys() <= rows.keys(), 'Select a supported edit.')
    ents, secs, gaps, head, tail = m._load(js)
    idx = m._sec(ents, m.SEC_INV)
    cash = []
    for key, value in edits.items():
        r = rows[key]
        require(type(value) is int and r['low'] <= value <= r['high'] and value != r['value'], 'Invalid or unchanged value.')
        if r['kind'] == 'ammo':
            secs[idx] = m._set(secs[idx], m._qty_span(secs[idx], r['inv']), r['idx'], r['value'], value)
        else:
            cash.append(dict(r, newValue=value))
    result = m._rebuild(head, ents, secs, gaps, tail, len(js))
    if cash:
        result, _ = m.patch(result, cash)
    result = m.repad(result)
    after = fields(result)
    require(after.keys() == rows.keys() and all(after[k]['value'] == edits.get(k, r['value'])
        for k, r in rows.items()), 'Read-back failed. Nothing exported.')
    return result


def unpack(data, slot, key):
    files = slots(data)
    require(slot in files, 'Select a slot first.')
    raw = files[slot]
    if slot == 'JSAV':
        return raw, None, None
    h = check(raw)
    require(h.index < 15 and not h.autosave, 'Choose a manual save. Autosaves are locked.')
    require(key, 'Choose your Save Garage game-format key file. Never use an Xbox password or sign-in token.')
    keys = x.parse_keys(key)
    js, _ = x.decode(raw, keys)
    return js, raw, keys


def whole_profile(data):
    """The parsed profile of a Victory-style ZIP, or None for any other input."""
    if not data.startswith(b'PK'):
        return None
    z, members = p.zip_members(data)
    with z:
        if not any('saves' in [part.lower() for part in parts] for parts, _ in members):
            return None
        return p.read_profile(z, members)


def export_profile(data, new, slot, js, keys):
    """The player's whole profile with one slot changed. Every other slot must come back byte for byte."""
    profile = whole_profile(data)
    require(profile, 'A whole-profile copy needs the original Victory ZIP.')
    archive, _ = p.victory_import(new, slot, js, keys, profile)
    require(slots(archive) == dict(slots(data), **{slot: new}), 'Another slot changed. Nothing exported.')
    return archive


def export(js, raw, keys, edits, mode, source=None):
    result = change(js, edits)
    if raw is None:
        return 'story-edited.jsav', result
    h = check(raw)
    new = x.encode(result, raw, keys)
    require(x.decode(new, keys)[0] == result and check(new).slot == h.slot, 'Container verification failed.')
    if mode == 'asav':
        return h.slot+'-edited.asav', new
    if mode == 'full':
        require(source, 'A whole-profile copy needs the original Victory ZIP.')
        return h.slot+'-full-profile-edited.zip', export_profile(source, new, h.slot, result, keys)
    require(mode in ('profile','blobs'), 'Unknown format.')
    pack = p.victory_import if mode == 'profile' else p.xbox_zip
    archive, _ = pack(new, h.slot, result, keys)
    require(slots(archive) == {h.slot:new}, 'Archive verification failed.')
    return h.slot+'-'+mode+'-edited.zip', archive


def practice():
    """Fictional JSAV for UI tests. No player data or game assets."""
    def arr(a):
        return {'$data': a}
    box, slot, _ = m.CHECKING_BOXES[0]
    def person(cash, ammo, bank):
        vals = {m.K_GUID:[1,2,3,4,5],m.K_PARENT:[99,99,99,0,1],
                m.K_ITEM:[m.MONEY_CAT,m.joaat('ammo_pistol'),m.ACCOUNTS['bank'][0],box,m.MONEY_CAT],
                m.K_SLOT:[m.CASH_SLOT,m.joaat('slotid_ammo'),0,m.BOX_SLOT,slot],
                m.K_QTY:[cash,ammo,1,1,bank]}
        return {m.K_MAIN:{k:arr(v) for k,v in vals.items()},m.K_PARENTS:arr([3,4])}
    inv = {'$0x789bdd41':[person(120,32,3000),person(75,21,2200)]}
    stats = {'$0x97232209':{'$0x450ce2f0':arr([120,3000,3120,75,2200,2275]),
             '$0x92f37a48':arr([265,262,274]*2),'$0x46be9d78':arr([1]*3+[2]*3)}}
    out = bytearray(b'JSAV'+struct.pack('<III',3,2,1)+bytes(68)+x.BODY_MAGIC)
    for i,(key,obj) in enumerate([(m.SEC_INV,inv),(m.SEC_STAT,stats)]):
        if i:
            out += b','
        b = json.dumps({'$0x7a47cb05':{'$0x%08x'%key:obj}}, separators=(',',':')).encode()
        struct.pack_into('<5I',out,16+20*i,key,1,0,len(out),len(b))
        out += b
    out += b'],"ScriptSaveBlocks":['
    script = b'{"$0x24d043f2":{"$0x12345678":{"demo":true}}}'
    struct.pack_into('<5I',out,56,0x12345678,1,0,len(out),len(script))
    out += script + b']\r\n}'
    return bytes(out)+m.jsav_padding(len(out))
