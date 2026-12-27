// The identity card: a public file that ties a .frostchain name, its receive address and an avatar together, signed
// with the identity's own ML-DSA-87 key. It has no key that can spend, sign or read messages.
import { decodeAddress, fotrId, hex, identityHash } from '../vendor/frostaigpt/server/frostchain-names/address.js';
import { ml_dsa87 } from '../vendor/frostaigpt/server/frostchain-names/noble.js';
import { valid } from './avatar.js';

const enc = new TextEncoder(), TAG = 'GRAYSONS_QOINER_CARD_V1\n';
const toBase64 = (bytes) => { let s = ''; for (const b of bytes) s += String.fromCharCode(b); return btoa(s); };
const fromBase64 = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
const statement = (card) => enc.encode(TAG + JSON.stringify(card));
export const sha256 = async (bytes) => hex(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)));

export async function makeCard({ me, name, avatar, svg, save, time = Date.now() }) {
  const seed = fromBase64(me.data.sms.mldsa87), { publicKey, secretKey } = ml_dsa87.keygen(seed);
  const card = {
    v: 1, app: 'Grayson’s Qoiner', name: name + '.frostchain', address: me.address, fotrId: me.fotrId,
    avatar: { who: avatar.who, face: avatar.face, colours: avatar.colours, sha256: await sha256(enc.encode(svg)) },
    save: save ? { sha256: save.sha256, slot: save.slot, look: save.look, balance: 0 } : null, made: time,
  };
  const signature = ml_dsa87.sign(statement(card), secretKey);
  secretKey.fill(0); seed.fill(0);
  // curveKey: the public half of the messaging key, which the address is made from along with publicKey.
  const curveKey = fromBase64(me.data.sms.identity).slice(2, 35);
  return JSON.stringify({ card, proof: { suite: 'ML-DSA-87', curveKey: toBase64(curveKey), signingKey: toBase64(publicKey), signature: toBase64(signature) } }, null, 1) + '\n';
}

/** The card when its signature, address and avatar all agree. Throws otherwise. */
export async function readCard(text) {
  const { card, proof } = JSON.parse(text);
  const curveKey = fromBase64(proof.curveKey), signingKey = fromBase64(proof.signingKey), id = await identityHash(curveKey, signingKey);
  const halves = await decodeAddress(card.address);
  if (card.v !== 1 || !valid(card.avatar) || !halves || hex(halves.identityHash) !== hex(id) || fotrId(id) !== card.fotrId ||
      !ml_dsa87.verify(fromBase64(proof.signature), statement(card), signingKey)) throw new Error('This card isn’t genuine.');
  return card;
}
