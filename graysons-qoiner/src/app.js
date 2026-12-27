import { validName } from '../vendor/frostaigpt/server/frostchain-names/address.js';
import { longEnough, makePair, openFrost, openSpend, suggestPassword } from '../vendor/frostaigpt/server/frostchain-names/soundkey.js';
import { wavSamples } from '../vendor/frostaigpt/assets/frosted/demodulate.js';
import { toOpus } from '../vendor/frostaigpt/assets/frosted/opus.js';
import { COLOURS, FEATURES, START, plain, portrait } from './avatar.js';
import { makeCard, readCard, sha256 } from './card.js';
import { look as findFace, steps } from './face.js';

const NAMES = 'https://me.finux.tech';
const $ = (id) => document.getElementById(id);
const say = (id, text, bad = false) => { $(id).textContent = text; $(id).classList.toggle('bad', bad); };
const make = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };

let me = null, files = null, saved = new Set(), claimed = false, madeSave = null;
const avatar = { who: 'lucia', face: plain(), colours: { ...START.lucia } };

const busy = new Set(), GROUP = { claimStatus: 'walletStatus', makeStatus: 'saveStatus' };
/** One slow thing at a time in each step, with its message beside the button that started it. */
async function run(where, message, work) {
  const step = GROUP[where] || where;
  if (busy.has(step)) return;
  busy.add(step); say(where, message);
  await new Promise((r) => setTimeout(r, 30)); // let the message show before the heavy work starts
  try { say(where, (await work()) || ''); } catch (e) { say(where, e.message, true); } finally { busy.delete(step); }
}
function download(bytes, name, type) {
  const url = URL.createObjectURL(new Blob([bytes], { type }));
  make('a', { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
addEventListener('beforeunload', (event) => { if (files && !$('kept').checked) event.preventDefault(); });

// ---- 1. the name
const REASONS = {
  taken: 'Someone already has that name. Choose another.', reserved: 'That name is kept back. Choose another.', released: 'That name is taken.',
  bad_name: 'Use lowercase letters, numbers and hyphens inside the name.', wrong_clock: 'This device’s clock is wrong. Set it to automatic and try again.',
  too_many: 'Too many tries from here today. Try again tomorrow.', stale: 'That was already sent. Reload the page and try again.',
};
const typedName = () => $('name').value.trim().toLowerCase().replace(/\.frostchain$/, '');

async function ask(path, options) {
  let reply;
  try { reply = await fetch(NAMES + path, options); } catch { throw new Error('Can’t reach me.finux.tech, which keeps the names. Check your connection.'); }
  return { ...await reply.json().catch(() => ({})), ok: reply.ok, status: reply.status };
}
/** '' when the name is free or already this wallet's, otherwise why not. */
async function whyNot(name) {
  if (!validName(name)) return REASONS.bad_name;
  const { ok, status, error, fotrId } = await ask('/api/names/' + name);
  if (ok && me && fotrId === me.fotrId) { claimed = true; return ''; }
  return status === 404 ? '' : ok ? REASONS.taken : REASONS[error] || 'Couldn’t check that name. Try again.';
}
let timer, asked = 0;
$('name').addEventListener('input', () => {
  clearTimeout(timer);
  const name = typedName(), mine = ++asked;
  show();
  if (!name) return say('free', 'Lowercase letters, numbers and hyphens. You get one name, and it can’t be changed later.');
  timer = setTimeout(async () => {
    const why = await whyNot(name).catch((e) => e.message);
    if (mine === asked) say('free', why || `${name}.frostchain is free. You get one name, and it can’t be changed later.`, !!why);
  }, 350);
});

// ---- 2. the wallet
const suggest = () => { $('password').value = suggestPassword(); $('spend').value = suggestPassword(); };
$('suggest').onclick = suggest;
suggest();

/** Any sound file the browser can play, as one channel at 48 kHz. */
async function samplesOf(file) {
  if (!file) throw new Error('Choose the file first.');
  if (file.size > 80e6) throw new Error('That file is too big to be a wallet file.');
  let sound;
  try { sound = await new OfflineAudioContext(1, 1, 48000).decodeAudioData(await file.arrayBuffer()); }
  catch { throw new Error('This browser can’t read that sound file.'); }
  const mix = new Float32Array(sound.length);
  for (let c = 0; c < sound.numberOfChannels; c++) sound.getChannelData(c).forEach((v, i) => { mix[i] += v; });
  return mix;
}
/** A real .opus where the browser can write one, but only after `check` has read the key back out of it. */
async function asOpus(wav, check) {
  try {
    const opus = await toOpus(wavSamples(wav));
    if (opus && await check(await samplesOf(new Blob([opus])))) return { bytes: opus, ext: 'opus', type: 'audio/ogg' };
  } catch { /* the WAV holds the same key */ }
  return { bytes: wav, ext: 'wav', type: 'audio/wav' };
}

$('make').onclick = () => run('walletStatus', 'Checking the name…', async () => {
  const name = typedName(), password = $('password').value, spendPassword = $('spend').value;
  if (!name) { $('name').focus(); throw new Error('Choose a name first.'); }
  const why = await whyNot(name);
  if (why) { $('name').focus(); throw new Error(why); }
  if (!longEnough(password) || !longEnough(spendPassword)) throw new Error('Use at least 15 characters for each password.');
  say('walletStatus', 'Making your wallet. This takes a few seconds…');
  await new Promise((r) => setTimeout(r, 30));
  const pair = await makePair({ name, password, spendPassword });
  const wallet = await asOpus(pair.frostWav, async (s) => (await openFrost(s, password)).address === pair.person.address);
  const vault = await asOpus(pair.spendWav, async (s) => (await openSpend(s, spendPassword, pair.person)).belongs);
  me = pair.person; files = { name, wallet, vault }; saved = new Set(); claimed = false;
  $('name').disabled = $('password').disabled = $('spend').disabled = $('make').disabled = $('suggest').disabled = true;
  $('files').hidden = $('claimBox').hidden = false;
  show();
  return 'Your wallet is ready. Save both files before you go on.';
});
const saveFile = (which, label) => () => {
  const { bytes, ext, type } = files[which];
  download(bytes, `${files.name}.${label}.${ext}`, type);
  saved.add(which); show();
};
$('saveWallet').onclick = saveFile('wallet', 'wallet');
$('saveVault').onclick = saveFile('vault', 'spend');
$('kept').onchange = () => {
  if ($('kept').checked && saved.size < 2) { $('kept').checked = false; say('walletStatus', 'Save both files first.', true); }
  else if ($('kept').checked) say('walletStatus', '');
  show();
};

$('open').onclick = () => run('walletStatus', 'Opening your file…', async () => {
  const opened = await openFrost(await samplesOf($('file').files[0]), $('filePassword').value);
  if (!opened.address) throw new Error('This file is from before receive addresses. Add one at me.finux.tech first.');
  $('filePassword').value = '';
  me = opened; files = null; claimed = false;
  $('name').value = me.name || typedName();
  $('makeBox').hidden = true; $('claimBox').hidden = false;
  show();
  const why = me.name ? await whyNot(me.name) : '';
  $('name').disabled = claimed;
  say('free', claimed ? `${me.name}.frostchain is yours.` : why, !!why);
  show();
  return claimed ? 'Welcome back.' : 'Your wallet is open. Its name hasn’t been taken yet.';
});

$('claim').onclick = () => run('claimStatus', 'Taking the name…', async () => {
  const name = typedName(), why = await whyNot(name);
  if (why) throw new Error(why);
  if (!claimed) {
    // text/plain keeps this a request the names site answers without a preflight
    const reply = await ask('/api/names', { method: 'POST', headers: { 'content-type': 'text/plain' }, body: JSON.stringify(me.request('claim', name)) });
    if (!reply.ok) throw new Error(reply.error === 'already_named' ? `This wallet already has the name ${reply.name}.frostchain.` : REASONS[reply.error] || 'The name wasn’t taken. Try again.');
    claimed = true;
  }
  $('name').disabled = true;
  say('free', `${name}.frostchain is yours.`);
  show();
  return `${name}.frostchain is yours.`;
});
$('copy').onclick = async () => {
  try { await navigator.clipboard.writeText(me.address); $('copy').textContent = 'Copied'; } catch { $('copy').textContent = 'Select the address to copy it'; }
  setTimeout(() => { $('copy').textContent = 'Copy address'; }, 2000);
};

// ---- 3. the avatar
const NICE = { skin: 'Skin', hair: 'Hair', iris: 'Eyes' };
const NS = 'http://www.w3.org/2000/svg';
for (const [part, list] of Object.entries(COLOURS)) {
  $('colours').append(make('fieldset', {}, make('legend', { textContent: NICE[part] }), make('div', { className: 'swatches' }, ...Object.entries(list).map(([id, colour]) => {
    const input = make('input', { type: 'radio', name: part, value: id, ariaLabel: id, onchange: () => { avatar.colours[part] = id; draw(); } });
    const svg = document.createElementNS(NS, 'svg'), dot = document.createElementNS(NS, 'circle');
    svg.setAttribute('viewBox', '0 0 44 44'); svg.setAttribute('aria-hidden', 'true');
    for (const [k, v] of Object.entries({ cx: 22, cy: 22, r: 15, fill: colour, stroke: '#8098a4' })) dot.setAttribute(k, v);
    svg.append(dot);
    return make('label', { title: id }, input, svg);
  }))));
}
for (const [part, label] of Object.entries(FEATURES)) {
  const id = 'f-' + part;
  $('sliders').append(make('div', { className: 'slider' }, make('label', { htmlFor: id, textContent: label }),
    make('input', { type: 'range', id, min: -2, max: 2, step: 1, oninput: (e) => { avatar.face[part] = Number(e.target.value); draw(); } })));
}
for (const radio of document.querySelectorAll('input[name=who]')) radio.onchange = () => {
  avatar.who = radio.value; avatar.colours = { ...START[radio.value] };
  draw(); showLooks();
};
$('resetFace').onclick = () => { avatar.face = plain(); draw(); };
function draw() {
  for (const part of Object.keys(COLOURS)) document.querySelector(`input[name=${part}][value=${avatar.colours[part]}]`).checked = true;
  for (const part of Object.keys(FEATURES)) $('f-' + part).value = avatar.face[part];
  const src = 'data:image/svg+xml,' + encodeURIComponent(portrait(avatar)), alt = `Portrait based on ${avatar.who === 'lucia' ? 'Lucia' : 'Jason'}`;
  Object.assign($('portrait'), { src, alt }); $('cardFace').src = src;
}

let stream = null, scanning = 0;
function stopCamera() {
  scanning++;
  stream?.getTracks().forEach((t) => t.stop());
  stream = null; $('video').srcObject = null; $('cameraBox').hidden = true;
}
$('consent').onchange = () => {
  $('scan').disabled = $('photo').disabled = !$('consent').checked;
  if (!$('consent').checked) { stopCamera(); say('scanStatus', ''); }
};
$('stop').onclick = () => { stopCamera(); say('scanStatus', 'Stopped. Nothing was kept.'); };
addEventListener('pagehide', stopCamera);
const useFace = (list) => { avatar.face = steps(list); draw(); return 'Done. Your portrait has the new proportions, and the pictures are gone.'; };

$('scan').onclick = () => run('scanStatus', 'Waiting for the camera…', async () => {
  if (!$('consent').checked) return '';
  stopCamera();
  const mine = scanning;
  try {
    let camera;
    try { camera = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: 640, height: 480 } }); }
    catch { throw new Error('The camera didn’t open. Allow it in your browser, or use a photo.'); }
    if (mine !== scanning) { camera.getTracks().forEach((t) => t.stop()); return 'Stopped. Nothing was kept.'; }
    stream = camera;
    $('video').srcObject = stream; $('cameraBox').hidden = false;
    await $('video').play();
    say('scanStatus', 'Look straight at the camera…');
    const list = [];
    let problem = '';
    for (let i = 0; i < 40 && list.length < 5; i++) {
      const seen = await findFace($('video'));
      if (mine !== scanning) return 'Stopped. Nothing was kept.';
      if (seen.found) list.push(seen.found); else problem = seen.problem;
      say('scanStatus', seen.found ? `Measuring, ${list.length} of 5…` : problem);
      await new Promise((r) => setTimeout(r, 150));
    }
    if (list.length < 5) throw new Error(problem + ' Try again, or adjust the face by hand.');
    return useFace(list);
  } finally { if (mine === scanning) stopCamera(); }
});
$('photo').onclick = () => $('photoFile').click();
$('photoFile').onchange = () => run('scanStatus', 'Measuring…', async () => {
  const file = $('photoFile').files[0];
  $('photoFile').value = '';
  if (!file || !$('consent').checked) return '';
  let picture;
  try { picture = await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch { throw new Error('This browser can’t open that picture.'); }
  const scale = Math.min(1, 1024 / Math.max(picture.width, picture.height)), canvas = make('canvas', { width: Math.round(picture.width * scale), height: Math.round(picture.height * scale) });
  canvas.getContext('2d').drawImage(picture, 0, 0, canvas.width, canvas.height); picture.close();
  try {
    const { found, problem } = await findFace(canvas);
    if (!found) throw new Error(problem);
    return useFace([found]);
  } finally { canvas.width = canvas.height = 0; }
});

// ---- 4. the game save
let worker = null, calls = 0, save = null, opened = null;
const waiting = new Map();
function engine(step, rest = {}) {
  if (!worker) {
    worker = new Worker('/_/save-worker.js', { type: 'module' });
    worker.onmessage = ({ data }) => { const w = waiting.get(data.id); waiting.delete(data.id); if (data.error) w.reject(new Error(data.error)); else w.resolve(data.ok); };
    worker.onerror = () => { for (const w of waiting.values()) w.reject(new Error('The save tools didn’t start. Reload the page and try again.')); waiting.clear(); worker = null; };
  }
  return new Promise((resolve, reject) => { const id = ++calls; waiting.set(id, { resolve, reject }); worker.postMessage({ id, step, ...rest }); });
}
const FORMATS = {
  jsav: 'Story file (.jsav)', full: 'Whole profile, other slots unchanged (Victory ZIP)', profile: 'This slot only (Victory ZIP). Importing it removes your other saves',
  blobs: 'Xbox cloud files for this slot (ZIP)', asav: 'Slot file (.asav)',
};
const STATES = { worked: ' (tested)', players: ' (players say it works)', untested: '' };

async function useSave(data) {
  save = null; opened = null; madeSave = null; $('editBox').hidden = $('slotBox').hidden = true; show();
  const list = await engine('slots', { data });
  save = data;
  $('slot').replaceChildren(...list.map(([id, label]) => make('option', { value: id, textContent: label })));
  if (list[0][0] === 'JSAV') return openSlot();
  $('slotBox').hidden = $('keyBox').hidden = false;
  return 'Choose the slot and your key file.';
}
async function openSlot() {
  const slot = $('slot').value, file = $('key').files[0];
  $('editBox').hidden = true; madeSave = null; show();
  opened = await engine('open', { data: save, slot, key: file && slot !== 'JSAV' ? new Uint8Array(await file.arrayBuffer()) : null });
  $('money').replaceChildren(...opened.money.map((r) => make('tr', {}, make('td', { textContent: `${r.who === 'lucia' ? 'Lucia' : 'Jason'}, ${r.label === 'Pocket cash' ? 'cash' : 'checking'}` }),
    make('td', { textContent: '$' + r.value.toLocaleString() }), make('td', { textContent: '$0' }))));
  $('format').replaceChildren(...opened.formats.map((id) => make('option', { value: id, textContent: FORMATS[id] })));
  $('formatBox').hidden = opened.formats.length < 2;
  $('editBox').hidden = false; say('makeStatus', '');
  showLooks();
  return 'Open. Your original file won’t change.';
}
function showLooks() {
  if (!opened) return;
  const { problem, looks } = opened.characters[avatar.who], typed = $('lookFind').value.trim().toLowerCase(), old = $('look').value;
  $('lookWho').textContent = avatar.who === 'lucia' ? 'Lucia' : 'Jason';
  $('lookBox').hidden = !!problem; $('lookProblem').hidden = !problem;
  $('lookProblem').textContent = problem ? 'This save has no looks Qoiner can change, so the copy keeps the game’s own.' : '';
  $('look').replaceChildren(make('option', { value: '', textContent: 'Keep the look in my save' }),
    ...looks.filter((l) => l.name.toLowerCase().includes(typed)).map((l) => make('option', { value: l.id, textContent: l.name + STATES[l.state] })));
  $('look').value = old;
  if ($('look').selectedIndex < 0) $('look').selectedIndex = 0;
}
$('lookFind').oninput = showLooks;
$('chooseSave').onclick = () => $('saveFile').click();
$('saveFile').onchange = () => run('saveStatus', 'Opening. The first time takes a little longer…', async () => {
  const file = $('saveFile').files[0];
  $('saveFile').value = '';
  if (!file) return '';
  if (file.size > 64 * 1024 * 1024) throw new Error('Choose a file up to 64 MiB.');
  return useSave(new Uint8Array(await file.arrayBuffer()));
});
$('practice').onclick = () => run('saveStatus', 'Opening. The first time takes a little longer…', async () => { await useSave(await engine('practice')); return 'This is a made-up save for trying things out. The game can’t load it.'; });
$('openSlot').onclick = () => run('saveStatus', 'Opening the slot…', openSlot);
$('makeSave').onclick = () => run('makeStatus', 'Making and checking the copy…', async () => {
  const problem = opened.characters[avatar.who].problem;
  const { name, data, report } = await engine('make', { options: { who: avatar.who, look: problem ? null : $('look').value || null, format: $('format').value } });
  if (await sha256(data) !== report.sha256) throw new Error('The copy didn’t come through whole. Try again.');
  download(data, name, 'application/octet-stream');
  madeSave = report; show();
  return 'Saved a new copy. Cash and checking read back as $0, and nothing else you didn’t choose has changed.';
});

// ---- 5. the card
$('savePortrait').onclick = () => download(portrait(avatar), 'qoiner-portrait.svg', 'image/svg+xml');
$('saveCard').onclick = () => run('cardStatus', 'Signing…', async () => {
  const name = typedName(), text = await makeCard({ me, name, avatar, svg: portrait(avatar), save: madeSave });
  await readCard(text); // prove it reads back before anyone relies on it
  download(text, name + '.frostchain.card.json', 'application/json');
  return madeSave ? 'Saved. The card names the game save you made.' : 'Saved. Make a game save too if you want the card to name it.';
});
$('checkFile').onchange = () => run('checkStatus', 'Checking…', async () => {
  const file = $('checkFile').files[0];
  if (!file) return '';
  let card;
  try { card = await readCard(await file.text()); } catch { throw new Error('This isn’t a genuine Qoiner card, or it was changed.'); }
  const owner = await ask('/api/names/' + card.name.replace(/\.frostchain$/, ''));
  if (owner.fotrId !== card.fotrId) throw new Error(owner.ok || owner.status === 404 ? `The card is signed, but its signer doesn’t own ${card.name}.` : 'The card is signed, but the name couldn’t be checked. Try again.');
  return `Genuine. It belongs to the owner of ${card.name}.`;
});

function show() {
  const name = typedName();
  $('cardName').replaceChildren(name || 'you', make('span', { textContent: '.frostchain' }));
  $('cardAddress').textContent = me?.address || 'Made with your wallet';
  $('copy').hidden = !me;
  $('claimBox').hidden = !me;
  $('claimAsk').hidden = $('claim').hidden = claimed;
  $('claim').disabled = !me || (!!files && !$('kept').checked);
  $('saveCard').disabled = !(me && claimed);
  if (me && claimed && $('cardStatus').textContent === 'Take your name first.') say('cardStatus', '');
}
draw(); show();
