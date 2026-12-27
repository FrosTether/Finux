// The two sound files behind a name, made and opened on the person's own device:
//   the wallet file  their messaging identity, two receive addresses, Qoin and Wownero, and wallet.js's part.
//                    The main file, name.wallet.opus. Files from before the wallet part are "Frost files".
//   the spend file   the keys that can spend from those addresses. The wallet file never contains them.
// Each is sound plus a password, no 25 words. The page makes that password from a passkey (site/passkey.js)
// unless the person asks to type one. The wallet file is a fOTR sound key, which Frozen Messenger's
// Restore identity reads. The spend file is a tape (see sealTape). They are linked through the Qoin address,
// which is made from both: its first half is the lock of the spend key, its second half the hash of the
// messaging identity.
// Files are sealed as WAV samples and then saved as Opus (see opus.js). Both forms hold the same key.
import { ed25519, ml_dsa87, sha3_256 } from './noble.js';
import { bytesToWav } from '../../assets/frosted/fotr.js';
import { concat, decodeAddress, encodeAddress, fotrId, hex, identityHash, statement, unhex } from './address.js';
import { demodulate, wavSamples } from '../../assets/frosted/demodulate.js';
import { MOST_BYTES, newWallet, readWallet } from './wallet.js';
import { littleEndian, scalar, viewKey, wowneroAddress } from './wownero.js';

const enc = new TextEncoder();
const MAGIC = enc.encode('FOTR1'), TAPE_MAGIC = enc.encode('FTAPE');
const toBase64 = (bytes) => { let s = ''; for (const b of bytes) s += String.fromCharCode(b); return btoa(s); };
const fromBase64 = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
const random = (n) => crypto.getRandomValues(new Uint8Array(n));
const DAMAGED = 'This file’s contents are damaged.';

export const longEnough = (password) => Array.from(password).length >= 15;
/** 20 characters without look-alikes, about 100 bits. */
export function suggestPassword() {
  const letters = Array.from(random(20), (b) => '23456789abcdefghjkmnpqrstuvwxyzA'[b & 31]).join('');
  return letters.match(/.{5}/g).join('-');
}

async function passwordKey(password, salt, use) {
  const base = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 600000 }, base, { name: 'AES-GCM', length: 256 }, false, [use]);
}

async function seal(data, password) {
  if (!longEnough(password)) throw new Error('Use at least 15 characters for each password.');
  const salt = random(16), iv = random(12), header = concat(MAGIC, [1], salt), plain = enc.encode(JSON.stringify(data));
  const sealed = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: header }, await passwordKey(password, salt, 'encrypt'), plain));
  plain.fill(0);
  const wav = bytesToWav(concat(header, iv, sealed));
  await open(wavSamples(wav), password); // prove the file opens before anyone relies on it
  return wav;
}

/** `samples` is mono sound at 48 kHz. Lossy copies are fine: a wrong bit anywhere makes the check fail. */
async function open(samples, password) {
  const packets = demodulate(samples, MAGIC);
  if (!packets.length) throw new Error('There is no Frost key in this sound.');
  if (packets[0][5] !== 1) throw new Error('This file was made by a newer version.');
  const header = packets[0].slice(0, 22);
  const key = await passwordKey(password, packets[0].slice(6, 22), 'decrypt');
  for (const packet of packets) {
    try {
      const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: packet.slice(22, 34), additionalData: header }, key, packet.slice(34));
      return JSON.parse(new TextDecoder().decode(plain));
    } catch { /* a copy's end is a little blurry, so there are a few lengths to try */ }
  }
  throw new Error('Wrong password, or this copy of the sound is too damaged.');
}

// The tape: 296 seconds of sound in 74 stretches of 4 seconds (500 bytes each), then 4 seconds of plain tone
// that is the same for everyone. The first stretch carries a random salt. The spend key is in one of the other
// 73, and the password decides which; the rest is random and sounds the same. The lock is the password-derived
// AES-256-GCM key. Hiding the place adds next to nothing against someone guessing passwords, and a file can't
// make anyone wait for a moment in time: that needs nodes that hold part of the key.
const SLOT = 500, SLOTS = 74, TAPE = SLOT * SLOTS, PADDED = SLOT - 12 - 16;

