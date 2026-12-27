// The Frostchain address and name rules, shared by the website, the server and the tests.
// The Android app has the same rules in FrostchainName.java; address-vectors.json holds both to them.
//
// An address is laid out like a Wownero one (prefix, two 32-byte halves, checksum, Monero's base58, 97
// characters) but its prefix and checksum are its own, so Wownero and Monero wallets refuse it:
//   e8 42 | Qoin owner lock (32) | identity hash (32) | SHA-256(TAG | everything before)[0..4]
// The first half is where Qoin goes. The second half is the uncut hash behind the person's fOTR ID.

const ALPHABET = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
const ID_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
const PREFIX = [0xe8, 0x42]; // 8552 as a varint; every address starts with "fr"
const CHECK_TAG = 'FROSTCHAIN_ADDR_V1';
const LENGTH = 70; // 2 + 32 + 32 + 4
const LAST_BLOCK = LENGTH % 8, LAST_CHARS = 9; // Monero's base58 writes 6 bytes as 9 characters

export const CURVE_KEY_BYTES = 33;
export const SIGNING_KEY_BYTES = 2592;
export const SIGNATURE_BYTES = 4627;

const enc = new TextEncoder();
export const concat = (...parts) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
};
const sha256 = async (bytes) => new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
export const hex = (bytes) => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
export const unhex = (text) => Uint8Array.from(text.match(/../g) || [], (h) => parseInt(h, 16));

/** The part before .frostchain: same rule as FrostQore's on-chain names. */
export const validName = (name) => typeof name === 'string' && !name.startsWith('xn--') &&
  /^[a-z0-9](?:[a-z0-9-]{0,30}[a-z0-9])?$/.test(name);

function encodeBlock(bytes, chars) {
  let n = 0n, text = '';
  for (const b of bytes) n = n * 256n + BigInt(b);
  for (let i = 0; i < chars; i++) { text = ALPHABET[Number(n % 58n)] + text; n /= 58n; }
  return text;
}

function decodeBlock(text, size) {
  let n = 0n;
  for (const c of text) {
    const digit = ALPHABET.indexOf(c);
    if (digit < 0) return null;
    n = n * 58n + BigInt(digit);
  }
  const out = new Uint8Array(size);
  for (let i = size - 1; i >= 0; i--) { out[i] = Number(n & 255n); n >>= 8n; }
  return n === 0n ? out : null;
}

const checksum = async (body) => (await sha256(concat(enc.encode(CHECK_TAG), body))).slice(0, 4);

export async function encodeAddress(lock, identityHash) {
  if (lock.length !== 32 || identityHash.length !== 32) throw new Error('An address needs two 32-byte halves.');
  const body = concat(PREFIX, lock, identityHash);
  return toBase58(concat(body, await checksum(body)));
}

/** Monero's base58, for the 70 bytes every address here has. */
export function toBase58(bytes) {
  let text = '';
  for (let i = 0; i < LENGTH; i += 8) {
    const block = bytes.slice(i, i + 8);
    text += encodeBlock(block, block.length === 8 ? 11 : LAST_CHARS);
  }
  return text;
}

export function fromBase58(text) {
  if (typeof text !== 'string' || text.length !== 97) return null;
  const parts = [];
  for (let i = 0; i < text.length; i += 11) {
    const chunk = text.slice(i, i + 11);
    const block = decodeBlock(chunk, chunk.length === 11 ? 8 : LAST_BLOCK);
    if (!block) return null;
    parts.push(block);
  }
  return concat(...parts);
}

/** Returns { lock, identityHash }, or null when this is not a Frostchain address. */
export async function decodeAddress(text) {
  const bytes = fromBase58(text);
  if (!bytes) return null;
  const body = bytes.slice(0, LENGTH - 4), check = await checksum(body);
  if (bytes[0] !== PREFIX[0] || bytes[1] !== PREFIX[1] || check.some((b, i) => b !== bytes[LENGTH - 4 + i])) return null;
  return { lock: body.slice(2, 34), identityHash: body.slice(34) };
}

/** The whole hash whose first 80 bits are the fOTR ID the app shows. */
export const identityHash = (curveKey, signingKey) => sha256(concat(enc.encode('FOTR_ID_V2'), curveKey, signingKey));

/** FR-XXXX-XXXX-XXXX-XXXX, as FrostedPqIdentity.fotrId writes it. */
export function fotrId(hash) {
  let n = 0n, code = '';
  for (const b of hash.slice(0, 10)) n = n * 256n + BigInt(b);
  for (let i = 15; i >= 0; i--) code += ID_ALPHABET[Number((n >> BigInt(i * 5)) & 31n)] + (i % 4 === 0 && i ? '-' : '');
  return 'FR-' + code;
}

/**
 * The exact text the identity key signs. `action` is "claim" or "release", `time` is in milliseconds.
 * Files made before Wownero addresses were added sign the first version, without one.
 */
export const statement = (action, name, address, wownero, time) => enc.encode((wownero
  ? ['FROSTCHAIN_NAME_V2', action, name, address, wownero, String(time)]
  : ['FROSTCHAIN_NAME_V1', action, name, address, String(time)]).join('\n'));
