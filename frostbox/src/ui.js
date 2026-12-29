// Frostbox front end: one page, charcoal and gold like the Frosted apps.
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

export function renderUI(s) {
  const head = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Frostbox</title><style>
body{margin:0;background:#16161a;color:#eee;font:15px/1.45 system-ui,sans-serif}
main{max-width:760px;margin:0 auto;padding:20px}
h1{color:#ffcc1a;font-size:22px;margin:0 0 4px}h2{font-size:15px;color:#ffce2d;margin:22px 0 8px}
.card{background:#202027;border:1px solid #33333d;border-radius:12px;padding:14px;margin:8px 0}
.pill{display:inline-block;padding:3px 9px;border-radius:999px;margin:2px;background:#2b2b33;font-size:13px}
.on{background:#3a3210;color:#ffcc1a}.muted{color:#999;font-size:13px}
input,textarea,select,button{font:inherit;border-radius:8px;border:1px solid #444;background:#111;color:#eee;padding:8px}
textarea{width:100%;box-sizing:border-box;min-height:70px}button{background:#ffcc1a;color:#111;border:0;font-weight:600;cursor:pointer}
pre{white-space:pre-wrap;margin:0}.row{display:flex;gap:8px;margin-top:8px;flex-wrap:wrap}
</style></head><body><main><h1>Frostbox</h1><div class="muted">Front end for your Inkbox phone relay</div>`;
  if (s.login) {
    return `${head}<div class="card"><form method="post"><p>Sign in with your Frostbox admin token.</p>
${s.error ? `<p style="color:#f77">${esc(s.error)}</p>` : ""}
<div class="row"><input type="password" name="token" placeholder="Admin token" required><button>Sign in</button></div></form></div></main></body></html>`;
  }
  const ais = s.ais.map((a) => `<span class="pill ${a.on ? "on" : ""}" title="${esc(a.model)}">${esc(a.label)}${a.on ? "" : " (no key)"}</span>`).join("");
  const convos = s.convos.length
    ? s.convos.map((c) => `<div class="card"><b>${esc(c.remote_phone_number || (c.participants || []).join(", "))}</b>
<div>${esc(c.latest_text || "")}</div><div class="muted">${esc(c.latest_message_at || c.updated_at || "")}</div></div>`).join("")
    : `<div class="muted">${esc(s.err || "No conversations yet.")}</div>`;
  const opts = s.ais.filter((a) => a.on).map((a) => `<option value="${a.id}">${esc(a.label)}</option>`).join("");
  return `${head}
<h2>AIs</h2><div>${ais}</div>
<div class="muted">Your numbers: ${esc(s.owners.join(", ") || "none set (OWNER_NUMBERS)")} · Training log: ${s.training ? "on" : "off"}</div>
<h2>Ask</h2><div class="card"><textarea id="q" placeholder="Try a question before you text it"></textarea>
<div class="row"><select id="p">${opts}<option value="all">All of them</option></select><button onclick="askAI()">Ask</button></div>
<pre id="a" class="muted" style="margin-top:10px"></pre></div>
<h2>Send a text</h2><div class="card"><input id="to" placeholder="+1..." style="width:180px">
<textarea id="t" placeholder="Message"></textarea><div class="row"><button onclick="sendSMS()">Send</button><span id="s" class="muted"></span></div></div>
<h2>Recent texts</h2>${convos}
<h2>How to text it</h2><div class="card muted">Start with grok, gpt, claude or gemini to pick an AI. "all" asks every one. "use grok" changes your default.
"reset" clears memory. "help" lists what's on. Picture messages go to the AI's vision. Call the number, talk it through, hang up, and the composed result is texted to you.</div>
<script>
async function askAI(){const a=document.getElementById('a');a.textContent='Thinking...';
const r=await fetch('/api/ask',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({provider:p.value,text:q.value})});
const j=await r.json();a.textContent=Object.entries(j).map(([k,v])=>k+': '+v).join('\\n\\n');}
async function sendSMS(){const s=document.getElementById('s');if(!confirm('Send this text to '+to.value+'?'))return;s.textContent='Sending...';
const r=await fetch('/api/send',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({to:to.value,text:t.value})});
const j=await r.json();s.textContent=j.error||('Queued '+(j.status||''));}
</script></main></body></html>`;
}
