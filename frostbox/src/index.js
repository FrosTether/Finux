// Frostbox: front end for Jacob's Inkbox phone relay.
// Texts and picture messages from the owner's numbers go to Grok, ChatGPT, Claude or Gemini,
// and the answer is texted back. A finished call is turned into a composed result and texted back.
import { PROVIDERS, configured, ask, modelFor } from "./ai.js";
import { parseCommand, normalizeNumber, ownerSet, clip } from "./router.js";
import { sendText, listConversations, verifyInkbox } from "./inkbox.js";
import { renderUI } from "./ui.js";

const SMS_SYSTEM = "You are Frostbox, Jacob's personal assistant, answering by text message. " +
  "Keep answers short and plain, no markdown, under 900 characters unless asked for more.";
const CALL_SYSTEM = "You are Frostbox. Jacob just called and talked through something he wants built or written. " +
  "From the call transcript, compose the finished result he asked for (code, message, plan or notes). " +
  "Start with one line saying what it is. Plain text, no markdown fences, under 1400 characters.";
const HISTORY_TURNS = 8;

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    try {
      if (url.pathname === "/health") return json({ ok: true, ais: configured(env) });
      if (request.method === "POST" && url.pathname === "/hooks/inkbox") return inkboxHook(request, env, ctx);
      if (url.pathname === "/" || url.pathname.startsWith("/api/")) return frontEnd(request, env, url);
      return new Response("not found", { status: 404 });
    } catch (e) {
      console.error(e);
      return json({ error: String(e.message || e) }, 500);
    }
  },
};

// ---------- Inkbox webhook (text.received, call.ended) ----------
async function inkboxHook(request, env, ctx) {
  const raw = new Uint8Array(await request.arrayBuffer());
  if (!(await verifyInkbox(request, raw, env.INKBOX_WEBHOOK_SECRET))) return new Response("bad signature", { status: 403 });
  const evt = JSON.parse(new TextDecoder().decode(raw));
  if (evt.id && env.FROSTBOX) {
    const seen = `evt:${evt.id}`;
    if (await env.FROSTBOX.get(seen)) return new Response(null, { status: 204 });
    await env.FROSTBOX.put(seen, "1", { expirationTtl: 86400 });
  }
  if (evt.event_type === "text.received") ctx.waitUntil(onText(env, evt).catch((e) => console.error("text", e)));
  else if (evt.event_type === "call.ended") ctx.waitUntil(onCallEnded(env, evt).catch((e) => console.error("call", e)));
  return new Response(null, { status: 204 });
}

