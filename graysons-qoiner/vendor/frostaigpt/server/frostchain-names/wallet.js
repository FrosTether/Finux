// The wallet part of a Frost file, which makes it name.wallet.opus: what a Wownero wallet needs to watch the
// address, and what no wallet can work out again from the keys (when it was made, contacts, a note).
// It never holds a spend key. That stays in the spend file.
import { decodeAddress, fromBase58, hex, unhex, validName } from './address.js';
import { ed25519 } from './noble.js';
import { isWowneroAddress, isWowneroSubaddress, littleEndian } from './wownero.js';

/** Keeps the sound under 45 seconds, so that the WAV form still fits the 4 MB the app's Chat page accepts. */
export const MOST_BYTES = 4500;
const DAMAGED = 'This file’s contents are damaged.';

/** Checks a file's wallet part against its Wownero address, and returns it, or null in older files. */
export function readWallet(data) {
  const part = data.wallet;
  if (!part) return null;
  if (part.v !== 1 || !/^[0-9a-f]{64}$/.test(part.viewKey) || !Number.isSafeInteger(part.made) || !isWowneroAddress(data.frostchain?.wownero)) throw new Error(DAMAGED);
  const key = littleEndian(unhex(part.viewKey));
  if (!key || key >= ed25519.Point.Fn.ORDER ||
      hex(ed25519.Point.BASE.multiply(key).toBytes()) !== hex(fromBase58(data.frostchain.wownero).slice(34, 66))) throw new Error(DAMAGED);
  return { ...part, contacts: part.contacts ?? [], note: part.note ?? '' };
}

export const newWallet = (viewKey, made) => ({ v: 1, viewKey, made, contacts: [], note: '' });

/** '' when this can be saved as a contact, otherwise why not. */
export async function contactProblem(name, address) {
  if (!name || name.length > 40) return 'Give the contact a name of up to 40 characters.';
  if (validName(address.replace(/\.frostchain$/, '')) && address.endsWith('.frostchain')) return '';
  if (isWowneroAddress(address) || isWowneroSubaddress(address) || await decodeAddress(address)) return '';
  return 'That isn’t a Wownero address, a Qoin address or a .frostchain name. Check for a missing letter.';
}

/**
 * A block height that is safely before `made`, for wallets that scan from a height. Wownero's block 514,000
 * was due on 1 April 2023 and it aims for 288 blocks a day. Counting only nine tenths of them starts the scan
 * some months early, which costs time. Starting too late would hide money.
 */
export function startHeight(made) {
  return Math.max(0, 514_000 + Math.floor((made - Date.UTC(2023, 3, 1)) / 86_400_000 * 288 * 0.9));
}

/** The file that `wownero-wallet-cli --generate-from-json` reads. Without `spendKey` it can only watch. */
export function wowneroJson(name, person, spendKey) {
  return JSON.stringify({
    version: 1, filename: `${name || 'frost'}-${spendKey ? 'wallet' : 'watch-only'}`, scan_from_height: startHeight(person.wallet.made),
    password: '', address: person.wownero, viewkey: person.wallet.viewKey, ...(spendKey && { spendkey: spendKey }),
  }, null, 2) + '\n';
}

