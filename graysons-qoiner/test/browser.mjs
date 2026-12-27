// The whole page in Chromium, against the Worker and the real names service, both running here. Nothing leaves this machine.
// usage: node test/browser.mjs <FrostAIGPT checkout, with server/frostchain-names installed> [folder for screenshots] [a portrait photo, as PNG]
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { pathToFileURL } from 'node:url';
import worker from './worker.mjs';
import { readCard } from '../src/card.js';
import { ml_dsa87 } from '../vendor/frostaigpt/server/frostchain-names/noble.js';

// Cloudflare and Node 24 check ML-DSA-87 signatures themselves. Older versions of Node borrow the page's library.
const subtle = crypto.subtle, importKey = subtle.importKey.bind(subtle), verify = subtle.verify.bind(subtle);
if (Number(process.versions.node.split('.')[0]) < 24) {
  subtle.importKey = async (format, key, name, ...rest) => name === 'ML-DSA-87' ? key : importKey(format, key, name, ...rest);
  subtle.verify = async (name, key, signature, data) => name === 'ML-DSA-87' ? ml_dsa87.verify(signature, data, key) : verify(name, key, signature, data);
}
const { chromium } = createRequire(import.meta.url)('playwright');
const [names, shots, photo] = process.argv.slice(2), folder = resolve(names, 'server/frostchain-names');
const { site } = await import(pathToFileURL(join(folder, 'worker.js')));
const db = new DatabaseSync(':memory:');
db.exec(readFileSync(join(folder, 'schema.sql'), 'utf8'));
const statement = (sql, args = []) => ({ bind: (...a) => statement(sql, a), first: async () => db.prepare(sql).get(...args) ?? null, run: async () => db.prepare(sql).run(...args) });
const env = { DB: { prepare: statement }, PEPPER: 'p'.repeat(32), PUBLIC_ORIGIN: 'https://me.finux.tech', MAX_NAMES_PER_DAY: '500' };
const registry = site({ 'index.html': '' });

const ctx = { waitUntil() {} };
const server = createServer(async (req, res) => {
  const reply = await worker.fetch(new Request('https://gta.finux.tech' + req.url, { method: req.method }), {}, ctx);
  res.writeHead(reply.status, Object.fromEntries(reply.headers)); res.end(Buffer.from(await reply.arrayBuffer()));
}).listen(0);
await new Promise((r) => server.once('listening', r));
const home = `http://localhost:${server.address().port}/`;

const browser = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });
const context = await browser.newContext({ acceptDownloads: true, viewport: { width: 1280, height: 900 } });
const outside = [], problems = [];
await context.route(/^https?:\/\/(?!localhost)/, async (route) => {
  const r = route.request();
  outside.push(r.method() + ' ' + r.url());
  if (!r.url().startsWith('https://me.finux.tech/')) return route.abort();
  const reply = await registry.fetch(new Request(r.url(), { method: r.method(), headers: { ...r.headers(), 'cf-connecting-ip': '192.0.2.1' }, body: r.postData() ?? undefined }), env);
  return route.fulfill({ status: reply.status, headers: Object.fromEntries(reply.headers), body: await reply.text() });
});
const page = await context.newPage();
page.setDefaultTimeout(20_000);
page.on('console', (m) => { if (m.type() === 'error' && !/40[34]/.test(m.text())) problems.push(m.text()); });
page.on('pageerror', (e) => problems.push(e.message));
const shot = async (name) => { if (shots) await page.screenshot({ path: join(shots, name + '.png'), fullPage: true }); };
const says = (id, text) => page.waitForFunction(([i, t]) => new RegExp(t).test(document.getElementById(i).textContent), [id, text]);
const down = mkdtempSync(join(tmpdir(), 'qoiner-files-'));
async function saved(click) {
  const [d] = await Promise.all([page.waitForEvent('download'), click()]), path = join(down, d.suggestedFilename());
  await d.saveAs(path);
  return path;
}