async function tapeKeys(password, salt) {
  const base = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  const root = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 600000 }, base, 256);
  const hkdf = await crypto.subtle.importKey('raw', root, 'HKDF', false, ['deriveBits']);
  const bits = async (info) => new Uint8Array(await crypto.subtle.deriveBits(
    { name: 'HKDF', hash: 'SHA-256', salt: enc.encode('FROSTCHAIN_TAPE_V1'), info: enc.encode(info) }, hkdf, 256));
  const place = (await bits('place')).slice(0, 8).reduce((n, b) => n * 256n + BigInt(b), 0n);
  return { slot: 1 + Number(place % BigInt(SLOTS - 1)), key: await crypto.subtle.importKey('raw', await bits('key'), 'AES-GCM', false, ['encrypt', 'decrypt']) };
}

async function sealTape(data, password) {
  if (!longEnough(password)) throw new Error('Use at least 15 characters for each password.');
  const tape = new Uint8Array(TAPE + SLOT); // the last 500 bytes stay zero: the plain tone
  for (let at = 0; at < TAPE; at += SLOT) tape.set(random(SLOT), at);
  const header = concat(TAPE_MAGIC, [1], random(16)), iv = random(12);
  tape.set(header);
  const { slot, key } = await tapeKeys(password, header.slice(6));
  const plain = enc.encode(JSON.stringify(data).padEnd(PADDED));
  if (plain.length !== PADDED) throw new Error(DAMAGED);
  tape.set(concat(iv, new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: header }, key, plain))), slot * SLOT);
  plain.fill(0);
  return bytesToWav(tape);
}

async function openTape(samples, password) {
  const [tape] = demodulate(samples, TAPE_MAGIC, TAPE);
  if (!tape) throw new Error('This isn’t a whole spend file.');
  if (tape[5] !== 1) throw new Error('This file was made by a newer version.');
  const header = tape.slice(0, 22), { slot, key } = await tapeKeys(password, header.slice(6));
  const part = tape.slice(slot * SLOT, (slot + 1) * SLOT);
  let plain;
  try { plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: part.slice(0, 12), additionalData: header }, key, part.slice(12)); }
  catch { throw new Error('Wrong password, or this copy of the sound is too damaged.'); }
  return JSON.parse(new TextDecoder().decode(plain));
}

/** A spend file's bytes, still locked, and the same file made from them again. */
export function tapeOf(samples) {
  const [tape] = demodulate(samples, TAPE_MAGIC, TAPE);
  if (!tape) throw new Error('This isn’t a whole spend file.');
  return tape;
}
export const tapeWav = (tape) => bytesToWav(concat(tape, new Uint8Array(SLOT)));

// libsignal's IdentityKeyPair: field 1 is the public key (0x05 first), field 2 the private key.
const packIdentity = (pub, priv) => concat([0x0a, 33, 5], pub, [0x12, 32], priv);
// The browser works out the public half when it is given a private key in its PKCS#8 wrapping.
async function x25519Public(priv) {
  const wrapped = concat([0x30, 46, 2, 1, 0, 0x30, 5, 6, 3, 0x2b, 0x65, 0x6e, 4, 34, 4, 32], priv);
  let jwk;
  try { jwk = await crypto.subtle.exportKey('jwk', await crypto.subtle.importKey('pkcs8', wrapped, 'X25519', true, ['deriveBits'])); }
  catch { throw new Error('This browser is too old for this page. Update it and try again.'); }
  return fromBase64(jwk.x.replace(/-/g, '+').replace(/_/g, '/'));
}
async function curveKeyOf(bytes) {
  if (bytes.length !== 69 || bytes[0] !== 0x0a || bytes[1] !== 33 || bytes[2] !== 5 || bytes[35] !== 0x12 || bytes[36] !== 32) throw new Error(DAMAGED);
  const curveKey = bytes.slice(2, 35), real = await x25519Public(bytes.slice(37));
  if (real.some((b, i) => b !== curveKey[i + 1])) throw new Error(DAMAGED);
  return curveKey;
}

async function newIdentity() {
  const priv = random(32);
  priv[0] &= 248; priv[31] = (priv[31] & 127) | 64;
  return { identity: toBase64(packIdentity(await x25519Public(priv), priv)), mldsa87: toBase64(random(32)) };
}

/** The Qoin owner lock of a spend key, by frost-wownero's rule (mqoin/docs/SINE4.md): suite 0x0104 is ML-DSA-87. */
export const qoinLock = (spendSeed) =>
  sha3_256(concat(enc.encode('QOIN_LOCK_V2'), [0x01, 0x04], ml_dsa87.keygen(spendSeed).publicKey));