export async function onText(env, evt, deps = {}) {
  const msg = evt.data?.text_message;
  const from = normalizeNumber(msg?.remote_phone_number);
  if (!from || msg?.direction === "outbound") return { skipped: "no sender" };
  // Only the owner's own numbers get AI answers. Other people's texts stay in Inkbox untouched.
  if (!ownerSet(env).has(from)) return { skipped: "not owner" };

  const send = deps.sendText || ((o) => sendText(env, o));
  const askFn = deps.ask || ((p, o) => ask(env, p, o));
  const cmd = parseCommand(msg.text || "");
  const reply = (text) => send({ to: from, text: clip(text), idempotencyKey: `reply-${msg.id}` });

  if (cmd.kind === "carrier") return { skipped: "carrier keyword" };
  if (cmd.kind === "help") {
    const on = configured(env).map((p) => PROVIDERS[p].label).join(", ") || "none yet";
    await reply(`Frostbox AIs: ${on}. Start a text with grok, gpt, claude or gemini to pick one, "all" to ask every one, ` +
      `"use grok" to change your default, "reset" to clear memory. Picture messages work too.`);
    return { done: "help" };
  }
  if (cmd.kind === "reset") {
    await env.FROSTBOX?.delete(`hist:${from}`);
    await reply("Memory cleared.");
    return { done: "reset" };
  }
  if (cmd.kind === "use") {
    if (!configured(env).includes(cmd.provider)) { await reply(`${PROVIDERS[cmd.provider].label} has no key yet.`); return { done: "use-missing" }; }
    await env.FROSTBOX?.put(`default:${from}`, cmd.provider);
    await reply(`Default is now ${PROVIDERS[cmd.provider].label}.`);
    return { done: "use" };
  }

  const images = await loadImages(msg.media, deps.fetch || fetch);
  // MMS voice notes arrive with Inkbox's transcription; use it as the text.
  const spoken = (msg.media || []).map((m) => m.transcription?.text).filter(Boolean).join(" ");
  const userText = [cmd.text, spoken].filter(Boolean).join("\n");
  const history = await getHistory(env, from);
  const turn = { role: "user", text: userText, images };

  if (cmd.kind === "all") {
    const ps = configured(env);
    if (!ps.length) { await reply("No AI keys are set yet."); return { done: "no-ai" }; }
    const answers = await Promise.all(ps.map(async (p) => {
      try { return `${PROVIDERS[p].label}: ${clip(await askFn(p, { system: SMS_SYSTEM, messages: [...history, turn], maxTokens: 300 }), 450)}`; }
      catch (e) { return `${PROVIDERS[p].label}: error (${String(e.message).slice(0, 80)})`; }
    }));
    const text = answers.join("\n\n");
    await reply(text);
    await saveHistory(env, from, history, turn, text);
    await keepTraining(env, { from, channel: "sms", prompt: userText, reply: text, providers: ps });
    return { done: "all", text };
  }

  const provider = await pickProvider(env, from, cmd.provider);
  if (!provider) { await reply("No AI keys are set yet. Add one in Cloudflare and text again."); return { done: "no-ai" }; }
  let text;
  try { text = await askFn(provider, { system: SMS_SYSTEM, messages: [...history, turn] }); }
  catch (e) { text = `${PROVIDERS[provider].label} failed: ${String(e.message).slice(0, 160)}`; }
  await reply(text || "(empty answer)");
  await saveHistory(env, from, history, turn, text);
  await keepTraining(env, { from, channel: "sms", prompt: userText, reply: text, providers: [provider], model: modelFor(env, provider) });
  return { done: "ask", provider, text };
}

// A call is a compose session: talk it through, hang up, and the composed result comes back by text.
export async function onCallEnded(env, evt, deps = {}) {
  const call = evt.data?.call;
  const from = normalizeNumber(call?.remote_phone_number);
  if (!from || !ownerSet(env).has(from)) return { skipped: "not owner" };
  const entries = (evt.data?.transcript?.entries || []).filter((e) => e.text);
  if (!entries.length) return { skipped: "no transcript" };
  const transcript = entries.map((e) => `${e.party === "remote" ? "Jacob" : "Frostbox"}: ${e.text}`).join("\n");
  const provider = await pickProvider(env, from, env.CALL_PROVIDER || null);
  if (!provider) return { skipped: "no ai" };
  const askFn = deps.ask || ((p, o) => ask(env, p, o));
  const send = deps.sendText || ((o) => sendText(env, o));
  const text = await askFn(provider, { system: CALL_SYSTEM, messages: [{ role: "user", text: transcript }], maxTokens: 1200 });
  await send({ to: from, text: clip(text, 1600), idempotencyKey: `call-${call.id}` });
  await keepTraining(env, { from, channel: "call", prompt: transcript, reply: text, providers: [provider], model: modelFor(env, provider) });
  return { done: "call", provider, text };
}

async function pickProvider(env, from, wanted) {
  const on = configured(env);
  if (wanted && on.includes(wanted)) return wanted;
  const saved = await env.FROSTBOX?.get(`default:${from}`);
  if (saved && on.includes(saved)) return saved;
  if (env.DEFAULT_PROVIDER && on.includes(env.DEFAULT_PROVIDER)) return env.DEFAULT_PROVIDER;
  return on[0] || null;
}

async function loadImages(media, fetchImpl) {
  const out = [];
  for (const m of media || []) {
    if (!m.content_type?.startsWith("image/") || m.size > 5_000_000) continue;
    const res = await fetchImpl(m.url); // presigned, expires in an hour
    if (!res.ok) continue;
    const bytes = new Uint8Array(await res.arrayBuffer());
    let bin = "";
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    out.push({ mime: m.content_type, b64: btoa(bin) });
    if (out.length >= 3) break;
  }
  return out;
}

