/* King Says · Temporal Beacon plugin
 * Adds a "Sign UTC Block" panel under the Launch Shift button.
 * Zero dependencies. Drop in with one tag:
 *   <script src="kingsays-temporal.js" data-api="https://temporal.finux.tech/beacon"></script>
 * Or call TemporalBeacon.init({ api: "..." }) yourself.
 *
 * Each device gets its own Ed25519 key, made by the browser and kept in IndexedDB.
 * The private key never leaves the device and cannot be exported.
 */
(function (g) {
  "use strict";
  const doc = g.document;
  const me = doc && doc.currentScript;
  const cfg = {
    api: (me && me.dataset.api) || "https://temporal.finux.tech/beacon",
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
  const api = (p, opt) => fetch(cfg.api.replace(/\/$/, "") + "/api" + p, opt).then(async (r) => {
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

  // ---------- core actions ----------
  async function latest() {
    return api("/latest");
  }

  // Sign a block and send the stamp.
  //   msg:   text to seal (the King Says intention, for example)
  //   quote: a block hash. Leave empty to sign the current block (proof of presence).
  //          A traveler from the future would put a hash from their own time here.
  async function stamp(msg, quote, extra) {
    if (!supported()) throw new Error("This browser can't make Ed25519 keys yet. Update the browser and try again.");
    const k = await deviceKey();
    if (!quote) {
      const b = await latest();
      if (!b.hash) throw new Error("The first block hasn't been sealed yet. Try again in a minute.");
      quote = b.hash;
    }
    const payload = { v: 1, alg: "Ed25519", pub: k.pub, quote: String(quote).trim().toLowerCase(), msg: String(msg || "").slice(0, 1024), client_utc: new Date().toISOString() };
    if (extra && extra.topic) payload.topic = String(extra.topic).trim().slice(0, 120);
    if (extra && extra.revises) payload.revises = String(extra.revises).trim().toLowerCase();
    const sig = b64u(await crypto.subtle.sign({ name: "Ed25519" }, k.privateKey, te.encode(canon(payload))));
    const res = await api("/stamp", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...payload, sig }) });
    res.verify_url = cfg.api.replace(/\/$/, "") + res.verify;
    remember(res);
    return res;
  }

  // Mandela log: "I remember this differently". Signs the current block.
  // To change an earlier entry, pass its id as revises; the old one stays.
  function mandela(topic, memory, revises) {
    if (!topic || !String(topic).trim()) return Promise.reject(new Error("Add what the memory is about."));
    return stamp(memory, "", { topic, revises });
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
      '<button data-k="btn" type="button">SIGN UTC BLOCK</button>' +
      '<div class="kst-status" data-k="status">Ready</div>' +
      '<details class="kst-m"><summary class="kst-label" style="cursor:pointer;margin-top:14px">Mandela log · I remember this differently</summary>' +
      '<input data-k="mtopic" placeholder="What is it about? (e.g. a logo, a movie line)" maxlength="120">' +
      '<input data-k="mmem" placeholder="How you remember it" maxlength="1024">' +
      '<button data-k="mbtn" type="button">SIGN MEMORY</button></details>';
    const q = (k) => box.querySelector('[data-k="' + k + '"]');
    ui = { box, block: q("block"), quote: q("quote"), btn: q("btn"), status: q("status"), mtopic: q("mtopic"), mmem: q("mmem"), mbtn: q("mbtn") };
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
    const el = doc.querySelector('textarea, input[placeholder*="shift" i]');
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
      const r = await stamp(msg, ui.quote.value);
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
      const r = await mandela(ui.mtopic.value, ui.mmem.value);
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

  g.TemporalBeacon = { init, stamp, latest, mandela, mandelaTopics, mandelaEntries, onTranscript, history, deviceKey, mount, config: cfg };
  if (doc && cfg.auto && me && me.dataset.api) init();
})(window);
