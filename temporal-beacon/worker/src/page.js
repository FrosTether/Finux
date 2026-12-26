// Public verify page, served at / and /v/:stampId. No external assets.
export const PAGE = `<!doctype html>
<html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Temporal Beacon · Verify</title>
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
</style></head><body><main>
<div class="label">king-says · Temporal Beacon</div>
<h1>UTC Block Verify</h1>
<p class="sub">One signed block per UTC minute. Sign a block to prove when you were here.</p>

<section class="card">
  <div class="label">Current UTC block</div>
  <div class="big" id="h">…</div>
  <div class="mono" id="hash"></div>
  <div class="status" id="st">connecting</div>
</section>

<section class="card">
  <div class="label">Check a stamp</div>
  <div class="row"><input id="q" placeholder="Paste a stamp id (64 hex characters)"><button id="go">Verify</button></div>
  <div id="out" style="margin-top:14px"></div>
</section>

<section class="card">
  <div class="label">Mandela log</div>
  <p class="note">Signed "I remember this differently" entries, each tied to a UTC block. Append-only: a changed memory is a new signed entry linked to the old one.</p>
  <div id="topics" class="note">loading…</div>
  <div id="entries" style="margin-top:12px"></div>
</section>

<section class="card note">
  <div class="label">What this proves</div>
  <p><b>Present:</b> the signer quoted a block that already existed, so their message was signed after that block was sealed and before the witness received it.</p>
  <p><b>Submitted before this block existed:</b> the signer quoted a block whose hash depends on the very block that holds their stamp. That hash could not be known when the stamp arrived, so it is evidence of knowing the future, or of a dishonest witness. Hourly Bitcoin anchors and public drand randomness make the second much harder.</p>
  <p><b>Awaiting:</b> the quoted block does not exist yet. A traveler from the future can quote a block hash from their time; if that block is ever produced, the stamp turns into a time-slip proof.</p>
  <p><b>Mandela log:</b> shows what people recorded and when. It does not show which memory is right, and it does not change the past.</p>
  <p>This page detects and records proofs. It does not make time travel possible.</p>
</section>
</main>
<script>
const base = location.pathname.replace(/\\/(v\\/[0-9a-f]{64}|verify)?\\/?$/,"");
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
    '<div class="label">Message</div><p>' + esc(s.payload.msg || "(empty)") + '</p>' +
    '<div class="label">Signer key</div><div class="mono">' + esc(s.payload.pub) + '</div>' +
    '<details><summary>Raw proof</summary><pre>' + esc(JSON.stringify(r, null, 2)) + '</pre></details>';
}
async function topics(){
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
    '<div>' + esc(e.memory || "(empty)") + '</div>' +
    '<div class="mono" style="color:var(--muted)">' + esc(e.arrival) + ' · block ' + (e.block_height ?? "pending") + ' · key ' + esc(e.signer.slice(0,10)) + '…' +
    (e.revises ? ' · revises ' + esc(e.revises.slice(0,10)) + '…' : '') + (e.revised_by.length ? ' · later revised' : '') + '</div>' +
    '<a href="' + base + '/v/' + e.id + '" style="color:#a78bfa">Verify</a></div>').join("");
}
$("go").onclick = () => check($("q").value);
topics();
const m = location.pathname.match(/\\/v\\/([0-9a-f]{64})/);
if (m){ $("q").value = m[1]; check(m[1]); }
tick(); setInterval(tick, 10000);
</script></body></html>`;
