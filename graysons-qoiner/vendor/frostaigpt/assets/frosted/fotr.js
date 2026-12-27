// fOTR (Fresh Off the Record) sound keys for Frosted.
// Waveform matches fOTR v0.1.0: PCM16 mono 48 kHz, 1000 Hz BPSK, 48 samples per bit,
// MSB first, bit 1 = inverted sine. The key file packet is
//   "FOTR1" | alg (1 = PBKDF2-SHA256 600k + AES-256-GCM) | salt (16) | nonce (12) | ciphertext+tag
// and its plaintext is JSON with the XMPP login and the fOTR identity key pair.
// Chat messages themselves stay on OMEMO's double ratchet (per-message keys).

import { demodulate } from './demodulate.js';

const MAGIC = [0x46, 0x4f, 0x54, 0x52, 0x31]; // "FOTR1"
const ALG = 1;
const ITERATIONS = 600000;
const SAMPLES_PER_BIT = 48;
const ID_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

export function bytesToWav(bytes) {
  const n = bytes.length * 8 * SAMPLES_PER_BIT;
  const buf = new ArrayBuffer(44 + n * 2);
  const v = new DataView(buf);
  const str = (p, t) => { for (let i = 0; i < t.length; i++) v.setUint8(p + i, t.charCodeAt(i)); };
  str(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); str(8, 'WAVE'); str(12, 'fmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, 48000, true); v.setUint32(28, 96000, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  str(36, 'data'); v.setUint32(40, n * 2, true);
  for (let j = 0; j < bytes.length * 8; j++) {
    const bit = (bytes[j >> 3] >> (7 - (j % 8))) & 1;
    for (let i = 0; i < SAMPLES_PER_BIT; i++) {
      v.setInt16(44 + 2 * (j * SAMPLES_PER_BIT + i),
        Math.round(16000 * Math.sin(i * Math.PI / 24) * (bit ? -1 : 1)), true);
    }
  }
  return buf;
}

/** Finds the "data" chunk instead of assuming a 44-byte header, then correlates each bit. */
export function wavToBytes(buf) {
  const v = new DataView(buf);
  const tag = (p) => String.fromCharCode(v.getUint8(p), v.getUint8(p + 1), v.getUint8(p + 2), v.getUint8(p + 3));
  if (buf.byteLength < 44 || tag(0) !== 'RIFF' || tag(8) !== 'WAVE') throw new Error('This file is not a WAV recording.');
  let p = 12, start = -1, size = 0;
  while (p + 8 <= buf.byteLength) {
    const id = tag(p), len = v.getUint32(p + 4, true);
    if (id === 'data') { start = p + 8; size = Math.min(len, buf.byteLength - start); break; }
    p += 8 + len + (len % 2);
  }
  if (start < 0) throw new Error('This WAV has no sound data.');
  const bitBytes = SAMPLES_PER_BIT * 2;
  const out = new Uint8Array(Math.floor(size / (bitBytes * 8)));
  for (let j = 0; j < out.length * 8; j++) {
    let sum = 0;
    for (let i = 0; i < SAMPLES_PER_BIT; i++) sum += v.getInt16(start + 2 * (j * SAMPLES_PER_BIT + i), true) * Math.sin(i * Math.PI / 24);
    if (sum < 0) out[j >> 3] |= 1 << (7 - (j % 8));
  }
  return out;
}

async function wrappingKey(passphrase, salt) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(passphrase), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: ITERATIONS },
    base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

const b64 = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes)));
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

// A display ID alone cannot establish that the backup contains its matching private key.
// Verify a local challenge without exporting key material or signing any peer input.
async function validateIdentity(identity) {
  const alg = { name: 'ECDSA', namedCurve: 'P-256' };
  const signAlg = { name: 'ECDSA', hash: 'SHA-256' };
  try {
    if (identity.alg !== 'ECDSA-P256' || typeof identity.spki !== 'string' ||
        typeof identity.pkcs8 !== 'string' || identity.spki.length > 1024 ||
        identity.pkcs8.length > 4096) throw new Error();
    const pub = await crypto.subtle.importKey('spki', unb64(identity.spki), alg, false, ['verify']);
    const priv = await crypto.subtle.importKey('pkcs8', unb64(identity.pkcs8), alg, false, ['sign']);
    const challenge = crypto.getRandomValues(new Uint8Array(32));
    const signature = await crypto.subtle.sign(signAlg, priv, challenge);
    if (!await crypto.subtle.verify(signAlg, pub, signature, challenge)) throw new Error();
  } catch {
    throw new Error('Invalid or mismatched fOTR identity. Keep your original backup.');
  }
}

/** fOTR key ID shown as FR-XXXX-XXXX: first 40 bits of SHA-256 of the public key (SPKI). */
export async function keyIdCode(spkiBytes) {
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', spkiBytes));
  let bits = 0n;
  for (let i = 0; i < 5; i++) bits = (bits << 8n) | BigInt(h[i]);
  let s = '';
  for (let i = 7; i >= 0; i--) {
    s += ID_ALPHABET[Number((bits >> BigInt(i * 5)) & 31n)];
    if (i === 4) s += '-';
  }
  return 'FR-' + s;
}

