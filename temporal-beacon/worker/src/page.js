// Public verify page, served at / and /v/:stampId. No external assets.
export const PAGE = (memory, base) => `<!doctype html>
<html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${memory ? "Mandela log" : "Temporal Beacon"} · Finux</title>
<style>
:root{--bg:#0b0b10;--panel:#17171c;--line:#2e2e36;--text:#ececf1;--muted:#9a9aa6;--purple:#7c3aed;--green:#34d399;--amber:#fbbf24;--red:#f87171}
*{box-sizing:border-box}body{margin:0;background:radial-gradient(ellipse at top,#16162a,var(--bg) 60%);color:var(--text);font:16px/1.5 system-ui,-apple-system,Roboto,sans-serif;min-height:100vh}
main{max-width:720px;margin:0 auto;padding:28px 18px 60px}
h1{font-size:2.4rem;margin:.2em 0 0;letter-spacing:-.02em}.sub{color:var(--muted);margin:.2em 0 1.4em}
.card{background:var(--panel);border:1px solid var(--line);border-radius:22px;padding:20px;margin:16px 0}
.label{font-size:.78rem;letter-spacing:.08em;text-transform:uppercase;color:var(--muted);margin-bottom:8px}
.mono{font-family:ui-monospace,Menlo,Consolas,monospace;word-break:break-all;font-size:.88rem}
.big{font-size:2rem;font-weight:700}.row{display:flex;gap:10px;flex-wrap:wrap}
input{flex:1;min-width:0;background:#000;color:var(--text);border:1px solid var(--line);border-radius:14px;padding:14px;font:inherit}
button{background:var(--purple);color:#fff;border:0;border-radius:14px;padding:14px 20px;font-weight:700;font-size:1rem;cursor:pointer}
.status{font-family:ui-monospace,Menlo,monospace;color:var(--green)}
.v-time_slip{color:var(--amber)}.v-awaiting{color:var(--muted)}.v-present,.v-present_pending{color:var(--green)}.err{color:var(--red)}
details{margin-top:10px}summary{cursor:pointer;color:var(--muted)}pre{white-space:pre-wrap;word-break:break-all;font-size:.8rem;color:#c9c9d3}
.note{color:var(--muted);font-size:.9rem}

nav{display:flex;gap:18px;flex-wrap:wrap;margin-bottom:32px}
a{color:#65e9fa;text-underline-offset:4px}
h2{font-size:1.3rem;margin:0}
form{margin:12px 0}input{color-scheme:dark}
button:disabled{opacity:.45;cursor:default}
#prev,#next,#live{background:#262936;padding:10px 14px}
#signal{background:repeating-radial-gradient(circle at 92% 15%,transparent 0 14px,#52f5ff19 15px 16px),linear-gradient(115deg,#101823,#113443);border-color:#245561}
#h{font:600 2.6rem monospace;color:#80f4ff}
.status{overflow-wrap:anywhere;font-size:.88rem}
@media(max-width:480px){form input{flex-basis:100%}form button{width:100%}nav{gap:12px}}

</style></head><body><main>

<nav><a href="/">Beacon</a><a href="${base}/verify#verify">Verifier</a><a href="/portal">Calendar</a><a href="/mandela">Mandela log</a></nav>
<div class="label">Finux / UTC</div>
<h1>${memory ? "Mandela log" : "Temporal Beacon"}</h1>
<p class="sub">${memory ? "Record a memory and revisit signed revisions." : "A signed record of each UTC minute. Explore the timeline or verify a stamp."}</p>

<section class="card" id="signal">
  <div class="label">Current UTC block</div>
  <div class="big" id="h">…</div>
  <div class="mono" id="hash"></div>
  <div class="status" id="st">connecting</div>
</section>
${memory ? `` : `
<section class="card">
  <h2>Virtual time traveler</h2>
  <p class="note">Choose a UTC minute or enter a block height. Future dates show the time difference only.</p>
  <form class="row" id="jump">
    <input type="datetime-local" aria-label="Destination in UTC" id="utc" required>
    <button>Travel</button>
  </form>
  <form class="row" id="find">
    <input id="height" aria-label="Block height" inputmode="numeric" pattern="[0-9]+" placeholder="Block height" required>
    <button>Verify block</button>
  </form>
  <div class="row"><button id="prev" disabled>Previous</button><button id="live">Latest</button><button id="next" disabled>Next</button></div>
  <pre id="result" aria-live="polite"></pre>
  <a id="raw" href="${base}/api/v1/travel">View API response ↗</a>
