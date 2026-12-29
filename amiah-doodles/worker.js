// Amiah.Doodles: a small Steemit-style blog for Finux updates and releases.
const AUTHOR = 'FrosTether';
const KINDS = { release: 'Release', update: 'Update', doodle: 'Doodle' };
const DAY = 86400000;
const PAGE = 20;
const NOTES = [174, 285, 396, 417, 528, 639, 741, 852, 963]; // carriers used by wav.finux.tech

const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
const sha = async s => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
const token = () => hex(crypto.getRandomValues(new Uint8Array(32)));
const day = t => new Date(t).toISOString().slice(0, 10);
const web = u => { try { return new URL(u).protocol === 'https:' ? u : ''; } catch { return ''; } };

// Escapes first, so only the tags written here can reach the page.
function inline(s) {
  const kept = [];
  const keep = h => `\u0000${kept.push(h) - 1}\u0000`;
  return esc(s.replace(/\u0000/g, ''))
    .replace(/`([^`]+)`/g, (_, c) => keep(`<code>${c}</code>`))
    .replace(/!\[([^\]]*)\]\((https:\/\/[^\s)]+)\)/g, (_, a, u) => keep(`<img src="${u}" alt="${a}" loading="lazy">`))
    .replace(/\[([^\]]+)\]\((https:\/\/[^\s)]+)\)/g, (_, t, u) => `${keep(`<a href="${u}" rel="noopener nofollow">`)}${t}</a>`)
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/\*([^*]+)\*/g, '<em>$1</em>')
    .replace(/\u0000(\d+)\u0000/g, (_, i) => kept[i]);
}
export function markdown(src) {
  return src.replace(/\r/g, '').split(/(^```[^\n]*\n[\s\S]*?^```[ \t]*$)/m).map(part => {
    if (part.startsWith('```')) return `<pre><code>${esc(part.replace(/^[^\n]*\n/, '').replace(/\n?```\s*$/, ''))}</code></pre>`;
    return part.split(/\n{2,}/).filter(b => b.trim()).map(b => {
      const lines = b.trim().split('\n');
      const h = lines[0].match(/^(#{1,3}) (.+)/);
      if (h) return `<h${h[1].length + 1}>${inline(h[2])}</h${h[1].length + 1}>${lines[1] ? markdown(lines.slice(1).join('\n')) : ''}`;
      if (lines.every(l => /^[-*] /.test(l))) return `<ul>${lines.map(l => `<li>${inline(l.slice(2))}</li>`).join('')}</ul>`;
      return `<p>${lines.map(inline).join('<br>')}</p>`;
    }).join('');
  }).join('');
}
const plain = s => s.replace(/^[-*] /gm, '').replace(/```[^\n]*|[#*`]/g, '').replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/\s+/g, ' ').trim();

// Eight half-second notes, one from each of the first eight bytes of the post's SHA-256.
export const notes = seed => Array.from({ length: 8 }, (_, i) => parseInt(seed.slice(i * 2, i * 2 + 2), 16) % NOTES.length);
function wave(seed) {
  let d = 'M0 30';
  notes(seed).forEach((n, i) => {
    for (let k = 1; k <= 24; k++) d += `L${i * 24 + k} ${(30 - 22 * Math.sin(Math.PI * k / 24) * Math.sin(2 * Math.PI * (n / 2 + 1) * k / 24)).toFixed(1)}`;
  });
  return `<svg class="wave" viewBox="0 0 192 60" preserveAspectRatio="none" aria-hidden="true"><path d="${d}"/><path class="lit" d="${d}"/></svg>`;
}
const sound = p => `<button type="button" class="sound" data-seed="${p.seed}" aria-label="Play the 4-second sound of ${esc(p.title)}">${wave(p.seed)}<span class="cue">Play 4s</span></button>`;

