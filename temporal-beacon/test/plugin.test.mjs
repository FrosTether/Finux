import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const root = new URL("..", import.meta.url).pathname.replace(/\/$/, "");
const { Beacon } = await import(root + "/worker/src/index.js");
class MemStore { constructor(){this.m=new Map()} async get(k){if(Array.isArray(k))return new Map(k.filter(x=>this.m.has(x)).map(x=>[x,structuredClone(this.m.get(x))]));return structuredClone(this.m.get(k))} async put(k,v){ if(typeof k==="object") for(const[a,b] of Object.entries(k)) this.m.set(a,structuredClone(b)); else this.m.set(k,structuredClone(v)) } async list({prefix="",limit=Infinity}={}){const ks=[...this.m.keys()].filter(k=>k.startsWith(prefix)).sort().slice(0,limit);return new Map(ks.map(k=>[k,this.m.get(k)]))} }
let clock = Date.parse("2026-12-26T20:00:10Z");
const b = new Beacon({ storage: new MemStore() }, {}); b.now = () => clock;
await b.fetch(new Request("https://x/tick")); clock += 61000; await b.fetch(new Request("https://x/tick"));
// fake IndexedDB that keeps CryptoKeys in memory
const mem = new Map();
globalThis.indexedDB = { open(){ const req={}; const db={ transaction(){ const t={ objectStore(){ return { get(k){ const q={}; setTimeout(()=>{q.result=mem.get(k); q.onsuccess&&q.onsuccess()}); return q; }, put(v,k){ mem.set(k,v); setTimeout(()=>t.oncomplete&&t.oncomplete()); } } } }; return t; } }; setTimeout(()=>{req.result=db; req.onsuccess()}); return req; } };
globalThis.localStorage = { s:{}, getItem(k){return this.s[k]??null}, setItem(k,v){this.s[k]=v} };
globalThis.fetch = (url, opt={}) => { const u = new URL(url); u.pathname = u.pathname.replace(/^\/beacon/, ""); return b.fetch(new Request(u, opt)); };
globalThis.window = globalThis;
new Function(readFileSync(root + "/plugin/kingsays-temporal.js", "utf8"))();
const T = globalThis.TemporalBeacon; T.config.api = "https://example.test/beacon";
const r = await T.stamp("plugin hello");
assert.equal(r.verdict.status, "present_pending"); assert.match(r.verify_url, /\/beacon\/v\/[0-9a-f]{64}$/);
const m = await T.mandela("Pikachu tail", "It had a black tip");
const m2 = await T.mandela("Pikachu tail", "No black tip after all", m.id);
const log = await T.mandelaEntries("pikachu-tail");
assert.equal(log.entries.length, 2); assert.deepEqual(log.entries[0].revised_by, [m2.id]);
assert.equal(T.onTranscript("king says stamp drive thru open"), true); // ui-less run path mounts nothing in node
console.log("plugin tests passed");

// ---- fOTR seal, ML-DSA-87 signer, reveal ----
T.config.loadPq = () => import(root + "/worker/src/pq.js");
const me = await T.fotrId();
assert.match(me.fp, /^[0-9a-f]{32}$/);
assert.equal(me.pub.length, 2134);
// A sealed Mandela entry: text stays off the beacon, commitment is public.
const sealed = await T.mandela("Fruit of the Loom logo", "There was a cornucopia", undefined, { seal: true });
const rec = (await (await fetch("https://example.test/beacon/api/stamp/" + sealed.id)).json());
assert.equal(rec.stamp.payload.msg, "");
assert.ok(rec.stamp.payload.sealed && rec.stamp.payload.commit);
assert.ok(!JSON.stringify(rec).includes("cornucopia"), "plaintext must not reach the beacon");
const opened = await T.openSealed(rec.stamp.payload.sealed);
assert.equal(opened.text, "There was a cornucopia");
let mlog = await T.mandelaEntries("fruit-of-the-loom-logo");
assert.equal(mlog.entries[0].memory, null);
assert.equal(mlog.entries[0].sealed, true);
// Reveal: only the signer, once, and it must match the commitment.
await T.reveal(sealed.id);
mlog = await T.mandelaEntries("fruit-of-the-loom-logo");
assert.equal(mlog.entries[0].memory, "There was a cornucopia");
await assert.rejects(T.reveal(sealed.id), /already revealed/);
// ML-DSA-87 signer, sealed to a reader.

const pqm = await T.config.loadPq();
const rk = pqm.ml_kem1024.keygen(), rx = pqm.x25519.utils.randomSecretKey();
const readerPub = Buffer.from(new Uint8Array([...rk.publicKey, ...pqm.x25519.getPublicKey(rx)])).toString("base64url");
const pqStamp = await T.stamp("signed with a FrostQore-type key", "", { alg: "ML-DSA-87", seal: true, readers: [readerPub] });
const pqRec = (await (await fetch("https://example.test/beacon/api/stamp/" + pqStamp.id)).json());
assert.equal(pqRec.stamp.payload.alg, "ML-DSA-87");
assert.equal(pqRec.stamp.payload.sealed.to.length, 2);
assert.equal(pqRec.verdict.status, "present_pending");
// The reader can open it with their own fOTR identity.
const mine = mem.get("fotr");
mem.set("fotr", { ek: rk.publicKey, dk: rk.secretKey, x: rx, xpub: pqm.x25519.getPublicKey(rx) });
assert.equal((await T.openSealed(pqRec.stamp.payload.sealed)).text, "signed with a FrostQore-type key");
mem.set("fotr", mine);
// Tampering with the sealed body changes the signed payload, so the beacon refuses it.
const forged = { ...pqRec.stamp.payload, sig: pqRec.stamp.sig, commit: "00".repeat(32) };
const fr = await fetch("https://example.test/beacon/api/stamp", { method: "POST", body: JSON.stringify(forged) });
assert.equal(fr.status, 400);
console.log("fOTR seal, ML-DSA-87 and reveal tests passed");

// ---- Calendar: target time, my entries, edits only for proven travelers ----
clock += 3600e3;
const aimed = await T.stamp("[Passenger · Present] meet at noon", "", { target: "2031-01-02T12:00", seal: true });
let my = await T.myEntries();
assert.equal(my.traveler, false);
const got = my.entries.find((e) => e.id === aimed.id);
assert.equal(got.target, "2031-01-02T12:00Z");
assert.equal(got.text, "[Passenger · Present] meet at noon"); // sealed, opened on this device
await assert.rejects(T.stamp("changed", "", { revises: aimed.id }), /only proven time travelers/);
const day = await (await fetch("https://example.test/beacon/api/day/2031-01-02")).json();
assert.deepEqual(day.entries.map((e) => e.id), [aimed.id]);
assert.equal(day.entries[0].sealed, true);
console.log("calendar plugin tests passed");
