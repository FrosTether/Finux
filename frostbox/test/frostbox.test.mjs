import test from "node:test";
import assert from "node:assert/strict";
import { parseCommand, normalizeNumber, clip } from "../src/router.js";
import { onText, onCallEnded } from "../src/index.js";
import { verifyInkbox } from "../src/inkbox.js";
import { ask } from "../src/ai.js";
import { createHmac } from "node:crypto";

const kv = () => { const m = new Map(); return { get: async (k) => m.get(k) ?? null, put: async (k, v) => m.set(k, v), delete: async (k) => m.delete(k), m }; };
const OWNER = "+14195550100";
const envBase = () => ({ OWNER_NUMBERS: "419-555-0100", XAI_API_KEY: "x", OPENAI_API_KEY: "o", DEFAULT_PROVIDER: "grok", FROSTBOX: kv(), INKBOX_PHONE_NUMBER_ID: "pn" });
const textEvt = (text, from = OWNER, media = null) => ({ id: "evt_1", event_type: "text.received",
  data: { text_message: { id: "t1", direction: "inbound", remote_phone_number: from, text, media } } });

test("parseCommand", () => {
  assert.deepEqual(parseCommand("grok what's up"), { kind: "ask", provider: "grok", text: "what's up" });
  assert.deepEqual(parseCommand("@ChatGPT: hi"), { kind: "ask", provider: "gpt", text: "hi" });
  assert.deepEqual(parseCommand("Claude, hi"), { kind: "ask", provider: "claude", text: "hi" });
  assert.deepEqual(parseCommand("all hello"), { kind: "all", text: "hello" });
  assert.deepEqual(parseCommand("use gemini"), { kind: "use", provider: "gemini" });
  assert.deepEqual(parseCommand("hello there"), { kind: "ask", provider: null, text: "hello there" });
  assert.equal(parseCommand("STOP").kind, "carrier");
  assert.equal(parseCommand("help").kind, "help");
});

test("normalizeNumber and clip", () => {
  assert.equal(normalizeNumber("(419) 555-0100"), OWNER);
  assert.equal(normalizeNumber("14195550100"), OWNER);
  assert.ok(clip("a".repeat(2000)).length <= 1500);
});

test("owner text goes to default AI and reply is sent", async () => {
  const env = envBase(); const sent = []; const asked = [];
  const r = await onText(env, textEvt("hi"), { sendText: async (o) => sent.push(o), ask: async (p, o) => { asked.push(p); return "yo"; } });
  assert.equal(r.provider, "grok");
  assert.deepEqual(sent[0], { to: OWNER, text: "yo", idempotencyKey: "reply-t1" });
  assert.equal(JSON.parse(await env.FROSTBOX.get(`hist:${OWNER}`)).length, 2);
});

test("prefix picks the AI and 'use' changes the default", async () => {
  const env = envBase(); const sent = [];
  const deps = { sendText: async (o) => sent.push(o), ask: async (p) => `from ${p}` };
  assert.equal((await onText(env, textEvt("gpt hi"), deps)).provider, "gpt");
  await onText(env, textEvt("use gpt"), deps);
  assert.equal((await onText(env, textEvt("plain"), deps)).provider, "gpt");
  assert.equal((await onText(env, textEvt("claude hi"), deps)).provider, "gpt"); // no Claude key -> falls back
});

test("all asks every connected AI", async () => {
  const env = envBase(); const sent = [];
  const r = await onText(env, textEvt("all hi"), { sendText: async (o) => sent.push(o), ask: async (p) => `ans ${p}` });
  assert.match(r.text, /Grok: ans grok/); assert.match(r.text, /ChatGPT: ans gpt/);
});

test("strangers and carrier keywords get nothing", async () => {
  const env = envBase(); const sent = [];
  const deps = { sendText: async (o) => sent.push(o), ask: async () => "x" };
  assert.equal((await onText(env, textEvt("hi", "+12125550199"), deps)).skipped, "not owner");
  assert.equal((await onText(env, textEvt("STOP"), deps)).skipped, "carrier keyword");
  assert.equal(sent.length, 0);
});

test("MMS picture is passed to the AI", async () => {
  const env = envBase(); let got;
  const media = [{ content_type: "image/png", size: 3, url: "https://s3.example/p.png" }];
  await onText(env, textEvt("what is this", OWNER, media), {
    sendText: async () => {}, ask: async (p, o) => { got = o.messages.at(-1); return "a cat"; },
    fetch: async () => new Response(new Uint8Array([1, 2, 3])),
  });
  assert.equal(got.images[0].mime, "image/png"); assert.equal(got.images[0].b64, "AQID");
});

test("call.ended composes from the transcript and texts it", async () => {
  const env = envBase(); const sent = [];
  const evt = { event_type: "call.ended", data: { call: { id: "c1", remote_phone_number: OWNER },
    transcript: { entries: [{ party: "remote", text: "write me a hello world in C" }] } } };
  const r = await onCallEnded(env, evt, { sendText: async (o) => sent.push(o), ask: async (p, o) => { assert.match(o.messages[0].text, /Jacob: write me/); return "C program: ..."; } });
  assert.equal(r.done, "call"); assert.equal(sent[0].idempotencyKey, "call-c1");
});

test("verifyInkbox matches the SDK's signature scheme", async () => {
  const body = new TextEncoder().encode('{"a":1}'); const secret = "whsec_abc"; const ts = String(Math.floor(Date.now() / 1000));
  const hex = createHmac("sha256", "abc").update(Buffer.concat([Buffer.from(`req1.${ts}.`), Buffer.from(body)])).digest("hex");
  const req = (sig) => new Request("https://x/hooks/inkbox", { method: "POST", headers: { "x-inkbox-signature": sig, "x-inkbox-request-id": "req1", "x-inkbox-timestamp": ts } });
  assert.equal(await verifyInkbox(req(`sha256=${hex}`), body, secret), true);
  assert.equal(await verifyInkbox(req(`sha256=${"0".repeat(64)}`), body, secret), false);
  assert.equal(await verifyInkbox(req(`sha256=${hex}`), body, ""), false);
});

test("provider request shapes", async () => {
  const calls = [];
  const fake = async (url, init) => { calls.push({ url, body: JSON.parse(init.body), headers: init.headers });
    const u = String(url);
    const j = u.includes("x.ai") ? { choices: [{ message: { content: "g" } }] }
      : u.includes("openai") ? { output: [{ content: [{ type: "output_text", text: "o" }] }] }
      : u.includes("anthropic") ? { content: [{ type: "text", text: "c" }] }
      : { candidates: [{ content: { parts: [{ text: "m" }] } }] };
    return new Response(JSON.stringify(j)); };
  const env = { XAI_API_KEY: "1", OPENAI_API_KEY: "2", ANTHROPIC_API_KEY: "3", GEMINI_API_KEY: "4" };
  const o = { system: "s", messages: [{ role: "user", text: "hi", images: [{ mime: "image/png", b64: "AQID" }] }] };
  assert.equal(await ask(env, "grok", o, fake), "g");
  assert.equal(await ask(env, "gpt", o, fake), "o");
  assert.equal(await ask(env, "claude", o, fake), "c");
  assert.equal(await ask(env, "gemini", o, fake), "m");
  assert.equal(calls[0].body.model, "grok-4.7");
  assert.equal(calls[1].body.input[0].content[0].type, "input_image");
  assert.equal(calls[2].body.messages[0].content[0].source.data, "AQID");
  assert.ok(calls[3].url.includes("gemini-3.8-flash:generateContent"));
  await assert.rejects(ask({}, "grok", o, fake), /no key/);
});