const CSS = `
:root{color-scheme:light dark;--bg:#f3f7f6;--sheet:#fff;--ink:#16302f;--soft:#526b69;--line:#cddbd8;--teal:#00796b;--on:#fff;--sun:#ffd34d}
@media(prefers-color-scheme:dark){:root{--bg:#0d1918;--sheet:#142423;--ink:#e6f2ef;--soft:#9db5b1;--line:#2b4340;--teal:#5fd9c4;--on:#062420;--sun:#e8b923}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:17px/1.6 system-ui,sans-serif}
a{color:var(--teal)}.top{background:var(--sheet);border-bottom:2px solid var(--ink)}
.bar{max-width:860px;margin:auto;padding:12px 18px;display:flex;flex-wrap:wrap;align-items:center;gap:6px 22px}
.brand{font:800 1.45rem/1.2 ui-rounded,"Arial Rounded MT Bold",system-ui,sans-serif;color:var(--ink);text-decoration:none;margin-right:auto}
.brand b{color:var(--teal)}nav{display:flex;flex-wrap:wrap;gap:0 18px}nav a{color:var(--soft);text-decoration:none;padding:9px 0;border-bottom:3px solid transparent}
nav a[aria-current]{color:var(--ink);font-weight:650;border-color:var(--sun)}
main{max-width:860px;margin:auto;padding:26px 18px 60px}.lede{color:var(--soft);max-width:60ch;margin:0 0 22px}
.item{display:grid;grid-template-columns:172px minmax(0,1fr);gap:18px;padding:20px 0;border-top:1px solid var(--line)}
.item h2{font-size:1.2rem;line-height:1.3;margin:2px 0 6px}.item h2 a{color:var(--ink);text-decoration:none}.item h2 a:hover{color:var(--teal);text-decoration:underline}
.item p{margin:0 0 10px;color:var(--soft)}.meta{display:flex;flex-wrap:wrap;align-items:center;gap:6px 14px;color:var(--soft);font-size:.92rem}
.kind{background:var(--sun);color:#2b2200;border-radius:4px;padding:1px 8px;font-weight:650}
.sound{display:block;width:100%;min-height:108px;padding:10px 10px 6px;background:var(--sheet);color:var(--soft);border:2px solid var(--ink);border-radius:14px 9px 16px 8px/9px 15px 8px 16px;font-size:.88rem}
.wave{display:block;width:100%;height:62px;overflow:visible}.wave path{fill:none;stroke:var(--line);stroke-width:2;vector-effect:non-scaling-stroke;stroke-linejoin:round}
.wave .lit{stroke:var(--teal);clip-path:inset(-9px 0 -9px 0)}.playing .lit{animation:run 4s linear}@keyframes run{from{clip-path:inset(-9px 100% -9px 0)}to{clip-path:inset(-9px 0 -9px 0)}}
button,.button{font:inherit;cursor:pointer}.button{display:inline-block;border:2px solid var(--teal);background:var(--teal);color:var(--on);border-radius:8px;padding:8px 16px;font-weight:650;text-decoration:none}
.plain{background:transparent;color:var(--teal)}.tap{border:2px solid var(--teal);background:transparent;color:var(--teal);border-radius:99px;padding:5px 14px;font-weight:650}
.tap:disabled{background:var(--teal);color:var(--on);cursor:default}:focus-visible{outline:3px solid var(--sun);outline-offset:3px}
form{margin:0}article h1{font-size:clamp(1.7rem,5vw,2.5rem);line-height:1.15;margin:10px 0 12px;text-wrap:balance}
.body{margin:26px 0;max-width:68ch;overflow-wrap:anywhere}.body img{max-width:100%;height:auto;border-radius:8px}.body h2,.body h3,.body h4{line-height:1.3;margin:1.5em 0 .4em}
pre{background:var(--sheet);border:1px solid var(--line);padding:14px;border-radius:8px;overflow:auto}code{font-size:.92em}
.row{display:flex;flex-wrap:wrap;gap:10px;align-items:center;margin:16px 0}.player{max-width:430px}.note{color:var(--soft);font-size:.95rem;max-width:62ch}
.comment{border-top:1px solid var(--line);padding:14px 0;overflow-wrap:anywhere}.comment p{margin:4px 0;white-space:pre-line}
label{display:block;font-weight:650;margin:16px 0 4px}input,textarea,select{width:100%;font:inherit;color:var(--ink);background:var(--sheet);border:1px solid var(--soft);border-radius:8px;padding:10px}
.stack{max-width:640px}.stack>.button{margin-top:16px}.key{font:600 1rem/1.5 ui-monospace,monospace;overflow-wrap:anywhere;background:var(--sheet);border:2px dashed var(--ink);padding:14px;border-radius:8px}
footer{max-width:860px;margin:auto;padding:20px 18px 40px;color:var(--soft);font-size:.92rem;border-top:1px solid var(--line)}
@media(max-width:560px){.item{grid-template-columns:1fr;gap:10px}.item .sound{min-height:84px}.item .wave{height:44px}}
@media(prefers-reduced-motion:reduce){.playing .lit{animation:none}}`;

