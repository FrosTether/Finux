import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { decodeAddress, encodeAddress, fotrId, hex, unhex } from '../vendor/frostaigpt/server/frostchain-names/address.js';
import { makePair, openFrost, openSpend, suggestPassword } from '../vendor/frostaigpt/server/frostchain-names/soundkey.js';
import { wavSamples } from '../vendor/frostaigpt/assets/frosted/demodulate.js';
import { COLOURS, FEATURES, START, plain, portrait } from '../src/avatar.js';
import { makeCard, readCard } from '../src/card.js';
import { measure, steps } from '../src/face.js';

const vectors = JSON.parse(readFileSync(new URL('../vendor/frostaigpt/server/frostchain-names/address-vectors.json', import.meta.url)));
const avatar = { who: 'lucia', face: { ...plain(), jaw: 1 }, colours: { ...START.lucia } };

test('receive addresses follow the FrostQoin format', async () => {
  for (const v of vectors.addresses) {
    assert.equal(await encodeAddress(unhex(v.lock), unhex(v.identityHash)), v.address);
    assert.equal(fotrId((await decodeAddress(v.address)).identityHash), v.fotrId);
    assert.match(v.address, /^fr[1-9A-HJ-NP-Za-km-z]{95}$/);
  }
});

test('the card proves itself and holds no secret', async () => {
  const [password, spendPassword] = [suggestPassword(), suggestPassword()];
  const pair = await makePair({ name: 'tester', password, spendPassword }), me = await openFrost(wavSamples(pair.frostWav), password);
  assert.ok((await openSpend(wavSamples(pair.spendWav), spendPassword, me)).belongs);
  const save = { sha256: '0'.repeat(64), slot: 'SARC0003', look: null };
  const text = await makeCard({ me, name: 'tester', avatar, svg: portrait(avatar), save }), card = await readCard(text);
  assert.equal(card.name, 'tester.frostchain');
  assert.equal(card.address, me.address);
  assert.equal(card.save.balance, 0);
  const { sms, wallet } = me.data;
  for (const secret of [sms.mldsa87, sms.identity, wallet.viewKey, password, spendPassword, me.wownero]) {
    assert.ok(secret.length > 10 && !text.includes(secret));
    if (/^[A-Za-z0-9+/]+=*$/.test(secret)) assert.ok(!text.includes(Buffer.from(secret, 'base64').toString('hex')));
  }
  assert.deepEqual(Object.keys(JSON.parse(text).proof).sort(), ['curveKey', 'signature', 'signingKey', 'suite']);
  // Any change breaks it, and so does another identity's address.
  const other = await makePair({ name: 'other', password, spendPassword });
  for (const change of [(c) => { c.name = 'someone.frostchain'; }, (c) => { c.address = other.person.address; }, (c) => { c.save.balance = 5; }, (c) => { c.avatar.who = 'jason'; }]) {
    const doc = JSON.parse(text); change(doc.card);
    await assert.rejects(readCard(JSON.stringify(doc)));
  }
});

test('every avatar choice draws, and nothing else does', () => {
  for (const who of Object.keys(START)) {
    for (const v of [-2, 0, 2]) {
      for (const skin of Object.keys(COLOURS.skin)) {
        const svg = portrait({ who, face: Object.fromEntries(Object.keys(FEATURES).map((k) => [k, v])), colours: { ...START[who], skin } });
        assert.ok(!/NaN|undefined/.test(svg));
      }
    }
  }
  for (const bad of [{ ...avatar, who: '"><script>' }, { ...avatar, face: { ...avatar.face, jaw: 9 } }, { ...avatar, face: { ...avatar.face, jaw: 0.31 } }, { ...avatar, colours: { skin: 'red' } }]) {
    assert.throws(() => portrait(bad));
  }
});

test('a scan gives only small whole steps', () => {
  const one = { jaw: 0.9, length: 0.2, gap: 0.275, eyes: 0.085, nose: 0.185, mouth: 0.365, brow: 0.15 };
  assert.deepEqual(steps([one, one, one]), { jaw: 2, length: -2, gap: 0, eyes: 1, nose: 0, mouth: 0, brow: 0 });
  assert.equal(measure(Array.from({ length: 68 }, () => ({ x: 1, y: 1 }))), null);
});

test('the Worker serves checked files and keeps every FrostGTA page', async (t) => {
  const { default: worker, ORIGIN_FILES } = await import('./worker.mjs');
  const ctx = { waitUntil: (p) => p }, get = (path, init) => worker.fetch(new Request('https://gta.finux.tech' + path, init), {}, ctx);
  const manifest = JSON.parse(readFileSync(new URL('../worker/manifest.json', import.meta.url)));
  for (const [path, file] of Object.entries(manifest)) {
    const reply = await get(path), body = Buffer.from(await reply.arrayBuffer());
    assert.equal(reply.status, 200, path);
    assert.equal(createHash('sha256').update(body).digest('hex'), file.sha256);
    assert.match(reply.headers.get('content-security-policy'), /default-src 'none'/);
    assert.equal((await get(path, { headers: { 'if-none-match': reply.headers.get('etag') } })).status, 304);
  }
  assert.match(await (await get('/')).text(), /Based on Save Garage by NotHGM \(<a href="https:\/\/github.com\/NotHGM\/save-garage">/);
  for (const path of ['/frostgta', '/frostgta/', '/research', '/guide', '/SHA256SUMS', '/audit_npc.py', ...ORIGIN_FILES]) assert.equal((await get(path)).status, 200, path);
  const old = await (await get('/frostgta')).text();
  assert.ok(old.includes('Frost<b>GTA</b>') && old.includes('href="/frostgta#install"') && !old.includes('href="/"'));
  assert.equal((await get('/nothing')).status, 404);
  assert.equal((await get('/_/source')).headers.get('location'), 'https://github.com/FrosTether/Finux/tree/test/graysons-qoiner');
  assert.equal((await get('/', { method: 'POST' })).status, 405);
  assert.equal(await (await get('/', { method: 'HEAD' })).text(), '');
});

test('a file that was changed at its source is not served', async () => {
  const { withFetch, default: worker } = await import('./worker.mjs');
  const reply = await withFetch(async () => new Response('something else'), () => worker.fetch(new Request('https://gta.finux.tech/_/style.css'), {}, { waitUntil() {} }));
  assert.equal(reply.status, 502);
});
