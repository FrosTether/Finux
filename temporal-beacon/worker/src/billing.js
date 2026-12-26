// Company API keys and free-tier limits.
//
// Free: anyone can read everything and verify any stamp, with no key or account.
//       Signing without a key is limited per network address (FREE_PER_HOUR).
// Company: a paid key (Authorization: Bearer tb_live_...) for commercial use, with a much
//       higher limit (COMPANY_PER_MINUTE). Keys are issued automatically when a Stripe
//       payment completes, and turned off if the subscription ends.
//
// Only a SHA-256 hash of each key is stored. The plain key is shown once, to the buyer.
import { b64uEnc, hex, sha256, iso } from "./core.js";

export const FREE_PER_HOUR = 30;
export const COMPANY_PER_MINUTE = 600;

const te = new TextEncoder();

export async function keyHash(key) {
  return sha256("tb-key:" + key);
}

export function newKey() {
  return "tb_live_" + b64uEnc(crypto.getRandomValues(new Uint8Array(32)));
}

export function bearer(req) {
  const h = req.headers.get("authorization") || "";
  const m = h.match(/^Bearer\s+(tb_live_[A-Za-z0-9_-]{43})$/);
  return m ? m[1] : null;
}

// Returns null when the call may go ahead, or { status, error } when it may not.
// Counters live in Durable Object storage, one per caller per window.
export async function checkLimit(store, req, now) {
  const key = bearer(req);
  if (key) {
    const rec = await store.get(`key:${await keyHash(key)}`);
    if (!rec || !rec.active) return { status: 401, error: "that API key isn't active" };
    const win = Math.floor(now / 60_000);
    const k = `rl:m:${win}:${rec.id}`;
    const n = ((await store.get(k)) || 0) + 1;
    if (n > (rec.per_minute || COMPANY_PER_MINUTE)) return { status: 429, error: "company key limit reached for this minute" };
    await store.put(k, n);
    return null;
  }
  const ip = req.headers.get("cf-connecting-ip") || req.headers.get("x-real-ip") || "unknown";
  const win = Math.floor(now / 3_600_000);
  const k = `rl:h:${win}:${(await sha256("ip:" + ip)).slice(0, 24)}`;
  const n = ((await store.get(k)) || 0) + 1;
  if (n > FREE_PER_HOUR) {
    return { status: 429, error: `free signing is limited to ${FREE_PER_HOUR} stamps an hour per network. Companies can get an API key.` };
  }
  await store.put(k, n);
  return null;
}

// Rate-limit counters are not history; old windows are deleted.
export async function sweepLimits(store, now) {
  const keepHour = Math.floor(now / 3_600_000), keepMin = Math.floor(now / 60_000);
  const old = [];
  for (const k of (await store.list({ prefix: "rl:", limit: 512 })).keys()) {
    const [, kind, win] = k.split(":");
    if ((kind === "h" && Number(win) < keepHour) || (kind === "m" && Number(win) < keepMin)) old.push(k);
  }
  for (let i = 0; i < old.length; i += 128) await store.delete(old.slice(i, i + 128));
}

// Stripe sends "Stripe-Signature: t=...,v1=..." where v1 = HMAC-SHA256(secret, `${t}.${body}`).
export async function verifyStripe(body, header, secret, now, toleranceSec = 300) {
  if (!header || !secret) return false;
  const parts = Object.fromEntries(header.split(",").map((p) => p.split("=")).filter((p) => p.length === 2));
  const sigs = header.split(",").filter((p) => p.startsWith("v1=")).map((p) => p.slice(3));
  const t = Number(parts.t);
  if (!t || !sigs.length || Math.abs(now / 1000 - t) > toleranceSec) return false;
  const k = await crypto.subtle.importKey("raw", te.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = hex(await crypto.subtle.sign("HMAC", k, te.encode(`${t}.${body}`)));
  return sigs.some((s) => s.length === mac.length && [...s].reduce((d, c, i) => d | (c.charCodeAt(0) ^ mac.charCodeAt(i)), 0) === 0);
}

// Handles the two Stripe events the beacon cares about.
export async function handleStripeEvent(store, ev, now) {
  const o = ev.data && ev.data.object;
  if (!o) return { ignored: true };
  if (ev.type === "checkout.session.completed" && (o.payment_status === "paid" || o.payment_status === "no_payment_required")) {
    if (await store.get(`claim:${o.id}`)) return { duplicate: true };
    const key = newKey();
    const h = await keyHash(key);
    const id = h.slice(0, 16);
    const rec = {
      id, active: true, plan: "company", per_minute: COMPANY_PER_MINUTE, created: iso(now),
      session: o.id, subscription: o.subscription || null, customer: o.customer || null,
    };
    const writes = { [`key:${h}`]: rec, [`claim:${o.id}`]: { key, expires: now + 7 * 86_400_000 } };
    if (o.subscription) writes[`sub:${o.subscription}`] = h;
    await store.put(writes);
    return { issued: id };
  }
  if (ev.type === "customer.subscription.deleted") {
    const h = await store.get(`sub:${o.id}`);
    if (!h) return { ignored: true };
    const rec = await store.get(`key:${h}`);
    if (rec) await store.put(`key:${h}`, { ...rec, active: false, ended: iso(now) });
    return { deactivated: rec && rec.id };
  }
  return { ignored: true };
}

// The buyer lands on the portal with ?session_id=cs_..., and the key is handed over once.
export async function claimKey(store, sessionId, now) {
  if (!/^cs_[A-Za-z0-9_]{10,200}$/.test(sessionId || "")) return { status: 400, error: "missing checkout session" };
  const c = await store.get(`claim:${sessionId}`);
  if (!c) return { status: 404, error: "no key for that checkout yet. If you just paid, wait a few seconds and reload." };
  if (c.claimed) return { status: 410, error: "this key was already shown once. Contact the beacon owner to replace it." };
  if (c.expires < now) return { status: 410, error: "this checkout's key link has expired" };
  await store.put(`claim:${sessionId}`, { claimed: iso(now), expires: c.expires });
  return { key: c.key };
}
