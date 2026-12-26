/* King Says · Temporal Beacon plugin
 * Adds a "Sign UTC Block" panel under the Launch Shift button.
 * Zero dependencies. Drop in with one tag:
 *   <script src="kingsays-temporal.js" data-api="https://temporal.finux.tech/beacon"></script>
 * Or call TemporalBeacon.init({ api: "..." }) yourself.
 *
 * Each device gets its own Ed25519 key, made by the browser and kept in IndexedDB.
 * The private key never leaves the device and cannot be exported.
 *
 * Optional, loaded only when used (from <api>/pq.js):
 *   - ML-DSA-87 signer key, the post-quantum key type FrostQore uses.
 *   - fOTR seal: the text is encrypted to the signer and up to 4 readers with
 *     ML-KEM-1024 + X25519 (the fOTR v2 key types and key derivation), and only a
 *     commitment goes public. The time proof stays checkable by anyone.
 */
(function (g) {
  "use strict";
  const doc = g.document;
  const me = doc && doc.currentScript;
  const cfg = {
    api: (me && me.dataset.api) || "https://temporal.finux.tech/beacon",
    apiKey: null, // a company key (tb_live_...) lifts the free signing limit. Never put it in a public page.
    auto: !(me && me.dataset.auto === "off"),
  };

  // ---------- small helpers ----------
  const te = new TextEncoder();
  const b64u = (bytes) => {
    let s = "";
    for (const b of new Uint8Array(bytes)) s += String.fromCharCode(b);
    return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  };
  const canon = (v) => {
    if (v === null || typeof v !== "object") return JSON.stringify(v);
    if (Array.isArray(v)) return "[" + v.map(canon).join(",") + "]";
    return "{" + Object.keys(v).sort().filter((k) => v[k] !== undefined)
      .map((k) => JSON.stringify(k) + ":" + canon(v[k])).join(",") + "}";
  };
  const api = (p, opt) => fetch(cfg.api.replace(/\/$/, "") + "/api" + p, cfg.apiKey ? { ...(opt || {}), headers: { ...((opt && opt.headers) || {}), authorization: "Bearer " + cfg.apiKey } } : opt).then(async (r) => {
    const j = await r.json().catch(() => ({}));
    if (!r.ok && !j.id) throw new Error(j.error || "HTTP " + r.status);
    return j;
  });

  // ---------- device key in IndexedDB ----------
  function idb() {
    return new Promise((res, rej) => {
      const r = indexedDB.open("kingsays-temporal", 1);
      r.onupgradeneeded = () => r.result.createObjectStore("keys");
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
  }
  async function idbGet(k) {
    const db = await idb();
    return new Promise((res) => {
      const q = db.transaction("keys").objectStore("keys").get(k);
      q.onsuccess = () => res(q.result);
      q.onerror = () => res(undefined);
    });
  }
  async function idbPut(k, v) {
    const db = await idb();
    return new Promise((res, rej) => {
      const t = db.transaction("keys", "readwrite");
      t.objectStore("keys").put(v, k);
      t.oncomplete = res;
      t.onerror = () => rej(t.error);
    });
  }
  let keyCache;
  async function deviceKey() {
    if (keyCache) return keyCache;
    let k = await idbGet("ed25519");
    if (!k) {
      const kp = await crypto.subtle.generateKey({ name: "Ed25519" }, false, ["sign", "verify"]);
      k = { privateKey: kp.privateKey, pub: b64u(await crypto.subtle.exportKey("raw", kp.publicKey)) };
      await idbPut("ed25519", k);
    }
    return (keyCache = k);
  }
  const supported = () => !!(g.crypto && crypto.subtle && g.indexedDB);

  // ---------- post-quantum parts (loaded on first use) ----------
  let pqP;
  const pq = () => pqP || (pqP = cfg.loadPq ? cfg.loadPq() : import(cfg.api.replace(/\/$/, "") + "/pq.js"));
  const rand = (n) => crypto.getRandomValues(new Uint8Array(n));
  const hex = (b) => [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
  const unb64u = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4)), (c) => c.charCodeAt(0));
  const cat = (...a) => { const o = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of a) { o.set(x, i); i += x.length; } return o; };
  const u32 = (n) => new Uint8Array([n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255]);
  const ZN = new Uint8Array(24);
  // fOTR v2 kdf: SHA3-256("FOTR2/" + label || len(part) || part ...)
  const kdf = (m, label, parts) => m.sha3_256(cat(te.encode("FOTR2/" + label), ...parts.flatMap((p) => [u32(p.length), p])));
  const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
  const MLDSA_CTX = te.encode("TEMPORAL_BEACON_STAMP_V1");

  // fOTR identity, same layout as crates/qoin-fotr: public = ML-KEM-1024 key || X25519 key.
  async function fotrId() {
    let id = await idbGet("fotr");
    if (!id) {
      const m = await pq();
      const kem = m.ml_kem1024.keygen();
      const x = m.x25519.utils.randomSecretKey();
      id = { ek: kem.publicKey, dk: kem.secretKey, x, xpub: m.x25519.getPublicKey(x) };
      await idbPut("fotr", id);
    }
    const m = await pq();
    return { ...id, pub: b64u(cat(id.ek, id.xpub)), fp: hex(kdf(m, "fingerprint", [id.ek, id.xpub]).slice(0, 16)) };
  }
  function parseFotrPub(m, s) {
    const b = unb64u(String(s).trim());
    if (b.length !== 1600) throw new Error("An fOTR ID is 1600 bytes (2134 characters).");
    const ek = b.slice(0, 1568), xpub = b.slice(1568);
    return { ek, xpub, fp: hex(kdf(m, "fingerprint", [ek, xpub]).slice(0, 16)) };
  }

  // Seal text so only the listed fOTR IDs can open it. One-shot (offline) use of the
  // fOTR v2 primitives: a fresh key per message, ML-KEM-1024 + X25519 hybrid wrap,
  // XChaCha20 with a SHA3 tag, and 256-byte padding to hide the length.
  async function sealText(text, readers) {
    const m = await pq();
    const me = await fotrId();
    const salt = hex(rand(32));
    const commit = hex(kdf(m, "commit", [Uint8Array.from(salt.match(/../g), (h) => parseInt(h, 16)), te.encode(text)]));
    const inner = te.encode(JSON.stringify({ text, salt }));
    const body = new Uint8Array(Math.ceil((inner.length + 4) / 256) * 256);
    body.set(u32(inner.length)); body.set(inner, 4);
    if (body.length > 4096) throw new Error("Sealed text is too long.");
    const cek = rand(32);
    const enc = kdf(m, "enc", [cek]), mac = kdf(m, "mac", [cek]);
    const bodyCt = m.xchacha20(enc, ZN, body);
    const list = [{ ek: me.ek, xpub: me.xpub, fp: me.fp }];
    for (const r of readers || []) {
      const p = parseFotrPub(m, r);
      if (!list.some((q) => q.fp === p.fp)) list.push(p);
    }
    if (list.length > 5) throw new Error("A seal can have you and up to 4 readers.");
    const to = [], head = [];
    for (const r of list) {
      const { cipherText, sharedSecret } = m.ml_kem1024.encapsulate(r.ek);
      const e = m.x25519.utils.randomSecretKey(), epub = m.x25519.getPublicKey(e);
      const xs = m.x25519.getSharedSecret(e, r.xpub);
      const kek = kdf(m, "seal-wrap", [sharedSecret, xs, cipherText, epub, cat(r.ek, r.xpub)]);
      const wrap = m.xchacha20(kek, ZN, cek);
      head.push(cipherText, epub, wrap);
      to.push({ fp: r.fp, ct: b64u(cipherText), eph: b64u(epub), wrap: b64u(wrap) });
    }
    const tag = hex(kdf(m, "tag", [mac, cat(...head), bodyCt]));
    return { sealed: { v: "fOTR-seal-1", to, body: b64u(bodyCt), tag }, commit, salt };
  }

  // Open a seal addressed to this device. Returns { text, salt } or throws.
  async function openSealed(sealed) {
    const m = await pq();
    const me = await fotrId();
    const head = sealed.to.flatMap((r) => [unb64u(r.ct), unb64u(r.eph), unb64u(r.wrap)]);
    const bodyCt = unb64u(sealed.body);
    for (const r of sealed.to) {
      if (r.fp !== me.fp) continue;
      const ct = unb64u(r.ct), epub = unb64u(r.eph);
      const ss = m.ml_kem1024.decapsulate(ct, me.dk);
      const xs = m.x25519.getSharedSecret(me.x, epub);
      const kek = kdf(m, "seal-wrap", [ss, xs, ct, epub, cat(me.ek, me.xpub)]);
      const cek = m.xchacha20(kek, ZN, unb64u(r.wrap));
      const mac = kdf(m, "mac", [cek]);
      if (hex(kdf(m, "tag", [mac, cat(...head), bodyCt])) !== sealed.tag) continue;
      const body = m.xchacha20(kdf(m, "enc", [cek]), ZN, bodyCt);
      const n = (body[0] << 24 | body[1] << 16 | body[2] << 8 | body[3]) >>> 0;
      return JSON.parse(new TextDecoder().decode(body.slice(4, 4 + n)));
    }
    throw new Error("This seal isn't addressed to this device.");
  }

  // ML-DSA-87 signer key (FrostQore's key type). Kept in IndexedDB on this device.
  async function mldsaKey() {
    let k = await idbGet("mldsa87");
    if (!k) {
      const m = await pq();
      const kp = m.ml_dsa87.keygen();
      k = { sk: kp.secretKey, pk: kp.publicKey };
      await idbPut("mldsa87", k);
    }
    return { ...k, pub: b64u(k.pk) };
  }

  // Sign bytes with this device's key for the given alg. Returns { pub, sig }.
  async function signAs(alg, message) {
    if (alg === "ML-DSA-87") {
      const m = await pq();
      const k = await mldsaKey();
      return { pub: k.pub, sig: b64u(m.ml_dsa87.sign(te.encode(message), k.sk, { context: MLDSA_CTX })) };
    }
    const k = await deviceKey();
    return { pub: k.pub, sig: b64u(await crypto.subtle.sign({ name: "Ed25519" }, k.privateKey, te.encode(message))) };
  }
  async function myPub(alg) {
    return alg === "ML-DSA-87" ? (await mldsaKey()).pub : (await deviceKey()).pub;
  }

  // ---------- core actions ----------
  async function latest() {
    return api("/latest");
  }

  // Sign a block and send the stamp.
  //   msg:   text to seal (the King Says intention, for example)
  //   quote: a block hash. Leave empty to sign the current block (proof of presence).
  //          A traveler from the future would put a hash from their own time here.
  //   extra: { topic, revises, target, seal: true, readers: [fOTR IDs], alg: "Ed25519" | "ML-DSA-87" }
  //          revises: id of your own earlier stamp. Makes a new signed edit; the original stays.
  //          target:  the time you mean, as ISO UTC (picked on a calendar). A claim, not proof.
  async function stamp(msg, quote, extra) {
    extra = extra || {};
    if (!supported()) throw new Error("This browser can't make Ed25519 keys yet. Update the browser and try again.");
    const alg = extra.alg || cfg.alg || "Ed25519";
    if (!quote) {
      const b = await latest();
      if (!b.hash) throw new Error("The first block hasn't been sealed yet. Try again in a minute.");
      quote = b.hash;
    }
    const text = String(msg || "").slice(0, 1024);
    const payload = { v: 1, alg, pub: await myPub(alg), quote: String(quote).trim().toLowerCase(), msg: text, client_utc: new Date().toISOString() };
    if (extra.topic) payload.topic = String(extra.topic).trim().slice(0, 120);
    if (extra.revises) payload.revises = String(extra.revises).trim().toLowerCase();
    if (extra.target) payload.target = toTarget(extra.target);
    if (extra.seal) {
      const s = await sealText(text, extra.readers);
      payload.msg = "";
      payload.sealed = s.sealed;
      payload.commit = s.commit;
    }
    const { sig } = await signAs(alg, canon(payload));
    const res = await api("/stamp", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...payload, sig }) });
    res.verify_url = cfg.api.replace(/\/$/, "") + res.verify;
    remember(res);
    return res;
  }

  // Mandela log: "I remember this differently". Signs the current block.
  // To change an earlier entry, pass its id as revises; the old one stays.
  function mandela(topic, memory, revises, opts) {
    if (!topic || !String(topic).trim()) return Promise.reject(new Error("Add what the memory is about."));
    return stamp(memory, "", { ...(opts || {}), topic, revises });
  }

  // Reveal the text of one of your sealed stamps. Anyone can then check it against
  // the commitment that was public from the start.
  async function reveal(id) {
    const r = await api("/stamp/" + id);
    const p = r.stamp.payload;
    if (!p.sealed) throw new Error("That stamp isn't sealed.");
    if (p.pub !== (await myPub(p.alg))) throw new Error("Only the device that signed it can reveal it.");
    const { text, salt } = await openSealed(p.sealed);
    const rv = { id, salt, text };
    const { sig } = await signAs(p.alg, canon({ v: 1, reveal: id, salt, text }));
    return api("/reveal", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...rv, sig }) });
  }
  // Normalize a calendar pick (Date, ISO string, or "YYYY-MM-DDTHH:MM" read as UTC) to ISO UTC.
  function toTarget(t) {
    if (t instanceof Date) return t.toISOString().slice(0, 19) + "Z";
    t = String(t).trim();
    if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(t)) t += "Z";
    if (/^\d{4}-\d{2}-\d{2}$/.test(t)) t += "T00:00Z";
    return t;
  }

  // This device's own entries (both key types), newest first, each with its text opened
  // when it was sealed to this device. Used by the portal calendar.
  // Returns { traveler, entries }. traveler is true when one of this device's keys has a stamp
  // rated "Submitted before this block existed": only such keys can edit time.
  async function myEntries(alg) {
    const algs = alg ? [alg] : ["Ed25519", "ML-DSA-87"];
    const out = [];
    let traveler = false;
    for (const a of algs) {
      if (a === "ML-DSA-87" && !(await idbGet("mldsa87"))) continue;
      const r = await api("/signer/" + (await myPub(a)));
      if (r.traveler) traveler = true;
      for (const e of r.entries) {
        e.alg = a;
        e.text = e.msg;
        if (e.sealed) { try { e.text = (await openSealed(e.sealed)).text; } catch { e.text = null; } }
        out.push(e);
      }
    }
    return { traveler, entries: out.sort((x, y) => (x.arrival < y.arrival ? 1 : -1)) };
  }

  const mandelaTopics = () => api("/mandela/topics");
  const mandelaEntries = (slug) => api("/mandela/" + slug);

  function remember(res) {
    try {
      const list = JSON.parse(localStorage.getItem("kst-stamps") || "[]");
      list.unshift({ id: res.id, arrival: res.arrival, url: res.verify_url });
      localStorage.setItem("kst-stamps", JSON.stringify(list.slice(0, 50)));
    } catch { /* storage full or blocked */ }
  }
  const history = () => { try { return JSON.parse(localStorage.getItem("kst-stamps") || "[]"); } catch { return []; } };

  // Voice hook for King Says: call onTranscript(text) with each final transcript.
  // "stamp <words>", "sign block <words>" or "I am here" signs the current block.
  function onTranscript(text) {
    const m = String(text).match(/^\s*(?:king says[, ]+)?(stamp|sign (?:the )?block|i am here)\b[\s,:]*(.*)$/i);
    if (!m) return false;
    run(m[2] || m[1]);
    return true;
  }

  // ---------- UI panel, styled to match the Time Machine page ----------
  const CSS = `
.kst{margin-top:18px;padding-top:16px;border-top:1px solid #2e2e36;font-family:inherit;color:#ececf1}
.kst-label{font-size:.78rem;letter-spacing:.08em;text-transform:uppercase;color:#9a9aa6;margin:0 0 8px}
.kst-block{font-family:ui-monospace,Menlo,Consolas,monospace;font-size:.82rem;color:#c9c9d3;word-break:break-all;margin-bottom:10px}
.kst input{width:100%;box-sizing:border-box;background:#000;color:#ececf1;border:1px solid #2e2e36;border-radius:16px;padding:14px 16px;font:inherit;margin-bottom:10px}
.kst button{width:100%;border:0;border-radius:999px;padding:16px;font-weight:700;font-size:1.05rem;letter-spacing:.02em;cursor:pointer;color:#fff;background:#3b2a6b;border:1px solid #7c3aed}
.kst button:disabled{opacity:.6}
.kst .kst-check{display:flex;gap:10px;align-items:center;font-size:.9rem;color:#9a9aa6;margin:0 0 10px}
.kst .kst-check input{width:20px;height:20px;margin:0;padding:0;flex:0 0 auto}
.kst-status{font-family:ui-monospace,Menlo,monospace;color:#34d399;margin-top:10px;word-break:break-word}
.kst-status a{color:#a78bfa}
.kst-m summary{list-style:none}.kst-m summary::-webkit-details-marker{display:none}
.kst-slip{color:#fbbf24}.kst-err{color:#f87171}`;

  let ui;
  function mount(target) {
    if (ui || !doc) return ui;
    const style = doc.createElement("style");
    style.textContent = CSS;
    doc.head.appendChild(style);
    const box = doc.createElement("div");
    box.className = "kst";
    box.innerHTML =
      '<div class="kst-label">UTC Block</div>' +
      '<div class="kst-block" data-k="block">connecting…</div>' +
      '<input data-k="quote" placeholder="Block hash from your time (leave empty for now)" autocomplete="off" spellcheck="false">' +
      '<label class="kst-check"><input data-k="seal" type="checkbox"> Encrypt with fOTR (only you can read it; the time stays public)</label>' +
      '<button data-k="btn" type="button">SIGN UTC BLOCK</button>' +
      '<div class="kst-status" data-k="status">Ready</div>' +
      '<details class="kst-m"><summary class="kst-label" style="cursor:pointer;margin-top:14px">Mandela log · I remember this differently</summary>' +
      '<input data-k="mtopic" placeholder="What is it about? (e.g. a logo, a movie line)" maxlength="120">' +
      '<input data-k="mmem" placeholder="How you remember it" maxlength="1024">' +
      '<button data-k="mbtn" type="button">SIGN MEMORY</button></details>';
    const q = (k) => box.querySelector('[data-k="' + k + '"]');
    ui = { box, block: q("block"), quote: q("quote"), seal: q("seal"), btn: q("btn"), status: q("status"), mtopic: q("mtopic"), mmem: q("mmem"), mbtn: q("mbtn") };
    ui.btn.onclick = () => run();
    ui.mbtn.onclick = () => runMandela();
    const place = target || findLaunch();
    if (place && place.parentNode) place.parentNode.insertBefore(box, place.nextSibling);
    else doc.body.appendChild(box);
    refresh();
    setInterval(refresh, 15000);
    return ui;
  }

  // Finds the "Launch Shift" button on the Time Machine page.
  function findLaunch() {
    return [...doc.querySelectorAll("button,a,[role=button]")].find((el) => /launch\s*shift/i.test(el.textContent)) || null;
  }
  // Uses the "Your intention" box as the message when there is one.
  function intention() {
    const el = doc.getElementById("intention") || doc.querySelector('textarea, input[placeholder*="shift" i]');
    return el && el !== (ui && ui.quote) ? el.value : "";
  }

  async function refresh() {
    if (!ui) return;
    try {
      const b = await latest();
      ui.block.textContent = b.hash ? "#" + b.height + " · " + b.hash.slice(0, 16) + "… · " + b.to : "Genesis · first block at the next UTC minute";
    } catch {
      ui.block.textContent = "offline";
    }
  }

  async function run(spoken) {
    if (!ui) mount();
    if (!ui) return stamp(spoken || "", ""); // no page to draw on
    const msg = spoken || intention();
    ui.btn.disabled = true;
    ui.status.className = "kst-status";
    ui.status.textContent = "Signing…";
    try {
      const r = await stamp(msg, ui.quote.value, { seal: ui.seal.checked });
      const v = r.verdict || {};
      ui.status.className = "kst-status" + (v.status === "time_slip" ? " kst-slip" : "");
      ui.status.innerHTML = "";
      ui.status.append(doc.createTextNode((v.title || "Stamped") + " · " + r.arrival + " "));
      const a = doc.createElement("a");
      a.href = r.verify_url; a.target = "_blank"; a.rel = "noopener"; a.textContent = "Verify";
      ui.status.append(a);
      g.dispatchEvent(new CustomEvent("temporal:stamped", { detail: r }));
    } catch (e) {
      ui.status.className = "kst-status kst-err";
      ui.status.textContent = e.message;
    } finally {
      ui.btn.disabled = false;
    }
  }

  async function runMandela() {
    ui.mbtn.disabled = true;
    ui.status.className = "kst-status";
    ui.status.textContent = "Signing memory…";
    try {
      const r = await mandela(ui.mtopic.value, ui.mmem.value, undefined, { seal: ui.seal.checked });
      ui.status.innerHTML = "";
      ui.status.append(doc.createTextNode("Memory recorded · " + r.arrival + " "));
      const a = doc.createElement("a");
      a.href = r.verify_url; a.target = "_blank"; a.rel = "noopener"; a.textContent = "Verify";
      ui.status.append(a);
      ui.mmem.value = "";
    } catch (e) {
      ui.status.className = "kst-status kst-err";
      ui.status.textContent = e.message;
    } finally {
      ui.mbtn.disabled = false;
    }
  }

  function init(opts) {
    Object.assign(cfg, opts || {});
    if (doc.readyState === "loading") doc.addEventListener("DOMContentLoaded", () => mount(cfg.target));
    else mount(cfg.target);
  }

  g.TemporalBeacon = {
    init, stamp, latest, mandela, mandelaTopics, mandelaEntries, onTranscript, history, deviceKey, mount, config: cfg,
    fotrId, sealText, openSealed, reveal, mldsaKey, myPub, myEntries, toTarget,
  };
  if (doc && cfg.auto && me && me.dataset.api) init();
})(window);