try {
  await page.goto(home);
  await page.fill('#name', 'admin');
  await says('free', 'kept back');
  await page.fill('#name', 'mira');
  await says('free', 'mira.frostchain is free');
  await shot('1-start');
  const password = await page.inputValue('#password');
  assert.notEqual(password, await page.inputValue('#spend'));
  await page.click('#make');
  await says('walletStatus', 'ready');
  assert.ok(await page.isDisabled('#claim'));
  assert.equal(db.prepare('SELECT count(*) n FROM names').get().n, 0, 'nothing is published before the person takes the name');
  const walletFile = await saved(() => page.click('#saveWallet'));
  await page.click('#kept');
  await says('walletStatus', 'Save both');
  await saved(() => page.click('#saveVault'));
  await page.check('#kept');
  await page.click('#claim');
  await says('claimStatus', 'mira.frostchain is yours');
  const address = await page.textContent('#cardAddress');
  assert.equal(db.prepare('SELECT address FROM names WHERE name = ?').get('mira').address, address);

  // The avatar, first without a scan.
  assert.ok(await page.isDisabled('#scan') && await page.isDisabled('#photo'));
  const before = await page.getAttribute('#portrait', 'src');
  await page.check('input[name=skin][value=brown]', { force: true });
  assert.notEqual(await page.getAttribute('#portrait', 'src'), before);
  await page.click('#scanBox summary');
  await page.check('#consent');
  if (photo) {
    await page.setInputFiles('#photoFile', photo);
    await says('scanStatus', 'Done|No face|straight');
    assert.match(await page.textContent('#scanStatus'), /^Done/);
    console.log('photo steps:', await page.$$eval('#sliders input', (all) => all.map((i) => i.id + ' ' + i.value).join(', ')));
  }
  await page.click('#scan');               // Chromium's test pattern has no face in it
  await says('scanStatus', 'No face');
  await shot('2-scan');
  await page.uncheck('#consent');          // taking the consent back stops the camera
  await says('scanStatus', 'Stopped|^$');
  assert.ok(await page.evaluate(() => document.getElementById('video').srcObject === null));

  // The practice save.
  await page.click('#practice');
  await says('saveStatus', 'made-up');
  await page.click('#makeSave');
  const download = page.waitForEvent('download');
  await says('makeStatus', 'read back as \\$0');
  await (await download).saveAs(join(down, 'practice.jsav'));
  assert.equal(readFileSync(join(down, 'practice.jsav')).subarray(0, 4).toString(), 'JSAV');
  // A file that isn't a save, then one with looks.
  await page.setInputFiles('#saveFile', { name: 'photo.png', mimeType: 'image/png', buffer: Buffer.from('not a save') });
  await says('saveStatus', 'not a save');
  if (process.env.LOOKS_SAVE) {
    await page.setInputFiles('#saveFile', process.env.LOOKS_SAVE);
    await says('saveStatus', 'Your original');
    await page.fill('#lookFind', 'mandy');
    await page.selectOption('#look', 'mandy');
    await shot('3-save');
    const done = page.waitForEvent('download');
    await page.click('#makeSave');
    await says('makeStatus', 'read back as \\$0');
    await done;
  }

  const cardFile = await saved(() => page.click('#saveCard')), card = await readCard(readFileSync(cardFile, 'utf8'));
  assert.deepEqual([card.name, card.address, card.avatar.colours.skin, card.save.balance], ['mira.frostchain', address, 'brown', 0]);
  await page.locator('summary', { hasText: 'Check someone' }).click();
  await page.setInputFiles('#checkFile', cardFile);
  await says('checkStatus', 'Genuine');
  await shot('4-done');

  // Coming back with the wallet file.
  await page.reload();
  await page.locator('summary', { hasText: 'already have' }).click();
  await page.setInputFiles('#file', walletFile);
  await page.fill('#filePassword', 'wrong password entirely');
  await page.click('#open');
  await says('walletStatus', 'Wrong password');
  await page.fill('#filePassword', password);
  await page.click('#open');
  await says('walletStatus', 'Welcome back');
  assert.equal(await page.textContent('#cardAddress'), address);
  assert.equal(await page.textContent('#cardName'), 'mira.frostchain');

  await page.emulateMedia({ colorScheme: 'dark' });
  await page.setViewportSize({ width: 390, height: 844 });
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no sideways scrolling on a phone');
  await shot('5-phone-dark');

  assert.deepEqual([...new Set(outside.map((r) => r.replace(/(names\/)[^/]+$/, '$1…')))].sort(), ['GET https://me.finux.tech/api/names/…', 'POST https://me.finux.tech/api/names']);
  assert.deepEqual(problems, []);
  console.log('ok: the whole flow works; the only outside requests were name lookups and one claim');
} catch (e) {
  await shot('failed');
  console.error('console:', problems, '\nstatus:', await page.$$eval('[role=status]', (all) => all.map((s) => s.id + ': ' + s.textContent)));
  throw e;
} finally { await browser.close(); server.close(); }
