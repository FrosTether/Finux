// Traveler names. A signer key can claim one name, first come, for good. A name is only a
// label chosen by whoever holds the key; it is never proof of who they are.
//
// One name is held back: "John Titor". It can only be claimed by a key that already has a
// stamp the beacon rates "Submitted before this block existed" (a time-slip proof).
import { canon, sha256, iso, verifySig, verdict, ALGS } from "./core.js";

export const RESERVED = { "john-titor": "time_slip" };

export const handleSlug = (n) => String(n).normalize("NFKD").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 32);
export const pubKey = async (pub) => (await sha256("pub:" + pub)).slice(0, 32);

export function handlePayload(h) {
  return { v: 1, handle: h.name, alg: h.alg, pub: h.pub };
}

// Every stamp is indexed by signer so a reserved name can check the signer's record.
export async function indexStamp(writes, pub, id) {
  writes[`ps:${await pubKey(pub)}:${id}`] = id;
}

// A proven traveler: a key with at least one stamp rated "Submitted before this block existed".
export async function hasTimeSlip(store, pub, blockByHash) {
  const ids = await store.list({ prefix: `ps:${await pubKey(pub)}:`, limit: 1000 });
  for (const id of ids.values()) {
    const s = await store.get(`s:${id}`);
    if (!s || s.block_height === null || s.block_height === undefined) continue;
    const q = await blockByHash(s.payload.quote);
    if (q && verdict(s, q, null).status === "time_slip") return true;
  }
  return false;
}

export async function claimHandle(store, body, now, blockByHash) {
  const h = body || {};
  const name = typeof h.name === "string" ? h.name.trim() : "";
  const slug = handleSlug(name);
  if (name.length < 2 || name.length > 32 || slug.length < 2) return { status: 400, error: "a name is 2 to 32 characters" };
  const kind = ALGS[h.alg];
  if (!kind || typeof h.pub !== "string" || h.pub.length < kind.pub[0] || h.pub.length > kind.pub[1]) return { status: 400, error: "alg and pub must be a signer key" };
  if (typeof h.sig !== "string" || h.sig.length < kind.sig[0] || h.sig.length > kind.sig[1]) return { status: 400, error: "sig missing" };
  if (!(await verifySig(h.alg, h.pub, h.sig, canon(handlePayload({ ...h, name }))))) return { status: 400, error: "signature does not match" };
  const pk = await pubKey(h.pub);
  if (await store.get(`hn:${slug}`)) return { status: 409, error: "that name is taken" };
  if (await store.get(`hp:${pk}`)) return { status: 409, error: "this key already has a name" };
  if (RESERVED[slug] && !(await hasTimeSlip(store, h.pub, blockByHash))) {
    return { status: 403, error: `"${name}" is held for a traveler who proves it: this key needs a stamp rated "Submitted before this block existed" first` };
  }
  const rec = { name, slug, alg: h.alg, pub: h.pub, sig: h.sig, claimed_at: iso(now), reserved: !!RESERVED[slug] };
  await store.put({ [`hn:${slug}`]: rec, [`hp:${pk}`]: slug });
  return { status: 201, handle: rec };
}

export async function handleOf(store, pub) {
  const slug = await store.get(`hp:${await pubKey(pub)}`);
  return slug ? (await store.get(`hn:${slug}`)).name : null;
}

export async function getHandle(store, slug) {
  const rec = await store.get(`hn:${slug}`);
  if (rec) return { ...rec, note: "A name is chosen by whoever holds the key. It is not proof of identity." };
  if (RESERVED[slug]) return { slug, claimed: false, note: "Held for a traveler who proves it. A key with a stamp rated \"Submitted before this block existed\" can claim it." };
  return null;
}