const JS = `
const NOTES=${JSON.stringify(NOTES)},RATE=48000;
// 4 seconds of stereo sine: right ear runs 4 Hz above the left, as in the Qoin.me tone.
function render(seed){
  const n=RATE/2,left=new Float32Array(RATE*4),right=new Float32Array(RATE*4);
  for(let s=0;s<8;s++){
    const f=NOTES[parseInt(seed.slice(s*2,s*2+2),16)%9];
    for(let i=0;i<n;i++){
      const w=2*Math.PI*i/RATE,g=.13*Math.min(1,i/960,(n-1-i)/960);
      left[s*n+i]=g*Math.sin(f*w);right[s*n+i]=g*Math.sin((f+4)*w);
    }
  }
  return [left,right];
}
function wav(ch){
  const n=ch[0].length,v=new DataView(new ArrayBuffer(44+n*4));
  const text=(o,s)=>[...s].forEach((c,i)=>v.setUint8(o+i,c.charCodeAt(0)));
  text(0,'RIFF');v.setUint32(4,36+n*4,true);text(8,'WAVEfmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,2,true);
  v.setUint32(24,RATE,true);v.setUint32(28,RATE*4,true);v.setUint16(32,4,true);v.setUint16(34,16,true);text(36,'data');v.setUint32(40,n*4,true);
  for(let i=0;i<n;i++){v.setInt16(44+i*4,ch[0][i]*32767,true);v.setInt16(46+i*4,ch[1][i]*32767,true)}
  return new Blob([v],{type:'audio/wav'});
}
let ctx,now;
function stop(){if(now){now.src.onended=null;now.src.stop();done()}}
function done(){now.btn.classList.remove('playing');now.btn.querySelector('.cue').textContent='Play 4s';now=null}
document.addEventListener('click',async e=>{
  const btn=e.target.closest('.sound'),save=e.target.closest('.save');
  if(save){const a=document.createElement('a');a.href=URL.createObjectURL(wav(render(save.dataset.seed)));a.download=save.dataset.name+'.wav';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),9000);return}
  if(!btn)return;
  const same=now&&now.btn===btn;stop();if(same)return;
  ctx=ctx||new AudioContext();if(ctx.state!=='running')await ctx.resume();
  const buf=ctx.createBuffer(2,RATE*4,RATE);render(btn.dataset.seed).forEach((d,i)=>buf.copyToChannel(d,i));
  stop();const src=ctx.createBufferSource();src.buffer=buf;src.connect(ctx.destination);src.onended=done;now={src,btn};src.start();
  btn.classList.add('playing');btn.querySelector('.cue').textContent='Stop';
});
const claim=document.querySelector('#claim');if(claim)claim.elements.token.value=location.hash.slice(1);
document.addEventListener('submit',e=>{if(e.target.dataset.sure&&!confirm(e.target.dataset.sure))e.preventDefault()});`;