</section>`}

<section class="card" id="verify">
  <div class="label">Check a stamp</div>
  <div class="row"><input id="q" placeholder="Paste a stamp id (64 hex characters)"><button id="go">Verify</button></div>
  <div id="out" style="margin-top:14px"></div>
</section>

<section class="card">
  <div class="label">How you sign</div>
  <div class="row" style="margin-bottom:10px">
    <select id="alg" style="flex:1;min-width:0;background:#000;color:var(--text);border:1px solid var(--line);border-radius:14px;padding:14px;font:inherit">
      <option value="Ed25519">Plain key (Ed25519), no account needed</option>
      <option value="ML-DSA-87">FrostQore key (ML-DSA-87, post-quantum)</option>
    </select>
  </div>
  <label class="note" style="display:flex;gap:10px;align-items:center;margin-bottom:10px"><input id="seal" type="checkbox" style="flex:0 0 auto;width:20px;height:20px;padding:0;margin:0"> Encrypt with fOTR: only you and your readers can read the text. The time proof stays public.</label>
  <textarea id="readers" rows="2" placeholder="Readers' fOTR IDs, one per line (optional, up to 4)" style="width:100%;background:#000;color:var(--text);border:1px solid var(--line);border-radius:14px;padding:14px;font:inherit;display:none"></textarea>
  <div class="note" id="myid" style="margin-top:8px"></div>
</section>

${memory ? `<section class="card">
  <div class="label">Mandela log</div>
  <p class="note">Signed "I remember this differently" entries, each tied to a UTC block. Append-only: a changed memory is a new signed entry linked to the old one.</p>
  <input id="mtopic" maxlength="120" placeholder="What is it about? (a logo, a movie line…)" style="width:100%;margin-bottom:10px">
  <input id="mmem" maxlength="1024" placeholder="How you remember it" style="width:100%;margin-bottom:10px">
  <input id="mrev" type="hidden">
  <div id="mrevnote" class="note" style="display:none;margin-bottom:10px"></div>
  <button id="mbtn" style="width:100%">Sign my memory</button>
  <div id="mout" class="status" style="margin-top:10px"></div>
  <div class="label" style="margin-top:18px">Topics</div>
  <div id="topics" class="note">loading…</div>
  <div id="entries" style="margin-top:12px"></div>
</section>` : `<section class="card">
  <div class="label">Sign a UTC block</div>
  <input id="smsg" maxlength="1024" placeholder="Message to seal (optional)" style="width:100%;margin-bottom:10px">
  <input id="squote" placeholder="Block hash from your time (leave empty for now)" autocomplete="off" spellcheck="false" style="width:100%;margin-bottom:10px">
  <button id="sbtn" style="width:100%">Sign current block</button>
  <div id="sout" class="status" style="margin-top:10px"></div>
