import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const root = new URL("..", import.meta.url).pathname.replace(/\/$/, "");
const { Beacon } = await import(root + "/worker/src/index.js");
class MemStore { constructor(){this.m=new Map()} async get(k){return structuredClone(this.m.get(k))} async put(k,v){ if(typeof k==="object") for(const[a,b] of Object.entries(k)) this.m.set(a,structuredClone(b)); else this.m.set(k,structuredClone(v)) } async list({prefix="",limit=Infinity}={}){const ks=[...this.m.keys()].filter(k=>k.startsWith(prefix)).sort().slice(0,limit);return new Map(ks.map(k=>[k,this.m.get(k)]))} }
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