const HEAD = {
  'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'same-origin',
  'Content-Security-Policy': "default-src 'none'; style-src 'self'; script-src 'self'; img-src https: data:; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
};
function page(title, main, { status = 200, tab = '', admin = false, headers = {} } = {}) {
  const link = (href, name, key) => `<a href="${href}"${tab === key ? ' aria-current="page"' : ''}>${name}</a>`;
  return new Response(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title><meta name="description" content="Updates and releases for Finux software."><link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='8' fill='%2300796b'/%3E%3Cpath d='M4 16q6-18 12 0t12 0' fill='none' stroke='%23ffd34d' stroke-width='4'/%3E%3C/svg%3E"><link rel="alternate" type="application/rss+xml" title="Amiah.Doodles" href="/feed.xml"><link rel="stylesheet" href="/app.css"></head><body><header class="top"><div class="bar"><a class="brand" href="/">Amiah<b>.</b>Doodles</a><nav aria-label="Main">${link('/', 'New', 'new')}${link('/trending', 'Trending', 'trending')}${link('/releases', 'Releases', 'release')}${admin ? link('/write', 'Write', 'write') + link('/desk', 'Desk', 'desk') : ''}</nav></div></header><main>${main}</main><footer>Part of <a href="https://finux.tech">finux.tech</a>. <a href="/feed.xml">RSS feed</a>. A Steemit-style blog that runs on its own, off the Steem blockchain. Taps are votes and carry no payout.${admin ? '<form method="post" action="/logout"><button class="tap">Sign out</button></form>' : ' <a href="/login">Author sign in</a>'}</footer><script src="/app.js"></script></body></html>`,
    { status, headers: { ...HEAD, ...headers } });
}
const go = (to, headers = {}) => new Response(null, { status: 303, headers: { Location: to, ...headers } });
const cookie = (v, age) => ({ 'Set-Cookie': `__Host-author=${v}; Path=/; Max-Age=${age}; HttpOnly; Secure; SameSite=Lax` });
const COUNTS = '(SELECT count(*) FROM taps WHERE post_id=p.id) taps, (SELECT count(*) FROM comments WHERE post_id=p.id AND approved=1) replies';
const s = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

function item(p) {
  const text = plain(p.body);
  return `<section class="item">${sound(p)}<div><h2><a href="/post/${p.slug}">${esc(p.title)}</a></h2><p>${esc(text.slice(0, 180))}${text.length > 180 ? '…' : ''}</p><div class="meta"><span class="kind">${KINDS[p.kind]}${p.version ? ' ' + esc(p.version) : ''}</span><span>${day(p.created)}</span><span>${s(p.taps, 'tap')}</span><span>${s(p.replies, 'comment')}</span></div></div></section>`;
}
function editor(p, error = '') {
  const v = k => esc(p[k] || '');
  return `<h1>${p.id ? 'Edit post' : 'New post'}</h1>${error ? `<p role="alert"><strong>${esc(error)}</strong></p>` : ''}<form class="stack" method="post" action="${p.id ? `/post/${p.slug}/edit` : '/write'}"><label for="kind">Type</label><select id="kind" name="kind">${Object.entries(KINDS).map(([k, n]) => `<option value="${k}"${p.kind === k ? ' selected' : ''}>${n}</option>`).join('')}</select><label for="title">Title</label><input id="title" name="title" maxlength="140" required value="${v('title')}"><label for="version">Version (optional)</label><input id="version" name="version" maxlength="40" value="${v('version')}"><label for="link">Download or release link (optional, https)</label><input id="link" name="link" type="url" maxlength="500" value="${v('link')}"><label for="body">Post</label><textarea id="body" name="body" rows="14" maxlength="50000" required>${v('body')}</textarea><p class="note">Use # for headings, - for lists, **bold**, [links](https://…) and ![pictures](https://…). Three backticks start and end a code block.</p><button class="button">${p.id ? 'Save changes' : 'Publish'}</button></form>`;
}

