// Temporal Beacon: a public UTC block clock that time travelers can sign against.
// Cloudflare Worker + one Durable Object (the single, ordered witness).
import {
  BLOCK_MS, MAX_STAMPS_PER_BLOCK, ZERO, ALG,
  canon, sha256, hex, hexDec, iso, floorBlock,
  blockHash, stampsRoot, stampPayload, checkStampShape, stampId,
  verifyEd25519, signEd25519, newWitnessKey, importWitness, verdict, topicSlug,
} from "./core.js";
import { PAGE } from "./page.js";
import { PLUGIN } from "./plugin_src.js";

const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET, POST, OPTIONS",
  "access-control-allow-headers": "content-type",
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

export default {
  async fetch(req, env) {
    if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
    const url = new URL(req.url);
    const base = (env.BASE_PATH || "").replace(/\/$/, "");
    let path = url.pathname;
    if (base && path.startsWith(base)) path = path.slice(base.length) || "/";
    if (path === "/" || path === "/verify" || path.startsWith("/v/")) {
      return new Response(PAGE, { headers: { "content-type": "text/html; charset=utf-8", ...CORS } });
    }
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
    await this.scheduleAlarm();
  }

  async blockAt(height) {
    const b = await this.store.get(`b:${height}`);
    if (!b) return null;
    const { stamps, ...rest } = b;
    return { ...rest, stamp_ids: stamps };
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
      if (p === "/tick") return json({ ok: true, head: await this.head() });

      if (p === "/api/witness") {
        const w = await this.witness();
        return json({ alg: ALG, pub: w.pub, block_ms: BLOCK_MS, how_to_verify: "Ed25519 signature by pub over the block hash string" });
      }

      if (p === "/api/latest") {
        const head = await this.head();
        if (!head || head.height < 0) return json({ height: -1, note: "Genesis window is open. The first block seals at the next UTC minute.", opens_at: head && head.to }, 200);
        const b = await this.blockAt(head.height);
        return json({ ...b, next_seal: iso(Date.parse(b.to) + BLOCK_MS) });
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

      if (p === "/api/stamp" && req.method === "POST") return this.stamp(req);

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
          entries.push({
            id, arrival: s.arrival, block_height: s.block_height ?? null,
            signer: s.payload.pub, memory: s.payload.msg, quote: s.payload.quote,
            revises: s.payload.revises || null, revised_by: [...later.values()],
          });
        }
        return json({ topic: t, entries, note: "Append-only. Revisions are new signed entries; older versions stay." });
      }

      if ((m = p.match(/^\/api\/stamp\/([0-9a-f]{64})$/))) {
        const s = await this.store.get(`s:${m[1]}`);
        if (!s) return json({ error: "unknown stamp id" }, 404);
        const head = await this.head();
        const latest = head && head.height >= 0 ? await this.blockAt(head.height) : null;
        const quoted = await this.blockByHash(s.payload.quote);
        const sealedIn = s.block_height ?? null;
        return json({
          stamp: s,
          sealed_in: sealedIn === null ? null : await this.blockAt(sealedIn),
          quoted_block: quoted,
          verdict: verdict({ ...s, block_height: sealedIn }, quoted, latest),
        });
      }

      return json({ error: "not found", endpoints: ["GET /api/latest", "GET /api/block/:height", "GET /api/hash/:hash", "GET /api/chain?from=&to=", "POST /api/stamp", "GET /api/stamp/:id", "GET /api/witness", "GET /api/mandela/topics", "GET /api/mandela/:topic-slug", "GET /api/anchor/:height"] }, 404);
    } catch (e) {
      return json({ error: "server error", detail: String(e && e.message || e) }, 500);
    }
  }

  async stamp(req) {
    let body;
    try { body = await req.json(); } catch { return json({ error: "body must be JSON" }, 400); }
    const bad = checkStampShape(body);
    if (bad) return json({ error: bad }, 400);
    const payload = stampPayload(body);
    if (!(await verifyEd25519(payload.pub, body.sig, canon(payload)))) {
      return json({ error: "signature does not match payload" }, 400);
    }
    const id = await stampId(payload, body.sig);
    const existing = await this.store.get(`s:${id}`);
    if (existing) return json({ id, duplicate: true, arrival: existing.arrival, verify: `/v/${id}` });

    // Mandela log entries: revisions must point at the same signer's earlier entry.
    let slug = null, prior = null;
    if (payload.topic) {
      slug = topicSlug(payload.topic);
      if (payload.revises) {
        prior = await this.store.get(`s:${payload.revises}`);
        if (!prior || !prior.payload.topic) return json({ error: "revises must point at an existing Mandela log entry" }, 400);
        if (prior.payload.pub !== payload.pub) return json({ error: "you can only revise your own entries (same device key)" }, 403);
        if (topicSlug(prior.payload.topic) !== slug) return json({ error: "a revision must keep the same topic" }, 400);
      }
    }

    const open = (await this.store.get("open")) || { from: (await this.head()).to, ids: [] };
    if (open.ids.length >= MAX_STAMPS_PER_BLOCK) return json({ error: "this block is full, try again next minute" }, 429);

    const arrival = iso(this.now());
    const w = await this.witness();
    const receipt = { id, arrival, window_from: open.from };
    const record = { id, payload, sig: body.sig, arrival, block_height: null, witness_sig: await signEd25519(w.key, canon(receipt)) };
    open.ids.push(id);
    const writes = { [`s:${id}`]: record, open };
    if (slug) {
      // Append-only index. Nothing here is ever edited or deleted.
      const t = (await this.store.get(`tc:${slug}`)) || { slug, topic: payload.topic.trim(), count: 0, first: arrival };
      writes[`tc:${slug}`] = { ...t, count: t.count + 1, last: arrival };
      const seq = ((await this.store.get("seq")) || 0) + 1;
      writes.seq = seq;
      writes[`t:${slug}:${String(seq).padStart(12, "0")}`] = id;
      if (prior) writes[`r:${payload.revises}:${id}`] = id;
    }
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
}
