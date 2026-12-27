// Temporal Beacon: a public UTC block clock that time travelers can sign against.
// Cloudflare Worker + one Durable Object (the single, ordered witness).
import {
  BLOCK_MS, MAX_STAMPS_PER_BLOCK, ZERO, ALG,
  canon, sha256, hex, hexDec, iso, floorBlock,
  blockHash, stampsRoot, stampPayload, checkStampShape, stampId,
  verifySig, signEd25519, newWitnessKey, importWitness, verdict, topicSlug,
  commitOf, revealPayload, isHex64,
} from "./core.js";
import { travel } from "./travel.js";
import { PAGE } from "./page.js";
import { PORTAL } from "./portal.js";
import { claimHandle, getHandle, handleOf, indexStamp, handleSlug, pubKey, hasTimeSlip } from "./handles.js";
import { checkLimit, sweepLimits, verifyStripe, handleStripeEvent, claimKey, bearer, keyHash, FREE_PER_HOUR, COMPANY_PER_MINUTE } from "./billing.js";
import { PLUGIN } from "./plugin_src.js";

const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET, POST, OPTIONS",
  "access-control-allow-headers": "content-type, authorization",
};
const json = (obj, status = 200) =>
  new Response(JSON.stringify(obj, null, 2), { status, headers: { "content-type": "application/json", ...CORS } });

// Durable Object storage takes at most 128 keys per put. Puts issued together
// without an await in between commit atomically.
const putAll = (store, obj) => {
  const e = Object.entries(obj), ps = [];
  for (let i = 0; i < e.length; i += 128) ps.push(store.put(Object.fromEntries(e.slice(i, i + 128))));
  return Promise.all(ps);
};

// The browser copy of worker/src/pq.js. It is fetched from a pinned commit and only served
// if its SHA-256 matches, so it is byte-for-byte the file in the repo.
async function servePq(env) {
  const cache = caches.default;
  const key = new Request("https://temporal-beacon.cache/pq/" + env.PQ_SHA256);
  let r = await cache.match(key);
  if (!r) {
    const up = await fetch(env.PQ_SRC);
    if (!up.ok) return new Response("pq.js unavailable", { status: 502, headers: CORS });
    const body = await up.arrayBuffer();
    const got = hex(await crypto.subtle.digest("SHA-256", body));
    if (got !== env.PQ_SHA256) return new Response("pq.js failed its integrity check", { status: 502, headers: CORS });
    r = new Response(body, { headers: { "content-type": "application/javascript; charset=utf-8", "cache-control": "public, max-age=31536000, immutable", ...CORS } });
    await cache.put(key, r.clone());
  }
  return r;
}

