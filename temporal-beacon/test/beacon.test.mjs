// Run: node test/beacon.test.mjs   (Node 20+, no installs)
import assert from "node:assert/strict";
import { Beacon } from "../worker/src/index.js";
import { canon, b64uEnc, blockHash, verifyEd25519, stampsRoot } from "../worker/src/core.js";

class MemStore {
  constructor() { this.m = new Map(); }
  async get(k) {
    if (Array.isArray(k)) return new Map(k.filter((kk) => this.m.has(kk)).map((kk) => [kk, structuredClone(this.m.get(kk))]));
    const v = this.m.get(k); return v === undefined ? undefined : structuredClone(v);
  }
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
  const payload = { v: 1, alg: "Ed25519", pub: pk, quote: fields.quote, msg: fields.msg ?? "", client_utc: undefined, topic: fields.topic, revises: fields.revises, target: fields.target };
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

// 8. The standalone verifier agrees, from the outside, using only public data.
const { verifyStamp } = await import("../verify.mjs");
const get = (u) => b.fetch(new Request(u.replace("https://beacon.test", "https://beacon")));
let vr = await verifyStamp(presentId, "https://beacon.test", get);
assert.ok(vr.all_pass, JSON.stringify(vr.checks));
assert.equal(vr.verdict.status, "present");
// The faked time slip from step 4 fails the verifier: its signature no longer matches.
vr = await verifyStamp(slipId, "https://beacon.test", get);
assert.equal(vr.all_pass, false);
console.log("standalone verifier tests passed");

// 9. Free-tier limit, company keys, Stripe webhook.
const { FREE_PER_HOUR } = await import("../worker/src/billing.js");
const ipReq = (body, ip, auth) => new Request("https://beacon/api/stamp", { method: "POST", body: JSON.stringify(body), headers: { "content-type": "application/json", "cf-connecting-ip": ip, ...(auth ? { authorization: "Bearer " + auth } : {}) } });
advance(3600);
const cur2 = (await call("/api/latest")).body;
let last;
for (let i = 0; i < FREE_PER_HOUR + 1; i++) last = await b.fetch(ipReq(await signed({ quote: cur2.hash, msg: "free " + i }), "203.0.113.7"));
assert.equal(last.status, 429);
// Another network is not affected.
assert.equal((await b.fetch(ipReq(await signed({ quote: cur2.hash, msg: "other" }), "198.51.100.2"))).status, 201);
// Webhook without a valid signature is refused.
b.env.STRIPE_WEBHOOK_SECRET = "whsec_test";
const ev = JSON.stringify({ type: "checkout.session.completed", data: { object: { id: "cs_test_abcdefghijk", payment_status: "paid", subscription: "sub_123", customer: "cus_1" } } });
let wr = await b.fetch(new Request("https://beacon/api/stripe/webhook", { method: "POST", body: ev, headers: { "stripe-signature": "t=1,v1=00" } }));
assert.equal(wr.status, 400);
// Correctly signed webhook issues a key that the buyer can claim once.
const t = Math.floor(clock / 1000);
const hk = await crypto.subtle.importKey("raw", new TextEncoder().encode("whsec_test"), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
const v1 = Buffer.from(await crypto.subtle.sign("HMAC", hk, new TextEncoder().encode(`${t}.${ev}`))).toString("hex");
wr = await b.fetch(new Request("https://beacon/api/stripe/webhook", { method: "POST", body: ev, headers: { "stripe-signature": `t=${t},v1=${v1}` } }));
assert.equal(wr.status, 200);
const claim = (await call("/api/keys/claim?session_id=cs_test_abcdefghijk")).body;
assert.match(claim.key, /^tb_live_/);
assert.equal((await call("/api/keys/claim?session_id=cs_test_abcdefghijk")).status, 410);
// The company key gets past the free limit on the same network.
assert.equal((await b.fetch(ipReq(await signed({ quote: cur2.hash, msg: "company" }), "203.0.113.7", claim.key))).status, 201);
// Ending the subscription turns the key off.
const ev2 = JSON.stringify({ type: "customer.subscription.deleted", data: { object: { id: "sub_123" } } });
const v2 = Buffer.from(await crypto.subtle.sign("HMAC", hk, new TextEncoder().encode(`${t}.${ev2}`))).toString("hex");
await b.fetch(new Request("https://beacon/api/stripe/webhook", { method: "POST", body: ev2, headers: { "stripe-signature": `t=${t},v1=${v2}` } }));
assert.equal((await b.fetch(ipReq(await signed({ quote: cur2.hash, msg: "company 2" }), "198.51.100.9", claim.key))).status, 401);
console.log("billing tests passed");

// 10. Traveler names and the held "John Titor" name.
async function nameReq(name, key, pk, alg = "Ed25519") {
  const payload = { v: 1, handle: name, alg, pub: pk };
  const sig = b64uEnc(await crypto.subtle.sign({ name: "Ed25519" }, key, new TextEncoder().encode(canon(payload))));
  return b.fetch(new Request("https://beacon/api/handle", { method: "POST", body: JSON.stringify({ name, alg, pub: pk, sig }) }));
}
let jt = (await call("/api/handle/john-titor")).body;
assert.equal(jt.claimed, false);
// A key without a time-slip stamp can't take it.
assert.equal((await nameReq("John Titor", kp2.privateKey, pub2)).status, 403);
// The key with the (test-faked) time-slip stamp from step 4 can.
assert.equal((await nameReq("John Titor", kp.privateKey, pub)).status, 201);
jt = (await call("/api/handle/john-titor")).body;
assert.equal(jt.name, "John Titor");
assert.match(jt.note, /not proof of identity/);
// Names are first come, one per key.
assert.equal((await nameReq("Traveler Two", kp2.privateKey, pub2)).status, 201);
assert.equal((await nameReq("Another", kp2.privateKey, pub2)).status, 409);
assert.equal((await nameReq("traveler two", kp.privateKey, pub)).status, 409);
// Names show up beside stamps.
assert.equal((await call(`/api/stamp/${presentId}`)).body.signer_name, "John Titor");
// The portal page is served.
const portalRes = await (await import("../worker/src/index.js")).default.fetch(new Request("https://temporal.test/portal"), { BASE_PATH: "/beacon" });
assert.equal(portalRes.status, 200);
assert.match(await portalRes.text(), /Time Travelers Portal/);
// Latest block carries Unix time.
assert.equal(typeof (await call("/api/latest")).body.to_unix, "number");
console.log("names and portal tests passed");

// 11. Calendar: pick a target time; only proven travelers can edit time; anyone can view.
advance(3600); // fresh free-tier hour
const now11 = (await call("/api/latest")).body;
r = await call("/api/stamp", await signed({ quote: now11.hash, msg: "[Passenger] meet at the arch", target: "2030-07-04T12:00:00Z" }, kp2.privateKey, pub2));
assert.equal(r.status, 201, JSON.stringify(r.body));
const plainId = r.body.id;
// A bad calendar value is refused.
r = await call("/api/stamp", await signed({ quote: now11.hash, msg: "x", target: "2030-02-30T00:00:00Z" }, kp2.privateKey, pub2));
assert.equal(r.status, 400);
// A key with no time-slip proof can't edit its stamp.
r = await call("/api/stamp", await signed({ quote: now11.hash, msg: "[Passenger] meet at the bridge", target: "2030-07-04T12:00:00Z", revises: plainId }, kp2.privateKey, pub2));
assert.equal(r.status, 403);
assert.match(r.body.error, /only proven time travelers/);
// A proven traveler (the test-faked slip key) can edit their own, and the original stays.
r = await call("/api/stamp", await signed({ quote: now11.hash, msg: "slip, corrected", target: "1999-12-31T23:59:00Z", revises: slipId }));
assert.equal(r.status, 201, JSON.stringify(r.body));
const editId = r.body.id;
assert.equal((await call(`/api/stamp/${slipId}`)).body.stamp.payload.msg, "slip");
assert.deepEqual((await call(`/api/stamp/${slipId}`)).body.revised_by, [editId]);
// Even a proven traveler can't edit someone else's.
r = await call("/api/stamp", await signed({ quote: now11.hash, msg: "nope", revises: plainId }));
assert.equal(r.status, 403);
// Anyone can view: a signer's list, and a public day.
let mine = (await call(`/api/signer/${pub}`)).body;
assert.equal(mine.traveler, true);
assert.ok(mine.entries.find((e) => e.id === slipId).edited);
assert.equal((await call(`/api/signer/${pub2}`)).body.traveler, false);
let day = (await call("/api/day/2030-07-04")).body;
assert.deepEqual(day.entries.map((e) => e.id), [plainId]);
assert.equal(day.entries[0].arrived_today, false);
day = (await call("/api/day/1999-12-31")).body;
assert.deepEqual(day.entries.map((e) => e.id), [editId]);
day = (await call("/api/day/2026-12-26")).body;
assert.ok(day.entries.some((e) => e.id === presentId));
assert.equal((await call("/api/day/2026-13-01")).status, 400);
console.log("calendar tests passed");

// Time traveler uses recorded windows, including a delayed seal.
import worker from "../worker/src/index.js";
const path = "/api/v1/travel";
const travel = async (suffix = "") => (await call(path + suffix)).body;
assert.equal((await travel("?height=0")).block.hash, b0.hash);
assert.equal((await travel("?at=" + b0.from)).block.height, 0);
assert.equal((await travel("?at=" + b0.to)).block.height, 1);
assert.equal((await travel("?at=1970-01-01T00:00:00Z")).mode, "before_genesis");
assert.equal((await travel("?at=2099-01-01T00:00:00Z")).block, null);
for (const bad of ["at=2027-02-29T00:00:00Z","at=foo","height=-1","height=0&height=1","height=1&at=now","x=1"])
  assert.equal((await call(path + "?" + bad)).status, 400);
assert.equal((await call(path, {})).status, 405);
const start = (await travel()).block;
assert.equal((await travel("?at=" + start.to)).mode, "pending");
advance(600);
const delayed = await travel("?at=" + new Date(clock - 120000).toISOString());
assert.equal(delayed.previous, start.height);
assert.equal(delayed.next, null);
assert.equal(delayed.block.height, start.height + 1);
const original = await b.store.get("b:0");
await b.store.put("b:0", { ...original, entropy: "bad" });
assert.equal((await call(path + "?height=0")).status, 503);
await b.store.put("b:0", original);
for (const route of ["/", "/beacon/verify", "/mandela", "/beacon/v/" + "0".repeat(64)]) {
  const html = await (await worker.fetch(new Request("https://example.org" + route), { BASE_PATH: "/beacon" })).text();
  assert.equal(html.includes('id="mbtn"'), route === "/mandela");
  assert.equal(html.includes('id="jump"'), route !== "/mandela");
  assert.ok(html.includes('id="go"'));
  new Function(html.split("<script>")[1].split("</script>")[0]);
}
console.log("travel and page tests passed");

// Exercise the rendered controls through the Worker with an in-memory DOM.
import vm from "node:vm";
const env = { BASE_PATH: "/beacon", BEACON: { idFromName: x => x, get: () => b } };
const request = route => worker.fetch(new Request("https://example.org" + route), env);
const home = await (await request("/")).text();
const nodes = Object.fromEntries([...home.matchAll(/ id="(\w+)"/g)].map(m => [m[1], {}]));
const document = { getElementById: id => nodes[id], createElement: () => ({}), head: { appendChild() {} } };
vm.runInNewContext(home.split("<script>")[1].split("</script>")[0],
  { document, fetch: request, location: { pathname: "/" }, setInterval() {} });
await nodes.live.onclick();
assert.match(nodes.result.textContent, /Verified by the beacon/);
await nodes.prev.onclick();
assert.match(nodes.result.textContent, new RegExp("Block #" + start.height + " "));
await nodes.next.onclick();
nodes.utc.value = "2099-01-01T12:00";
await nodes.jump.onsubmit({ preventDefault() {} });
assert.match(nodes.result.textContent, /Projection/);
console.log("traveler controls passed");