/**
 * Seals the XMPP login and an fOTR identity into a sound key WAV. One file works in both Frosted
 * apps: pass `existing` (an opened sound key) to keep its Frosted SMS key and its fOTR identity.
 */
export async function makeSoundKey({ jid, password, passphrase, existing }) {
  if (typeof passphrase !== 'string' || Array.from(passphrase).length < 15) throw new Error('Use at least 15 characters for new backups.');
  let fotr = existing?.fotr ?? null;
  if (fotr !== null) await validateIdentity(fotr);
  if (!fotr) {
    const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
    fotr = {
      alg: 'ECDSA-P256',
      spki: b64(await crypto.subtle.exportKey('spki', pair.publicKey)),
      pkcs8: b64(await crypto.subtle.exportKey('pkcs8', pair.privateKey))
    };
  }
  const data = { v: 2, app: 'Frosted', jid, password, fotr, made: new Date().toISOString() };
  if (existing && existing.sms) data.sms = existing.sms;
  if (existing?.qoinAlias != null) {
    if (!validAlias(existing.qoinAlias)) throw new Error('Invalid Qoin.me alias in backup.');
    data.qoinAlias = existing.qoinAlias;
  }
  if (existing?.frostchain) data.frostchain = existing.frostchain; // the public receive addresses
  if (existing?.wallet) data.wallet = existing.wallet; // carried, never read here
  const payload = new TextEncoder().encode(JSON.stringify(data));
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const nonce = crypto.getRandomValues(new Uint8Array(12));
  const header = new Uint8Array([...MAGIC, ALG, ...salt]);
  const key = await wrappingKey(passphrase, salt);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce, additionalData: header }, key, payload));
  const packet = new Uint8Array(header.length + nonce.length + ct.length);
  packet.set(header); packet.set(nonce, header.length); packet.set(ct, header.length + nonce.length);
  return { wav: bytesToWav(packet), id: await keyIdCode(unb64(fotr.spki)), hasSms: !!data.sms };
}

/** The likely sealed packets in a sound key file: an exact WAV, or an Opus or other copy read from its tone. */
async function packetsIn(buffer) {
  if (new TextDecoder('latin1').decode(new Uint8Array(buffer, 0, Math.min(4, buffer.byteLength))) === 'RIFF') return [wavToBytes(buffer)];
  let sound;
  try { sound = await new OfflineAudioContext(1, 1, 48000).decodeAudioData(buffer.slice(0)); }
  catch { throw new Error('This phone can\u2019t read that sound file.'); }
  const mix = new Float32Array(sound.length);
  for (let c = 0; c < sound.numberOfChannels; c++) sound.getChannelData(c).forEach((v, i) => { mix[i] += v; });
  return demodulate(mix, MAGIC);
}

/** Opens a sound key file with its passphrase. Throws on a wrong passphrase or a damaged file. */
export async function openSoundKey(buffer, passphrase) {
  const packets = await packetsIn(buffer);
  const packet = packets[0] ?? new Uint8Array(0);
  if (packet.length < 5 + 1 + 16 + 12 + 16 || MAGIC.some((b, i) => packet[i] !== b)) {
    throw new Error('This isn\u2019t an fOTR sound key.');
  }
  if (packet[5] !== ALG) throw new Error('This sound key was made by a newer version of Frozen Messenger.');
  const header = packet.slice(0, 22);
  const salt = packet.slice(6, 22);
  const nonce = packet.slice(22, 34);
  const key = await wrappingKey(passphrase, salt);
  for (const reading of packets) { // they differ only in length
    let plain;
    try { plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: nonce, additionalData: header }, key, reading.slice(34)); }
    catch { continue; }
    return readSealed(plain);
  }
  throw new Error('Wrong passphrase, or the sound key file was changed.');
}

function validAlias(label) {
  return typeof label === 'string' && !label.startsWith('xn--') &&
    /^[a-z0-9](?:[a-z0-9-]{0,30}[a-z0-9])?$/.test(label) && !/[\r\n]/.test(label);
}

const validReceive = (part) => part?.v === 1 && /^fr[1-9A-HJ-NP-Za-km-z]{95}$/.test(part.address);

async function readSealed(plain) {
  const data = JSON.parse(new TextDecoder().decode(plain));
  if (!data || typeof data !== 'object') throw new Error('This isn\u2019t an fOTR sound key.');
  if (data.fotr != null) await validateIdentity(data.fotr);
  const id = data.fotr ? await keyIdCode(unb64(data.fotr.spki)) : '';
  // Frosted SMS keeps its key under "sms" (or "identity" in its first version).
  const sms = data.sms || (data.app === 'Frosted SMS' && data.identity ? { identity: data.identity } : null);
  if (data.qoinAlias != null && !validAlias(data.qoinAlias)) throw new Error('Invalid Qoin.me alias in backup.');
  return { jid: data.jid || '', password: data.password, id, fotr: data.fotr || null, sms, qoinAlias: data.qoinAlias || null,
    frostchain: validReceive(data.frostchain) ? data.frostchain : null, wallet: data.wallet || null };
}

export function wavToBase64(buf) {
  const bytes = new Uint8Array(buf);
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
