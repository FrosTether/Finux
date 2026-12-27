// The main module of the finux-frostgta Worker (gta.finux.tech). Grayson's Qoiner is the home page and /_/ holds its
// files. FrostGTA's page moved to /frostgta, and everything else goes to its own module, worker.mjs, as before.
//
// The files are too big to keep in the Worker, so each is fetched from a fixed commit or npm version, checked against
// its SHA-256 in manifest.json, and kept in Cloudflare's cache. A file that doesn't match is never served.
import frostgta from './worker.mjs';
import { COMMIT, FILES } from './files.mjs';

const TYPES = { html: 'text/html; charset=utf-8', css: 'text/css; charset=utf-8', js: 'text/javascript; charset=utf-8', mjs: 'text/javascript; charset=utf-8',
  json: 'application/json', wasm: 'application/wasm', txt: 'text/plain; charset=utf-8' };
const POLICY = {
  // Pyodide compiles WebAssembly. Nothing may run text as code.
  'content-security-policy': "default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self'; img-src data:; connect-src 'self' https://me.finux.tech; worker-src 'self'; media-src blob:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  'permissions-policy': 'camera=(self), microphone=(), geolocation=()', 'referrer-policy': 'no-referrer', 'x-content-type-options': 'nosniff',
  'strict-transport-security': 'max-age=31536000',
};

const sources = ({ own, npm }) => npm ? ['https://cdn.jsdelivr.net/npm/' + npm] : [
  `https://raw.githubusercontent.com/FrosTether/Finux/${COMMIT}/graysons-qoiner/public/${own}`,
  `https://cdn.jsdelivr.net/gh/FrosTether/Finux@${COMMIT}/graysons-qoiner/public/${own}`];

/** The file's bytes, checked, or null when no source has the right ones. */
async function load(file) {
  for (const url of sources(file)) {
    try {
      const reply = await fetch(url);
      if (!reply.ok) continue;
      const bytes = await reply.arrayBuffer(), hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
      if (Array.from(hash, (b) => b.toString(16).padStart(2, '0')).join('') === file.sha256) return bytes;
      console.error('Wrong contents at', url);
    } catch (e) { console.error('No answer from', url, e.message); }
  }
  return null;
}

async function serve(request, file, ctx) {
  const headers = { ...POLICY, etag: `"${file.sha256}"`, 'cache-control': 'public, max-age=300' };
  if (request.headers.get('if-none-match')?.includes(file.sha256)) return new Response(null, { status: 304, headers });
  const key = new Request('https://gta.finux.tech/_/by-hash/' + file.sha256);
  let body = (await caches.default.match(key))?.body;
  if (!body) {
    const bytes = await load(file);
    if (!bytes) return new Response('This page is having trouble loading. Try again in a minute.', { status: 502, headers: { ...POLICY, 'cache-control': 'no-store', 'content-type': TYPES.txt } });
    ctx.waitUntil(caches.default.put(key, new Response(bytes, { headers: { 'cache-control': 'public, max-age=31536000, immutable' } })));
    body = bytes;
  }
  headers['content-type'] = TYPES[(file.own || file.npm).split('.').pop()] || 'application/octet-stream';
  return new Response(request.method === 'HEAD' ? null : body, { headers });
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url), reading = ['GET', 'HEAD'].includes(request.method);
    if (reading && Object.hasOwn(FILES, url.pathname)) return serve(request, FILES[url.pathname], ctx);
    if (url.pathname === '/_/source') return Response.redirect(`https://github.com/FrosTether/Finux/tree/${COMMIT}/graysons-qoiner`, 302); // the exact source of what is served
    const moved = /^\/frostgta\/?$/.test(url.pathname);
    if (moved) url.pathname = '/';
    const reply = await frostgta.fetch(moved ? new Request(url, request) : request, env, ctx);
    if (request.method !== 'GET' || !reply.headers.get('content-type')?.startsWith('text/html')) return reply;
    // FrostGTA's pages link to their own home as /
    const page = (await reply.text()).replaceAll('href="/"', 'href="/frostgta"').replaceAll('href="/#', 'href="/frostgta#');
    return new Response(page, { status: reply.status, headers: reply.headers });
  },
};