async function handle(req, env) {
  const url = new URL(req.url), path = url.pathname, db = env.DB, now = Date.now();
  const q = (sql, ...a) => db.prepare(sql).bind(...a);
  if (path === '/app.css') return new Response(CSS, { headers: { 'Content-Type': 'text/css', 'Cache-Control': 'public, max-age=300' } });
  if (path === '/app.js') return new Response(JS, { headers: { 'Content-Type': 'text/javascript', 'Cache-Control': 'public, max-age=300' } });
  const sid = (req.headers.get('Cookie') || '').match(/__Host-author=([0-9a-f]{64})/)?.[1];
  const admin = !!sid && !!(await q('SELECT 1 FROM sessions WHERE hash=? AND expires>?', await sha(sid), now).first());
  const missing = () => page('Not found', '<h1>Nothing here</h1><p>That page does not exist. <a href="/">See the newest posts</a>.</p>', { status: 404, admin });
  const m = path.match(/^\/post\/([a-z0-9-]+)(?:\/(tap|comment|edit|delete))?$/);
  const post = m && await q(`SELECT p.*, ${COUNTS} FROM posts p WHERE slug=?`, m[1]).first();
  if (m && !post) return missing();
  const act = m?.[2];

  if (req.method === 'GET' || req.method === 'HEAD') {
    const tab = { '/': 'new', '/trending': 'trending', '/releases': 'release' }[path];
    if (tab) {
      const n = Math.min(1000, Math.max(1, parseInt(url.searchParams.get('page')) || 1));
      const order = tab === 'trending' ? `(taps + 1.0) / ((${now} - p.created) / ${DAY}.0 + 2) DESC` : 'p.created DESC';
      const { results } = await q(`SELECT p.*, ${COUNTS} FROM posts p ${tab === 'release' ? "WHERE kind='release'" : ''} ORDER BY ${order}, p.id DESC LIMIT ? OFFSET ?`, PAGE + 1, (n - 1) * PAGE).all();
      return page('Amiah.Doodles', `<p class="lede">Updates and releases for Finux software. Every post has its own 4-second sine wave.</p>${results.slice(0, PAGE).map(item).join('') || '<p>No posts here yet.</p>'}<div class="row">${n > 1 ? `<a href="${path}?page=${n - 1}">Newer</a>` : ''}${results.length > PAGE ? `<a href="${path}?page=${n + 1}">Older</a>` : ''}</div>`, { tab, admin });
    }
    if (path === '/feed.xml') {
      const { results } = await q('SELECT * FROM posts ORDER BY created DESC LIMIT 30').all();
      return new Response(`<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>Amiah.Doodles</title><link>${url.origin}</link><description>Updates and releases for Finux software.</description>${results.map(p => `<item><title>${esc(p.title)}</title><link>${url.origin}/post/${p.slug}</link><guid>${url.origin}/post/${p.slug}</guid><pubDate>${new Date(p.created).toUTCString()}</pubDate><description>${esc(markdown(p.body))}</description></item>`).join('')}</channel></rss>`, { headers: { 'Content-Type': 'application/rss+xml; charset=utf-8', 'Cache-Control': 'public, max-age=300' } });
    }
    if (post && !act) {
      const { results } = await q('SELECT * FROM comments WHERE post_id=? AND approved=1 ORDER BY created', post.id).all();
      const tapped = await q('SELECT 1 FROM taps WHERE post_id=? AND voter=?', post.id, await sender(req, q)).first();
      return page(`${post.title} · Amiah.Doodles`, `<article><div class="meta"><span class="kind">${KINDS[post.kind]}${post.version ? ' ' + esc(post.version) : ''}</span><span>${AUTHOR}</span><span>${day(post.created)}</span>${post.updated ? `<span>edited ${day(post.updated)}</span>` : ''}</div><h1>${esc(post.title)}</h1><div class="body">${markdown(post.body)}</div>${post.link ? `<div class="row"><a class="button" href="${esc(post.link)}" rel="noopener">Get this release</a></div>` : ''}<div class="player">${sound(post)}</div><p class="note">This sound is made from the post's own text. Change one word and it becomes a different sound. It plays in stereo, with the right side 4 Hz above the left.</p><div class="row"><form method="post" action="/post/${post.slug}/tap"><button class="tap"${tapped ? ' disabled' : ''}>${tapped ? 'Tapped' : 'Tap it out'} · ${post.taps}</button></form><button type="button" class="tap save" data-seed="${post.seed}" data-name="${post.slug}">Save sound as WAV</button>${admin ? `<a class="button plain" href="/post/${post.slug}/edit">Edit</a><form method="post" action="/post/${post.slug}/delete" data-sure="Delete this post and its comments?"><button class="button plain">Delete</button></form>` : ''}</div></article><section id="comments"><h2>${s(results.length, 'comment')}</h2>${url.searchParams.has('sent') ? '<p role="status"><strong>Thanks. Your comment will show once it is approved.</strong></p>' : ''}${results.map(c => `<div class="comment"><strong>${esc(c.name)}</strong> <span class="note">${day(c.created)}</span><p>${esc(c.body)}</p></div>`).join('')}<form class="stack" method="post" action="/post/${post.slug}/comment">${admin ? '' : '<label for="name">Name</label><input id="name" name="name" maxlength="40" required autocomplete="nickname">'}<label for="text">Comment</label><textarea id="text" name="body" rows="4" maxlength="2000" required></textarea><button class="button">Post comment</button></form></section>`, { admin });
    }
    if (path === '/login') return page('Sign in', '<h1>Author sign in</h1><form class="stack" method="post" action="/login"><label for="key">Author key</label><input id="key" name="key" type="password" autocomplete="current-password" required><button class="button">Sign in</button></form>', { admin });
    if (path === '/claim') return page('Set up author access', '<h1>Set up author access</h1><p>This link works once. It creates your author key and signs you in on this device.</p><form id="claim" method="post" action="/claim"><input type="hidden" name="token"><button class="button">Create my author key</button></form>', { admin });
    if (path === '/write' || path === '/desk' || act === 'edit') {
      if (!admin) return go('/login');
      if (path === '/write') return page('Write', editor({}), { admin, tab: 'write' });
      if (act) return page('Edit', editor(post), { admin });
      const { results } = await q('SELECT c.*, p.title, p.slug FROM comments c JOIN posts p ON p.id=c.post_id WHERE approved=0 ORDER BY c.created LIMIT 100').all();
      return page('Desk', `<h1>Comments to approve</h1>${results.map(c => `<div class="comment"><strong>${esc(c.name)}</strong> on <a href="/post/${c.slug}">${esc(c.title)}</a><p>${esc(c.body)}</p><form class="row" method="post" action="/desk"><input type="hidden" name="id" value="${c.id}"><button class="button" name="do" value="approve">Approve</button><button class="button plain" name="do" value="delete">Delete</button></form></div>`).join('') || '<p>Nothing is waiting.</p>'}`, { admin, tab: 'desk' });
    }
    return missing();
  }

  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405 });
  // Every form here is same-origin, so anything else is a forged request.
  if (req.headers.get('Origin') !== url.origin) return new Response('Bad origin', { status: 403 });
  if (!(Number(req.headers.get('Content-Length')) <= 300000)) return new Response('Too large', { status: 413 });
  let form;
  try { form = await req.formData(); } catch { form = new FormData(); }
  const f = (k, max) => String(form.get(k) ?? '').trim().slice(0, max);
  const signIn = async () => {
    const t = token();
    await db.batch([q('DELETE FROM sessions WHERE expires<?', now), q('INSERT INTO sessions VALUES (?,?)', await sha(t), now + 30 * DAY)]);
    return cookie(t, 30 * 86400);
  };

  if (path === '/claim') {
    const used = await q("DELETE FROM settings WHERE key='claim' AND value=? RETURNING 1", await sha(f('token', 64))).first();
    if (!used) return page('Link already used', '<h1>This link no longer works</h1><p>It may have been used already. If that was not you, ask for a new one, which also cancels the old key.</p>', { status: 403 });
    const key = token();
    await db.batch([q("INSERT OR REPLACE INTO settings VALUES ('author',?)", await sha(key)), q('DELETE FROM sessions')]);
    return page('Your author key', `<h1>Save your author key</h1><p>Put this in your password manager now. It is shown only once, and it is how you sign in on other devices.</p><p class="key">${key}</p><a class="button" href="/write">Write a post</a>`, { admin: true, headers: await signIn() });
  }
  if (path === '/login') {
    const ok = await q("SELECT 1 FROM settings WHERE key='author' AND value=?", await sha(f('key', 100))).first();
    return ok ? go('/write', await signIn()) : page('Sign in', '<h1>That key did not match</h1><p><a href="/login">Try again</a></p>', { status: 403 });
  }
  if (path === '/logout') {
    if (sid) await q('DELETE FROM sessions WHERE hash=?', await sha(sid)).run();
    return go('/', cookie('', 0));
  }
  if (act === 'tap') {
    await q('INSERT OR IGNORE INTO taps VALUES (?,?)', post.id, await sender(req, q)).run();
    return go(`/post/${post.slug}`);
  }
  if (act === 'comment') {
    const who = await sender(req, q), body = f('body', 2000), name = admin ? AUTHOR : f('name', 40);
    if (!body || !name) return page('Comment', '<h1>Add a name and a comment</h1><p>Go back and fill in both.</p>', { status: 400, admin });
    if (!admin) {
      if (name.toLowerCase() === AUTHOR.toLowerCase()) return page('Comment', '<h1>That name is taken</h1><p>Go back and pick another name.</p>', { status: 400 });
      const c = await q('SELECT count(*) waiting, coalesce(sum(sender=?),0) mine FROM comments WHERE approved=0', who).first();
      if (c.mine >= 5 || c.waiting >= 500) return page('Comment', '<h1>Comments are waiting for approval</h1><p>Please try again later.</p>', { status: 429 });
    }
    await q('INSERT INTO comments (post_id,name,body,approved,sender,created) VALUES (?,?,?,?,?,?)', post.id, name, body, admin ? 1 : 0, who, now).run();
    return go(`/post/${post.slug}${admin ? '' : '?sent'}#comments`);
  }

  if (!admin) return go('/login');
  if (path === '/desk') {
    await q(f('do', 9) === 'approve' ? 'UPDATE comments SET approved=1 WHERE id=?' : 'DELETE FROM comments WHERE id=? AND approved=0', Number(f('id', 12)) || 0).run();
    return go('/desk');
  }
  if (act === 'delete') {
    await db.batch(['comments WHERE post_id', 'taps WHERE post_id', 'posts WHERE id'].map(t => q(`DELETE FROM ${t}=?`, post.id)));
    return go('/');
  }
  if (path === '/write' || act === 'edit') {
    const p = { id: post?.id, slug: post?.slug, kind: f('kind', 10), title: f('title', 140), version: f('version', 40), link: f('link', 500), body: f('body', 50000) };
    const error = !Object.hasOwn(KINDS, p.kind) ? 'Pick a type.' : !p.title || !p.body ? 'Add a title and some text.' : p.link && !web(p.link) ? 'The link must start with https://' : '';
    if (error) return page('Write', editor(p, error), { status: 400, admin });
    const seed = await sha(`${p.title}\n${p.body}`);
    if (post) {
      await q('UPDATE posts SET kind=?,title=?,version=?,link=?,body=?,seed=?,updated=? WHERE id=?', p.kind, p.title, p.version, p.link, p.body, seed, now, post.id).run();
      return go(`/post/${post.slug}`);
    }
    let slug = p.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'post';
    if (await q('SELECT 1 FROM posts WHERE slug=?', slug).first()) slug += `-${now.toString(36)}`;
    await q('INSERT INTO posts (slug,kind,title,version,link,body,seed,created) VALUES (?,?,?,?,?,?,?,?)', slug, p.kind, p.title, p.version, p.link, p.body, seed, now).run();
    return go(`/post/${slug}`);
  }
  return missing();
}
// A salted hash of the visitor's network, so one connection gets one tap per post and no address is stored.
async function sender(req, q) {
  let ip = req.headers.get('CF-Connecting-IP') || 'local';
  if (ip.includes(':')) ip = ip.split(':').slice(0, 4).join(':');
  let salt = await q("SELECT value FROM settings WHERE key='salt'").first('value');
  if (!salt) {
    await q("INSERT OR IGNORE INTO settings VALUES ('salt',?)", token()).run();
    salt = await q("SELECT value FROM settings WHERE key='salt'").first('value');
  }
  return sha(`${salt}${ip}`);
}
export default {
  async fetch(req, env) {
    try { return await handle(req, env); } catch (e) {
      console.error(e);
      return page('Error', '<h1>Something went wrong</h1><p>Please try again in a moment.</p>', { status: 500 });
    }
  },
};