/** The address and secret view key of a Wownero spend key. */
export function wowneroKeys(spendKey) {
  const view = viewKey(spendKey), point = (key) => ed25519.Point.BASE.multiply(littleEndian(key)).toBytes();
  return { address: wowneroAddress(point(spendKey), point(view)), spend: hex(spendKey), view: hex(view) };
}

/** What the page needs from an opened Frost file. `address` is '' for files made before addresses existed. */
export async function person(data) {
  const sms = data?.sms;
  if (!sms?.identity || !sms?.mldsa87) throw new Error('This file has no messaging identity in it. If it is your spend file, choose the wallet file instead.');
  const seed = fromBase64(sms.mldsa87), curveKey = await curveKeyOf(fromBase64(sms.identity));
  if (seed.length !== 32) throw new Error(DAMAGED);
  const { publicKey, secretKey } = ml_dsa87.keygen(seed), hash = await identityHash(curveKey, publicKey);
  const address = data.frostchain?.address || '';
  if (address && hex((await decodeAddress(address))?.identityHash ?? []) !== hex(hash)) throw new Error('The address in this file belongs to a different identity.');
  const wownero = data.frostchain?.wownero || '';
  return {
    data, hash, address, wownero, wallet: readWallet(data), fotrId: fotrId(hash), name: data.qoinAlias || '',
    request(action, name, time = Date.now()) {
      return { action, name, address, ...(wownero && { wownero }), time, curveKey: toBase64(curveKey), signingKey: toBase64(publicKey),
        signature: toBase64(ml_dsa87.sign(statement(action, name, address, wownero, time), secretKey)) };
    },
  };
}

export const openFrost = async (samples, password) => person(await open(samples, password));

/** A clean copy of an opened Frost file, for turning a re-encoded download back into one the app can read. */
export const saveAgain = (existing, password) => seal(existing.data, password);

/** An opened file with its wallet part replaced or changed. It isn't saved until someone calls saveAgain. */
export async function withWallet(existing, change) {
  const data = { ...existing.data, wallet: { ...existing.wallet, ...change } };
  if (enc.encode(JSON.stringify(data)).length > MOST_BYTES) throw new Error('This wallet file is full. Shorten the note or remove a contact.');
  return person(data);
}

/**
 * Makes the pair. `existing` is an opened Frost file to keep: its identity and everything else in it stay,
 * and it gains new addresses. The spend keys are new randomness, never worked out from the identity.
 */
export async function makePair({ name, password, spendPassword, existing }) {
  if (password === spendPassword) throw new Error('Use a different password for the spend file.');
  const data = existing ? { ...existing.data } : { v: 2, app: 'Frosted', sms: await newIdentity() };
  const { hash } = existing ?? await person(data);
  const wowSpend = scalar(random(64)), { address: wownero, view } = wowneroKeys(wowSpend), made = Date.now(); // 64 bytes, so reducing leaves no bias
  const spendSeed = random(32), address = await encodeAddress(qoinLock(spendSeed), hash);
  Object.assign(data, { qoinAlias: name, frostchain: { v: 1, address, wownero }, made });
  data.wallet = { ...newWallet(view, made), ...(existing?.wallet && { contacts: existing.wallet.contacts, note: existing.wallet.note }) };
  const spend = { v: 1, app: 'Frostchain spend', address, mldsa87: toBase64(spendSeed), wownero, wowneroSpend: hex(wowSpend), made };
  spendSeed.fill(0); wowSpend.fill(0);
  return { frostWav: await seal(data, password), spendWav: await sealTape(spend, spendPassword), person: await person(data) };
}

/**
 * Opens a spend file and proves its keys make the addresses it names. `belongs` says whether they are the
 * wallet file's own. `reseal` makes the same file with another lock. `wownero` has what a Wownero wallet needs to spend, or is null in older files.
 */
export async function openSpend(samples, password, person) {
  const data = await openTape(samples, password);
  const halves = await decodeAddress(data.address);
  const seed = fromBase64(data.mldsa87 || '');
  if (!halves || seed.length !== 32 || hex(qoinLock(seed)) !== hex(halves.lock)) throw new Error(DAMAGED);
  seed.fill(0);
  const wownero = data.wowneroSpend ? wowneroKeys(unhex(data.wowneroSpend)) : null;
  if ((wownero?.address || '') !== (data.wownero || '')) throw new Error(DAMAGED);
  return { belongs: data.address === person.address && (data.wownero || '') === person.wownero, wownero, made: data.made,
    reseal: (newPassword) => sealTape(data, newPassword) };
}