async function getHistory(env, from) {
  const raw = await env.FROSTBOX?.get(`hist:${from}`);
  return raw ? JSON.parse(raw) : [];
}

async function saveHistory(env, from, history, turn, answer) {
  if (!env.FROSTBOX) return;
  const next = [...history, { role: "user", text: turn.text || "[picture]" }, { role: "assistant", text: answer || "" }]
    .slice(-HISTORY_TURNS * 2);
  await env.FROSTBOX.put(`hist:${from}`, JSON.stringify(next), { expirationTtl: 7 * 86400 });
}

// Opt-in only: when TRAINING_OPT_IN is "true" and an R2 bucket is bound, keep the owner's own
// exchanges as JSONL for Frozen AI / FrozenGPT training. Nothing from other people is stored.
async function keepTraining(env, rec) {
  if (env.TRAINING_OPT_IN !== "true" || !env.TRAINING) return;
  const day = new Date().toISOString().slice(0, 10);
  const key = `frostbox/${day}/${Date.now()}-${crypto.randomUUID()}.jsonl`;
  await env.TRAINING.put(key, JSON.stringify({ ...rec, at: new Date().toISOString() }) + "\n",
    { httpMetadata: { contentType: "application/jsonl" } });
}

// ---------- Front end ----------
async function frontEnd(request, env, url) {
  const token = env.FROSTBOX_ADMIN_TOKEN;
  if (!token) return new Response("Set the FROSTBOX_ADMIN_TOKEN secret first.", { status: 503 });
  const cookie = request.headers.get("cookie") || "";
  const authed = cookie.split(/;\s*/).includes(`fb=${token}`) ||
    request.headers.get("authorization") === `Bearer ${token}`;
  if (url.pathname === "/" && request.method === "POST") {
    const form = await request.formData();
    if (form.get("token") === token) {
      return new Response(null, { status: 303, headers: { location: "/",
        "set-cookie": `fb=${token}; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=2592000` } });
    }
    return html(renderUI({ login: true, error: "Wrong token" }), 403);
  }
  if (!authed) return url.pathname === "/" ? html(renderUI({ login: true })) : json({ error: "sign in" }, 401);

  if (url.pathname === "/") {
    let convos = [], err = null;
    try { convos = await listConversations(env, 25); } catch (e) { err = String(e.message); }
    const ais = Object.keys(PROVIDERS).map((p) => ({ id: p, label: PROVIDERS[p].label, on: !!env[PROVIDERS[p].keyVar], model: modelFor(env, p) }));
    return html(renderUI({ ais, convos: Array.isArray(convos) ? convos : convos?.items || [], err,
      owners: [...ownerSet(env)], training: env.TRAINING_OPT_IN === "true" && !!env.TRAINING }));
  }
  if (url.pathname === "/api/ask" && request.method === "POST") {
    const { provider, text } = await request.json();
    const p = provider === "all" ? null : provider;
    if (provider === "all") {
      const res = {};
      await Promise.all(configured(env).map(async (q) => {
        try { res[q] = await ask(env, q, { system: SMS_SYSTEM, messages: [{ role: "user", text }] }); }
        catch (e) { res[q] = `error: ${e.message}`; }
      }));
      return json(res);
    }
    return json({ [p]: await ask(env, p, { system: SMS_SYSTEM, messages: [{ role: "user", text }] }) });
  }
  if (url.pathname === "/api/send" && request.method === "POST") {
    const { to, text } = await request.json();
    const r = await sendText(env, { to: normalizeNumber(to), text, idempotencyKey: crypto.randomUUID() });
    return json({ id: r?.id, status: r?.delivery_status });
  }
  return json({ error: "not found" }, 404);
}

const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { "content-type": "application/json" } });
const html = (s, status = 200) => new Response(s, { status, headers: { "content-type": "text/html; charset=utf-8",
  "content-security-policy": "default-src 'self'; script-src 'unsafe-inline'; style-src 'unsafe-inline'" } });