</section>
`}

<section class="card note">
  <div class="label">What this proves</div>
  <p><b>Present:</b> the signer quoted a block that already existed, so their message was signed after that block was sealed and before the witness received it.</p>
  <p><b>Submitted before this block existed:</b> the signer quoted a block whose hash depends on the very block that holds their stamp. That hash could not be known when the stamp arrived, so it is evidence of knowing the future, or of a dishonest witness. Hourly Bitcoin anchors and public drand randomness make the second much harder.</p>
  <p><b>Awaiting:</b> the quoted block does not exist yet. A traveler from the future can quote a block hash from their time; if that block is ever produced, the stamp turns into a time-slip proof.</p>
  <p><b>Encrypted (fOTR):</b> the text is sealed with ML-KEM-1024 and X25519 so only the signer and named readers can read it. The beacon only sees a commitment. The signer can reveal it later, and anyone can check the reveal matches.</p>
  <p><b>Check it yourself:</b> anyone can verify a stamp's time with no account. Run <span class="mono">node verify.mjs &lt;stamp id&gt;</span> from the open source repo; it recomputes every hash and signature.</p>
${memory ? `  <p><b>Mandela log:</b> shows what people recorded and when. It does not show which memory is right, and it does not change the past.</p>` : ``}
  <p>This page detects and records proofs. It does not make time travel possible.</p>
</section>
</main>
<script>
const base = ${JSON.stringify(base)};
const api = (p) => fetch(base + "/api" + p).then(r => r.json());
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"]/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
async function tick(){
  try{
    const b = await api("/latest");
    if (b.height < 0){ $("h").textContent = "Genesis"; $("st").textContent = "first block seals at the next UTC minute"; return; }
    $("h").textContent = "#" + b.height;
    $("hash").textContent = b.hash;
    $("st").textContent = "sealed " + b.sealed_at + " · " + b.stamps_count + " stamps" + (b.drand ? " · drand " + b.drand.round : "");
  }catch(e){ $("st").textContent = "offline"; }
}
async function check(id){
  id = id.trim().toLowerCase();
  if(!/^[0-9a-f]{64}$/.test(id)){ $("out").innerHTML = '<span class="err">That is not a stamp id.</span>'; return; }
  history.replaceState(null, "", base + "/v/" + id);
  const r = await api("/stamp/" + id);
  if (r.error){ $("out").innerHTML = '<span class="err">' + esc(r.error) + '</span>'; return; }
  const v = r.verdict, s = r.stamp;
  $("out").innerHTML =
    '<div class="big v-' + v.status + '" style="font-size:1.3rem">' + esc(v.title) + '</div>' +
    '<p>' + esc(v.detail) + '</p>' +
    (s.payload.sealed
      ? '<div class="label">Message</div><p>' + (r.reveal ? esc(r.reveal.text) + ' <span class="note">(revealed ' + esc(r.reveal.at) + ')</span>' : '<span class="note">Sealed with fOTR for ' + s.payload.sealed.to.length + ' reader(s).</span>') + '</p>' +
        '<div id="sealedbox"></div>' +
        '<div class="row" style="margin-bottom:10px"><button id="openbtn" type="button">Open on this device</button>' + (r.reveal ? '' : '<button id="revealbtn" type="button" style="background:#3b2a6b;border:1px solid var(--purple)">Reveal publicly</button>') + '</div>'
      : '<div class="label">Message</div><p>' + esc(s.payload.msg || "(empty)") + '</p>') +
    (s.payload.target ? '<div class="label">Aimed at</div><p>' + esc(s.payload.target.replace("T", " ").replace(/:00Z$|Z$/, "")) + ' UTC <span class="note">(picked by the signer on a calendar, not proof)</span></p>' : '') +
    (s.payload.revises ? '<div class="label">Edit of</div><p><a style="color:#a78bfa" href="' + base + '/v/' + esc(s.payload.revises) + '">' + esc(s.payload.revises.slice(0, 16)) + '…</a> <span class="note">(the original stays on record)</span></p>' : '') +
    (r.revised_by && r.revised_by.length ? '<div class="label">Edited since</div><p>' + r.revised_by.map(x => '<a style="color:#a78bfa" href="' + base + '/v/' + esc(x) + '">' + esc(x.slice(0, 16)) + '…</a>').join(" · ") + '</p>' : '') +
    '<div class="label">Signed with</div><p class="note">' + esc(s.payload.alg) + (r.signer_name ? ' · traveler name "' + esc(r.signer_name) + '" (chosen by the key holder, not proof of identity)' : '') + '</p>' +
    '<div class="label">Signer key</div><div class="mono">' + esc(s.payload.pub) + '</div>' +
    '<details><summary>Raw proof</summary><pre>' + esc(JSON.stringify(r, null, 2)) + '</pre></details>';
  if (s.payload.sealed) {
    $("openbtn").onclick = async () => {
      try { await ready; const o = await TemporalBeacon.openSealed(s.payload.sealed); $("sealedbox").innerHTML = '<p>' + esc(o.text) + ' <span class="note">(only on your screen)</span></p>'; }
      catch (e) { $("sealedbox").innerHTML = '<p class="err">' + esc(e.message) + '</p>'; }
    };
    if ($("revealbtn")) $("revealbtn").onclick = async () => {
      if (!confirm("Reveal this text to everyone? This can't be undone.")) return;
      try { await ready; await TemporalBeacon.reveal(id); check(id); }
      catch (e) { $("sealedbox").innerHTML = '<p class="err">' + esc(e.message) + '</p>'; }
    };
  }
}
${memory ? `async function topics(){
  try{
    const r = await api("/mandela/topics");
    if (!r.topics || !r.topics.length){ $("topics").textContent = "No entries yet."; return; }
    $("topics").innerHTML = r.topics.map(t => '<a href="#" data-slug="' + esc(t.slug) + '" style="color:#a78bfa;margin-right:14px">' + esc(t.topic) + ' (' + t.count + ')</a>').join("");
    $("topics").querySelectorAll("a").forEach(a => a.onclick = (e) => { e.preventDefault(); entries(a.dataset.slug); });
  }catch(e){ $("topics").textContent = "offline"; }
}
async function entries(slug){
  const r = await api("/mandela/" + slug);
  if (r.error){ $("entries").innerHTML = '<span class="err">' + esc(r.error) + '</span>'; return; }
  $("entries").innerHTML = '<div class="label">' + esc(r.topic.topic) + '</div>' + r.entries.map(e =>
    '<div style="border-top:1px solid var(--line);padding:10px 0">' +
    '<div>' + (e.sealed && !e.revealed ? '<span class="note">Sealed with fOTR · ' + e.readers.length + ' reader(s)</span>' : esc(e.memory || "(empty)")) + '</div>' +
    '<div class="mono" style="color:var(--muted)">' + esc(e.arrival) + ' · block ' + (e.block_height ?? "pending") + ' · key ' + esc(e.signer.slice(0,10)) + '…' +
    (e.revises ? ' · revises ' + esc(e.revises.slice(0,10)) + '…' : '') + (e.revised_by.length ? ' · later revised' : '') + '</div>' +
    '<a href="' + base + '/v/' + e.id + '" style="color:#a78bfa">Verify</a>' +
    (myPubs.includes(e.signer) && !e.revised_by.length ? ' · <a href="#" class="rev" data-id="' + e.id + '" style="color:#a78bfa">Revise</a>' : '') +
    '</div>').join("");
  $("entries").querySelectorAll("a.rev").forEach(a => a.onclick = (ev) => { ev.preventDefault(); revise(a.dataset.id, r.topic.topic); });
}` : `
let serial = 0;
async function visit(query = "") {
  const n = ++serial;
  $("prev").disabled = $("next").disabled = true;
  $("result").textContent = "Checking the witness signature…";
  const url = base + "/api/v1/travel" + query;
  $("raw").href = url;
  try {
    const r = await fetch(url, {cache:"no-store"}).then(x => x.json());
    if (n !== serial) return;
    if (r.error) throw Error(r.error);
    if (!r.block) {
      $("result").textContent = r.mode === "projection" ?
        "Projection · " + r.at + " · " + (r.offset_ms/3600000).toFixed(2) + " hours ahead. No signed block exists." :
        r.mode === "pending" ? "This window is still open." : "This date predates the beacon.";
      return;
    }
    const b = r.block;
    $("result").textContent = ["Block #" + b.height + " · Verified by the beacon",
      b.from + " → " + b.to, b.hash, b.stamps_count + " stamps · " + b.sealed_at].join("\\n");
    for (const [id,h] of [["prev",r.previous],["next",r.next]]) {
      $(id).disabled = h == null;
      $(id).onclick = () => visit("?height=" + h);
    }
  } catch(e) { if (n === serial) $("result").textContent = e.message; }
}
$("jump").onsubmit = e => {
  e.preventDefault();
  const v = $("utc").value;
  return visit("?at=" + encodeURIComponent(v + (v.length === 16 ? ":00Z" : "Z")));
};
$("find").onsubmit = e => { e.preventDefault(); visit("?height=" + encodeURIComponent($("height").value)); };
$("live").onclick = () => visit();
`}
// Signing uses the same device key code as the King Says plugin.
let myPubs = [];
const opts = () => ({ alg: $("alg").value, seal: $("seal").checked, readers: $("readers").value.split(/\\s+/).filter(Boolean) });
const ready = new Promise((res) => {
  const sc = document.createElement("script");
  sc.src = base + "/plugin.js";
  sc.onload = async () => {
    TemporalBeacon.config.api = location.origin + base;
    try { myPubs.push((await TemporalBeacon.deviceKey()).pub); } catch (e) {}
    res(true);
  };
  sc.onerror = () => res(false);
  document.head.appendChild(sc);
});
function done(el, label, r){
  el.className = "status";
  el.innerHTML = esc(label) + " · " + esc(r.arrival) + ' · <a style="color:#a78bfa" href="' + base + "/v/" + r.id + '">Verify</a>';
}
function fail(el, e){ el.className = "status err"; el.textContent = e && e.message || String(e); }
${memory ? `$("mbtn").onclick = async () => {
  const b = $("mbtn"); b.disabled = true; $("mout").textContent = "Signing…";
  try {
    if (!(await ready)) throw new Error("Could not load the signer. Check your connection.");
    const r = await TemporalBeacon.mandela($("mtopic").value, $("mmem").value, $("mrev").value || undefined, opts());
    done($("mout"), "Memory recorded", r);
    const slug = $("mtopic").value.normalize("NFKD").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80);
    $("mmem").value = ""; $("mrev").value = ""; $("mrevnote").style.display = "none";
    await topics(); if (slug) entries(slug);
  } catch (e) { fail($("mout"), e); } finally { b.disabled = false; }
};
function revise(id, topic){
  $("mtopic").value = topic; $("mrev").value = id;
  $("mrevnote").textContent = "Revising your entry " + id.slice(0, 10) + "… The old one stays in the log.";
  $("mrevnote").style.display = "block"; $("mmem").focus();
}` : `$("sbtn").onclick = async () => {
  const b = $("sbtn"); b.disabled = true; $("sout").textContent = "Signing…";
  try {
    if (!(await ready)) throw new Error("Could not load the signer. Check your connection.");
    const r = await TemporalBeacon.stamp($("smsg").value, $("squote").value.trim(), opts());
    done($("sout"), (r.verdict && r.verdict.title) || "Stamped", r);
    $("smsg").value = "";
  } catch (e) { fail($("sout"), e); } finally { b.disabled = false; }
};`}
$("seal").onchange = async () => {
  $("readers").style.display = $("seal").checked ? "block" : "none";
  if (!$("seal").checked) return;
  $("myid").textContent = "Loading your fOTR ID…";
  try {
    await ready;
    const id = await TemporalBeacon.fotrId();
    $("myid").innerHTML = 'Your fOTR fingerprint: <span class="mono">' + esc(id.fp) + '</span> · <a href="#" id="copyid" style="color:#a78bfa">Copy my fOTR ID</a> to give to someone who wants to seal text to you.';
    $("copyid").onclick = (e) => { e.preventDefault(); navigator.clipboard.writeText(id.pub); $("copyid").textContent = "Copied"; };
  } catch (e) { $("myid").textContent = e.message; }
};
$("alg").onchange = async () => {
  if ($("alg").value !== "ML-DSA-87") return;
  try { await ready; const k = await TemporalBeacon.mldsaKey(); if (!myPubs.includes(k.pub)) myPubs.push(k.pub); } catch (e) {}
};
$("go").onclick = () => check($("q").value);
${memory ? `topics();` : ``}
const m = location.pathname.match(/\\/v\\/([0-9a-f]{64})/);
if (m){ $("q").value = m[1]; check(m[1]); }
tick(); setInterval(tick, 10000);
</script></body></html>`;
