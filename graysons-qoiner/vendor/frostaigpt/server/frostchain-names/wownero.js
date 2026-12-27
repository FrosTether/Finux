// Real Wownero addresses. The rules are Wownero's own (src/cryptonote_config.h and the wallet's
// deterministic keys): the view key is Keccak-256 of the spend key, reduced, so the spend key is all there is
// to keep, and a Wownero wallet restores from it.
import { keccak_256 } from '@noble/hashes/sha3.js';
import { concat, fromBase58, toBase58 } from './address.js';

const PREFIX = [0xb2, 0x20]; // 4146 as a varint: Wownero's main network, addresses that start with "Wo"
const L = 2n ** 252n + 27742317777372353535851937790883648493n; // the order of Ed25519's base point

export const littleEndian = (bytes) => bytes.reduceRight((n, b) => n * 256n + BigInt(b), 0n);
export function scalar(bytes) {
  let n = littleEndian(bytes) % L;
  return Uint8Array.from({ length: 32 }, () => { const b = Number(n & 255n); n >>= 8n; return b; });
}
export const viewKey = (spendKey) => scalar(keccak_256(spendKey));

export function wowneroAddress(publicSpend, publicView) {
  const body = concat(PREFIX, publicSpend, publicView);
  return toBase58(concat(body, keccak_256(body).slice(0, 4)));
}

/** True for a standard Wownero main network address with a good checksum. */
export const isWowneroAddress = (text) => checked(text, PREFIX);
/** The same for a subaddress (prefix 12208, "WW"), which wallets give out for extra privacy. */
export const isWowneroSubaddress = (text) => checked(text, [0xb0, 0x5f]);

function checked(text, prefix) {
  const bytes = fromBase58(text);
  if (!bytes || bytes[0] !== prefix[0] || bytes[1] !== prefix[1]) return false;
  return keccak_256(bytes.slice(0, 66)).slice(0, 4).every((b, i) => b === bytes[66 + i]);
}
