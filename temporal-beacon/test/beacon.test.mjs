// Run: node test/beacon.test.mjs   (Node 20+, no installs)
import assert from "node:assert/strict";
import { Beacon } from "../worker/src/index.js";
import { canon, b64uEnc, blockHash, verifyEd25519, stampsRoot } from "../worker/src/core.js";

class MemStore {
  constructor() { this.m = new Map(); }
  async get(k) { const v = this.m.get(k); return v === undefined ? undefined : structuredClone(v); }
  async put(k, v) {
    if (typeof k === "object") { for (const [kk, vv] of Object.entries(k)) this.m.set(kk, structuredClone(vv)); }
    else this.m.set(k, structuredClone(v));
  }
  async list({ prefix = "", limit = Infinity } = {}) {
    const keys = [...this.m.keys()].filter((k) => k.startsWith(prefix)).sort().slice(0, limit);
    return new Map(keys.map((k) => [k, structuredClone(this.m.get(k))]));
  }
}

let clock = Date.parse("2026-12-26T20:00:10Z");
const b = new Beacon({ storage: new MemStore() }, {});
b.now = () => clock;
const call = async (path, body) => {
  const r = await b.fetch(new Request("https://beacon" + path, body ? { method: "POST", body: JSON.stringify(body), headers: { "content-type": "application/json" } } : {}));
  return { status: r.status, body: await r.json() };
};
const advance = (s) => { clock += s * 1000; };

const kp = await crypto.subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"]);
const pub = b64uEnc(await crypto.subtle.exportKey("raw", kp.publicKey));
async function signed(fields, key = kp.privateKey, pk = pub) {
  const payload = { v: 1, alg: "Ed25519", pub: pk, quote: fields.quote, msg: fields.msg ?? "", client_utc: undefined, topic: fields.topic, revises: fields.revises };
  const sig = b64uEnc(await crypto.subtle.sign({ name: "Ed25519" }, key, new TextEncoder().encode(canon(payload))));
  return { ...payload, sig };
}

// Genesis then first block
let r = await call("/api/latest");
assert.equal(r.body.height, -1);
advance(60);
r = await call("/api/latest");
assert.equal(r.body.height, 0);
const b0 = r.body;

// Block hash and witness signature check out
const w = (await call("/api/witness")).body;
assert.equal(await blockHash(b0), b0.hash);
assert.ok(await verifyEd25519(w.pub, b0.sig, b0.hash));

// 1. Present: sign the current block
r = await call("/api/stamp", await signed({ quote: b0.hash, msg: "I am here" }));
assert.equal(r.status, 201, JSON.stringify(r.body));
const presentId = r.body.id;
assert.equal(r.body.verdict.status, "present_pending");

// 2. A traveler quotes a hash that doesn't exist yet: awaiting
const fakeFuture = "ab".repeat(32);
r = await call("/api/stamp", await signed({ quote: fakeFuture, msg: "from 2091" }));
assert.equal(r.body.verdict.status, "awaiting");

// 3. Bad signature is refused
const bad = await signed({ quote: b0.hash, msg: "x" });
bad.msg = "tampered";
r = await call("/api/stamp", bad);
assert.equal(r.status, 400);

// Seal block 1 and check the present verdict
advance(60);
r = await call(`/api/stamp/${presentId}`);
assert.equal(r.body.verdict.status, "present");
assert.equal(r.body.sealed_in.height, 1);
assert.equal(r.body.sealed_in.stamps_root, await stampsRoot(r.body.sealed_in.stamp_ids));

// 4. Simulate a real time slip: a stamp that quotes a block sealed after it.
//    We cheat in the test by recording the stamp, then rewriting its quote to the
//    hash of a later block. (Impossible in real use without knowing the future.)
r = await call("/api/stamp", await signed({ quote: fakeFuture, msg: "slip" }));
const slipId = r.body.id;
advance(60); // seals block 2 (contains slip stamp)
advance(60);
const later = (await call("/api/latest")).body; // block 3
const rec = await b.store.get(`s:${slipId}`);
rec.payload.quote = later.hash;
await b.store.put(`s:${slipId}`, rec);
r = await call(`/api/stamp/${slipId}`);
assert.equal(r.body.verdict.status, "time_slip");
assert.ok(r.body.verdict.gap_ms > 0);

// 5. Long quiet gap collapses into one block
advance(3 * 3600);
const gap = (await call("/api/latest")).body;
assert.equal(gap.height, later.height + 1);
assert.equal(Date.parse(gap.to) - Date.parse(gap.from), 3 * 3600 * 1000);

// 6. Chain links
const chain = (await call("/api/chain?from=0")).body.blocks;
for (let i = 1; i < chain.length; i++) assert.equal(chain[i].prev, chain[i - 1].hash);

// 7. Mandela log
const cur = (await call("/api/latest")).body;
r = await call("/api/stamp", await signed({ quote: cur.hash, msg: "It was Berenstein", topic: "Berenstain Bears" }));
assert.equal(r.status, 201);
const m1 = r.body.id;
advance(5);
r = await call("/api/stamp", await signed({ quote: cur.hash, msg: "Actually Berenstain, I checked an old book", topic: "Berenstain Bears", revises: m1 }));
assert.equal(r.status, 201, JSON.stringify(r.body));
const m2 = r.body.id;
// Someone else can't revise my entry
const kp2 = await crypto.subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"]);
const pub2 = b64uEnc(await crypto.subtle.exportKey("raw", kp2.publicKey));
r = await call("/api/stamp", await signed({ quote: cur.hash, msg: "hijack", topic: "Berenstain Bears", revises: m1 }, kp2.privateKey, pub2));
assert.equal(r.status, 403);
const topics = (await call("/api/mandela/topics")).body.topics;
assert.equal(topics[0].slug, "berenstain-bears");
assert.equal(topics[0].count, 2);
const log = (await call("/api/mandela/berenstain-bears")).body;
assert.equal(log.entries.length, 2);
assert.equal(log.entries[0].id, m1);
assert.deepEqual(log.entries[0].revised_by, [m2]);
assert.equal(log.entries[1].revises, m1);

// Duplicate submit returns the same id
r = await call("/api/stamp", await signed({ quote: cur.hash, msg: "It was Berenstein", topic: "Berenstain Bears" }));
assert.equal(r.body.duplicate, true);

console.log("all temporal beacon tests passed");