export default {
  async fetch(req, env) {
    if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
    const url = new URL(req.url);
    const base = (env.BASE_PATH || "").replace(/\/$/, "");
    let path = url.pathname;
    if (base && (path === base || path.startsWith(base + "/"))) path = path.slice(base.length) || "/";
    if (path === "/portal" || path === "/portal/") {
      return new Response(PORTAL, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=60" } });
    }
    if (path === "/" || /^\/mandela\/?$/.test(path) || path === "/verify" || path.startsWith("/v/")) {
      return new Response(PAGE(path.startsWith("/mandela"), base), { headers: { "content-type": "text/html; charset=utf-8", ...CORS } });
    }
    if (path === "/pq.js") return servePq(env);
    if (path === "/plugin.js") {
      return new Response(PLUGIN, { headers: { "content-type": "application/javascript; charset=utf-8", "cache-control": "public, max-age=300", ...CORS } });
    }
    const stub = env.BEACON.get(env.BEACON.idFromName("main"));
    const inner = new URL(req.url);
    inner.pathname = path;
    return stub.fetch(new Request(inner, req));
  },
  // Backup clock in case the Durable Object alarm ever stalls.
  async scheduled(_event, env) {
    const stub = env.BEACON.get(env.BEACON.idFromName("main"));
    await stub.fetch("https://beacon/tick");
  },
};

export class Beacon {
  constructor(state, env) {
    this.state = state;
    this.store = state.storage;
    this.env = env || {};
    this.now = () => Date.now(); // tests replace this
    this.random = (n) => crypto.getRandomValues(new Uint8Array(n));
  }

  async witness() {
    if (this._w) return this._w;
    let w = await this.store.get("witness");
    if (!w) {
      w = await newWitnessKey();
      await this.store.put("witness", w);
    }
    this._w = { pub: w.pub, key: await importWitness(w.jwk) };
    return this._w;
  }

  async head() {
    return (await this.store.get("head")) || null; // { height, hash, to }
  }

  // Seal every finished minute. Long quiet gaps collapse into one block so the
  // chain never needs thousands of empty blocks to catch up.
  async sealDue() {
    const now = this.now();
    const end = floorBlock(now);
    let head = await this.head();
    if (!head) {
      // Genesis: the open window starts at the current minute.
      head = { height: -1, hash: ZERO, to: iso(end) };
      await this.store.put("head", head);
      await this.store.put("open", { from: head.to, ids: [] });
      return null;
    }
    if (Date.parse(head.to) >= end) return null;

    const open = (await this.store.get("open")) || { from: head.to, ids: [] };
    const w = await this.witness();
    const block = {
      height: head.height + 1,
      from: open.from,
      to: iso(end),
      prev: head.hash,
      entropy: hex(this.random(32)),
      drand: await this.drand(),
      stamps_root: await stampsRoot(open.ids),
      stamps_count: open.ids.length,
      sealed_at: iso(this.now()),
    };
    block.hash = await blockHash(block);
    block.sig = await signEd25519(w.key, block.hash);

    const writes = {
      [`b:${block.height}`]: { ...block, stamps: open.ids },
      [`h:${block.hash}`]: block.height,
      head: { height: block.height, hash: block.hash, to: block.to },
      open: { from: block.to, ids: [] },
    };
    for (const id of open.ids) {
      const s = await this.store.get(`s:${id}`);
      if (s) writes[`s:${id}`] = { ...s, block_height: block.height };
    }
    await putAll(this.store, writes);
    await this.anchor(block);
    return block;
  }

  // Optional: mix in the public drand beacon so the witness itself cannot
  // know a future block's hash ahead of time.
  async drand() {
    if (!this.env.DRAND_URL) return null;
    try {
      const r = await fetch(this.env.DRAND_URL, { cf: { cacheTtl: 0 } });
      if (!r.ok) return null;
      const d = await r.json();
      return { round: d.round, randomness: d.randomness };
    } catch {
      return null;
    }
  }

  // Optional: once an hour, anchor the block hash to Bitcoin via OpenTimestamps.
  async anchor(block) {
    const cal = this.env.OTS_CALENDAR;
    if (!cal || Date.parse(block.to) % 3_600_000 !== 0) return;
    try {
      const r = await fetch(cal.replace(/\/$/, "") + "/digest", {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded", accept: "application/vnd.opentimestamps.v1" },
        body: hexDec(block.hash),
      });
      if (r.ok) {
        const bytes = new Uint8Array(await r.arrayBuffer());
        await this.store.put(`ots:${block.height}`, { calendar: cal, ots: [...bytes] });
      }
    } catch { /* anchoring is best effort */ }
  }

  async scheduleAlarm() {
    if (!this.store.setAlarm) return;
    const next = floorBlock(this.now()) + BLOCK_MS + 500;
    const cur = await this.store.getAlarm();
    if (!cur || cur > next) await this.store.setAlarm(next);
  }

  async alarm() {
    await this.sealDue();
    if (Math.floor(this.now() / 60_000) % 10 === 0) await sweepLimits(this.store, this.now());
    await this.scheduleAlarm();
  }

  async blockAt(height) {
    const b = await this.store.get(`b:${height}`);
    if (!b) return null;
    const { stamps, ...rest } = b;
    return { ...rest, stamp_ids: stamps };
  }
  // Everything on one UTC day, for the public calendar: stamps that arrived that day (found
  // through the sealed blocks, plus the open one) and stamps whose signer aimed at that day.
  async day(date) {
    const start = date + "T00:00:00.000Z", end = new Date(Date.parse(start) + 86400000).toISOString();
    const head = await this.head();
    const arrived = [];
    if (head && head.height >= 0) {
      let lo = 0, hi = head.height; // first block whose window ends after the day starts
      while (lo < hi) { const mid = (lo + hi) >> 1; const b = await this.store.get(`b:${mid}`); if (b.to <= start) lo = mid + 1; else hi = mid; }
      for (let h = lo; h <= head.height && arrived.length < 300; h += 128) {
        const keys = []; for (let i = h; i < Math.min(h + 128, head.height + 1); i++) keys.push(`b:${i}`);
        const got = await this.store.get(keys);
        let past = false;
        for (const k of keys) { const b = got.get(k); if (!b) continue; if (b.from >= end) { past = true; break; } arrived.push(...b.stamps); }
        if (past) break;
      }
    }
    const open = await this.store.get("open");
    if (open) arrived.push(...open.ids);
    const aimed = [...(await this.store.list({ prefix: `tg:${date}:`, limit: 300 })).values()];
    const ids = [...new Set([...arrived, ...aimed])];
    const out = [];
    for (let i = 0; i < ids.length && out.length < 300; i += 128) {
      const got = await this.store.get(ids.slice(i, i + 128).map(id => `s:${id}`));
      for (const r of got.values()) {
        const t = r.payload.target || null;
        const on = r.arrival >= start && r.arrival < end;
        if (!on && !(t && t.slice(0, 10) === date)) continue;
        out.push({
          id: r.id, arrival: r.arrival, target: t, msg: r.payload.msg, sealed: !!r.payload.sealed,
          topic: r.payload.topic || null, revises: r.payload.revises || null, alg: r.payload.alg,
          signer: r.payload.pub, signer_name: await handleOf(this.store, r.payload.pub), arrived_today: on,
        });
      }
    }
    out.sort((a, b) => (a.arrival < b.arrival ? -1 : 1));
    return { date, entries: out };
  }

  async blockByHash(h) {
    const height = await this.store.get(`h:${h}`);
    return height === undefined ? null : this.blockAt(height);
  }

  async fetch(req) {
    await this.sealDue();
    await this.scheduleAlarm();
    const url = new URL(req.url);
    const p = url.pathname.replace(/\/$/, "") || "/";
    try {
      if (p === "/api/v1/travel") return await travel(this, req, json);
      if (p === "/tick") return json({ ok: true, head: await this.head() });

      if (p === "/api/witness") {
        const w = await this.witness();
        return json({ alg: ALG, pub: w.pub, block_ms: BLOCK_MS, how_to_verify: "Ed25519 signature by pub over the block hash string" });
      }

      if (p === "/api/latest") {
        const head = await this.head();
        if (!head || head.height < 0) return json({ height: -1, note: "Genesis window is open. The first block seals at the next UTC minute.", opens_at: head && head.to }, 200);
        const b = await this.blockAt(head.height);
        return json({ ...b, next_seal: iso(Date.parse(b.to) + BLOCK_MS), to_unix: Date.parse(b.to) / 1000, now_unix: Math.floor(this.now() / 1000) });
      }

      let m;
      if ((m = p.match(/^\/api\/block\/(\d+)$/))) {
        const b = await this.blockAt(Number(m[1]));
        return b ? json(b) : json({ error: "no block at that height yet" }, 404);
      }
      if ((m = p.match(/^\/api\/hash\/([0-9a-f]{64})$/))) {
        const b = await this.blockByHash(m[1]);
        return b ? json(b) : json({ error: "no block has that hash (yet)" }, 404);
      }
      if ((m = p.match(/^\/api\/anchor\/(\d+)$/))) {
        const a = await this.store.get(`ots:${m[1]}`);
        if (!a) return json({ error: "no anchor for that block" }, 404);
        return new Response(new Uint8Array(a.ots), { headers: { "content-type": "application/octet-stream", "content-disposition": `attachment; filename="block-${m[1]}.ots"`, ...CORS } });
      }
      if (p === "/api/chain") {
        const head = await this.head();
        if (!head || head.height < 0) return json({ from: 0, to: -1, blocks: [] });
        const to = Math.min(Number(url.searchParams.get("to") ?? head.height), head.height);
        const from = Math.max(0, Number(url.searchParams.get("from") ?? to - 49), to - 499);
        const out = [];
        for (let h = from; h <= to; h++) out.push(await this.blockAt(h));
        return json({ from, to, blocks: out });
      }

      if (p === "/api/stamp" && req.method === "POST") {
        const limited = await checkLimit(this.store, req, this.now());
        if (limited) return json({ error: limited.error }, limited.status);
        return this.stamp(req);
      }
      if (p === "/api/handle" && req.method === "POST") {
        let body; try { body = JSON.parse(await req.text()); } catch { return json({ error: "body must be JSON" }, 400); }
        const r = await claimHandle(this.store, body, this.now(), (h) => this.blockByHash(h));
        return r.handle ? json(r.handle, 201) : json({ error: r.error }, r.status);
      }
      if ((m = p.match(/^\/api\/handle\/([^/]{1,64})$/))) {
        const h = await getHandle(this.store, handleSlug(decodeURIComponent(m[1])));
        return h ? json(h) : json({ error: "no traveler has that name" }, 404);
      }
      if (p === "/api/plans") {
        return json({
          free: { price: 0, signing_per_hour: FREE_PER_HOUR, reading_and_verifying: "unlimited, no key or account" },
          company: { price: this.env.COMPANY_PRICE || null, signing_per_minute: COMPANY_PER_MINUTE, checkout_url: this.env.CHECKOUT_URL || null,
            note: this.env.CHECKOUT_URL ? "Pay, then the portal shows your key once." : "Company keys aren't on sale yet." },
        });
      }
      if (p === "/api/stripe/webhook" && req.method === "POST") {
        const raw = await req.text();
        if (!(await verifyStripe(raw, req.headers.get("stripe-signature"), this.env.STRIPE_WEBHOOK_SECRET, this.now()))) {
          return json({ error: "bad signature" }, 400);
        }
        return json(await handleStripeEvent(this.store, JSON.parse(raw), this.now()));
      }
      if (p === "/api/keys/claim") {
        const c = await claimKey(this.store, url.searchParams.get("session_id"), this.now());
        return c.key ? json({ key: c.key, how_to_use: "Send it as: Authorization: Bearer <key>. Keep it secret; it is shown only once." }) : json({ error: c.error }, c.status);
      }
      if (p === "/api/keys/me") {
        const k = bearer(req);
        const rec = k ? await this.store.get(`key:${await keyHash(k)}`) : null;
        if (!rec) return json({ error: "send a company key as Authorization: Bearer <key>" }, 401);
        return json({ id: rec.id, plan: rec.plan, active: rec.active, signing_per_minute: rec.per_minute, created: rec.created });
      }
      if (p === "/api/reveal" && req.method === "POST") return this.reveal(req);

      if (p === "/api/mandela/topics") {
        const all = await this.store.list({ prefix: "tc:" });
        const topics = [...all.values()].sort((a, b) => b.last.localeCompare(a.last)).slice(0, 200);
        return json({ topics });
      }
      if ((m = p.match(/^\/api\/mandela\/([a-z0-9-]{1,80})$/))) {
        const t = await this.store.get(`tc:${m[1]}`);
        if (!t) return json({ error: "no entries for that topic yet" }, 404);
        const keys = await this.store.list({ prefix: `t:${m[1]}:`, limit: 500 });
        const entries = [];
        for (const id of keys.values()) {
          const s = await this.store.get(`s:${id}`);
          const later = await this.store.list({ prefix: `r:${id}:` });
          const rv = s.payload.sealed ? await this.store.get(`rv:${id}`) : null;
          entries.push({
            id, arrival: s.arrival, block_height: s.block_height ?? null,
            alg: s.payload.alg, signer: s.payload.pub, signer_name: await handleOf(this.store, s.payload.pub), quote: s.payload.quote,
            memory: s.payload.sealed ? (rv ? rv.text : null) : s.payload.msg,
            sealed: !!s.payload.sealed, revealed: !!rv,
            readers: s.payload.sealed ? s.payload.sealed.to.map((r) => r.fp) : [],
            revises: s.payload.revises || null, revised_by: [...later.values()],
          });
        }
        return json({ topic: t, entries, note: "Append-only. Revisions are new signed entries; older versions stay." });
      }

      // Public calendar: one UTC day. Read-only, no key needed.
      if ((m = p.match(/^\/api\/day\/(\d{4}-\d{2}-\d{2})$/))) {
        if (isNaN(Date.parse(m[1] + "T00:00:00Z"))) return json({ error: "date must be YYYY-MM-DD" }, 400);
        return json(await this.day(m[1]));
      }

      // One key's entries, newest first, for the portal calendar. Read-only.
      if ((m = p.match(/^\/api\/signer\/([A-Za-z0-9_-]{43,3456})$/))) {
        const ids = [...(await this.store.list({ prefix: `ps:${await pubKey(m[1])}:`, limit: 500 })).values()];
        const out = [];
        for (let i = 0; i < ids.length; i += 128) {
          const got = await this.store.get(ids.slice(i, i + 128).map(id => `s:${id}`));
          for (const s of got.values()) if (s.payload.pub === m[1]) out.push(s);
        }
        const edited = new Set(out.filter(s => s.payload.revises).map(s => s.payload.revises));
        out.sort((a, b) => (a.arrival < b.arrival ? 1 : -1));
        return json({
          signer: m[1],
          traveler: await hasTimeSlip(this.store, m[1], (h) => this.blockByHash(h)),
          entries: out.map(s => ({
            id: s.id, arrival: s.arrival, target: s.payload.target || null, msg: s.payload.msg,
            sealed: s.payload.sealed || null, topic: s.payload.topic || null,
            revises: s.payload.revises || null, edited: edited.has(s.id), block_height: s.block_height ?? null,
          })),
        });
      }

      if ((m = p.match(/^\/api\/stamp\/([0-9a-f]{64})$/))) {
        const s = await this.store.get(`s:${m[1]}`);
        if (!s) return json({ error: "unknown stamp id" }, 404);
        const head = await this.head();
        const latest = head && head.height >= 0 ? await this.blockAt(head.height) : null;
        const quoted = await this.blockByHash(s.payload.quote);
        const sealedIn = s.block_height ?? null;
        const rv = s.payload.sealed ? (await this.store.get(`rv:${m[1]}`)) || null : null;
        const later = await this.store.list({ prefix: `r:${m[1]}:` });
        return json({
          stamp: s,
          revised_by: [...later.values()],
          signer_name: await handleOf(this.store, s.payload.pub),
          reveal: rv,
          sealed_in: sealedIn === null ? null : await this.blockAt(sealedIn),
          quoted_block: quoted,
          verdict: verdict({ ...s, block_height: sealedIn }, quoted, latest),
        });
      }

      return json({ error: "not found", endpoints: ["GET /api/v1/travel", "GET /api/latest", "GET /api/block/:height", "GET /api/hash/:hash", "GET /api/chain?from=&to=", "POST /api/stamp", "GET /api/stamp/:id", "GET /api/signer/:pub", "GET /api/day/:YYYY-MM-DD", "GET /api/witness", "GET /api/mandela/topics", "GET /api/mandela/:topic-slug", "POST /api/reveal", "GET /api/plans", "POST /api/handle", "GET /api/handle/:name", "GET /api/keys/claim?session_id=", "GET /api/keys/me", "POST /api/stripe/webhook", "GET /api/anchor/:height"] }, 404);
    } catch (e) {
      return json({ error: "server error", detail: String(e && e.message || e) }, 500);
    }
  }

  async stamp(req) {
    let body;
    const text = await req.text();
    if (text.length > 65536) return json({ error: "stamp is too large" }, 413);
    try { body = JSON.parse(text); } catch { return json({ error: "body must be JSON" }, 400); }
    const bad = checkStampShape(body);
    if (bad) return json({ error: bad }, 400);
    const payload = stampPayload(body);
    if (!(await verifySig(payload.alg, payload.pub, body.sig, canon(payload)))) {
      return json({ error: "signature does not match payload" }, 400);
    }
    const id = await stampId(payload, body.sig);
    const existing = await this.store.get(`s:${id}`);
    if (existing) return json({ id, duplicate: true, arrival: existing.arrival, verify: `/v/${id}` });

    // Edits: a new signed stamp that points at the same signer's earlier stamp. The original never changes.
    let slug = null, prior = null;
    if (payload.revises) {
      prior = await this.store.get(`s:${payload.revises}`);
      if (!prior) return json({ error: "revises must point at an existing stamp" }, 400);
      if (prior.payload.pub !== payload.pub) return json({ error: "you can only edit your own entries (same key)" }, 403);
      if (!!prior.payload.topic !== !!payload.topic) return json({ error: prior.payload.topic ? "an edit of a Mandela entry must keep its topic" : "an edit of a stamp can't add a Mandela topic" }, 400);
      if (prior.payload.topic && topicSlug(prior.payload.topic) !== topicSlug(payload.topic)) return json({ error: "a revision must keep the same topic" }, 400);
      // Editing a time stamp is only for proven travelers. Everyone can still view them.
      if (!prior.payload.topic && !(await hasTimeSlip(this.store, payload.pub, (h) => this.blockByHash(h)))) {
        return json({ error: "only proven time travelers can edit time: this key needs a stamp rated \"Submitted before this block existed\" first" }, 403);
      }
    }
    if (payload.topic) slug = topicSlug(payload.topic);

    const open = (await this.store.get("open")) || { from: (await this.head()).to, ids: [] };
    if (open.ids.length >= MAX_STAMPS_PER_BLOCK) return json({ error: "this block is full, try again next minute" }, 429);

    const arrival = iso(this.now());
    const w = await this.witness();
    const receipt = { id, arrival, window_from: open.from };
    const record = { id, payload, sig: body.sig, arrival, block_height: null, witness_sig: await signEd25519(w.key, canon(receipt)) };
    open.ids.push(id);
    const writes = { [`s:${id}`]: record, open };
    await indexStamp(writes, payload.pub, id);
    if (slug) {
      // Append-only index. Nothing here is ever edited or deleted.
      const t = (await this.store.get(`tc:${slug}`)) || { slug, topic: payload.topic.trim(), count: 0, first: arrival };
      writes[`tc:${slug}`] = { ...t, count: t.count + 1, last: arrival };
      const seq = ((await this.store.get("seq")) || 0) + 1;
      writes.seq = seq;
      writes[`t:${slug}:${String(seq).padStart(12, "0")}`] = id;
    }
    if (prior) writes[`r:${payload.revises}:${id}`] = id;
    if (payload.target) writes[`tg:${payload.target.slice(0, 10)}:${id}`] = id;
    await this.store.put(writes);

    const head = await this.head();
    const quoted = await this.blockByHash(payload.quote);
    return json({
      id,
      arrival,
      seals_in_height: head.height + 1,
      witness_receipt: receipt,
      witness_sig: record.witness_sig,
      verdict: verdict(record, quoted, head.height >= 0 ? await this.blockAt(head.height) : null),
      verify: `/v/${id}`,
    }, 201);
  }

  // Reveal a sealed stamp's text. Only the signer's key can do it, once, and the text must
  // match the commitment that was public from the start. The sealed stamp itself never changes.
  async reveal(req) {
    let r;
    try { r = JSON.parse(await req.text()); } catch { return json({ error: "body must be JSON" }, 400); }
    if (!r || !isHex64(r.id) || !isHex64(r.salt) || typeof r.text !== "string" || r.text.length > 1024 || typeof r.sig !== "string" || r.sig.length > 7000) {
      return json({ error: "reveal needs id, salt (64 hex), text (up to 1024 characters) and sig" }, 400);
    }
    const s = await this.store.get(`s:${r.id}`);
    if (!s) return json({ error: "unknown stamp id" }, 404);
    if (!s.payload.sealed) return json({ error: "that stamp isn't sealed" }, 400);
    if (await this.store.get(`rv:${r.id}`)) return json({ error: "already revealed" }, 409);
    if (commitOf(r.salt, r.text) !== s.payload.commit) return json({ error: "text and salt don't match the commitment" }, 400);
    if (!(await verifySig(s.payload.alg, s.payload.pub, r.sig, canon(revealPayload(r))))) {
      return json({ error: "only the signer's key can reveal" }, 403);
    }
    const rec = { text: r.text, salt: r.salt, sig: r.sig, at: iso(this.now()) };
    await this.store.put(`rv:${r.id}`, rec);
    return json({ id: r.id, revealed: rec }, 201);
  }
}
