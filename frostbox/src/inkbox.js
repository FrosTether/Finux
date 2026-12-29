// Small Inkbox REST client for Workers (the official SDK needs node:crypto/http2).
// Endpoints mirror @inkbox/sdk 0.7.64: {base}/api/v1/phone/...

function base(env) {
  return `${(env.INKBOX_BASE_URL || "https://inkbox.ai").replace(/\/$/, "")}/api/v1`;
}

async function call(env, method, path, body, extraHeaders = {}, fetchImpl = fetch) {
  const res = await fetchImpl(`${base(env)}${path}`, {
    method,
    headers: { "X-API-Key": env.INKBOX_API_KEY, accept: "application/json",
      ...(body ? { "content-type": "application/json" } : {}), ...extraHeaders },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`inkbox ${method} ${path} ${res.status}: ${text.slice(0, 300)}`);
  return text ? JSON.parse(text) : null;
}

export function sendText(env, { to, text, mediaUrls, idempotencyKey }, fetchImpl) {
  if (!env.INKBOX_PHONE_NUMBER_ID) throw new Error("INKBOX_PHONE_NUMBER_ID is not set");
  const body = { to, text };
  if (mediaUrls?.length) body.media_urls = mediaUrls;
  return call(env, "POST", `/phone/numbers/${env.INKBOX_PHONE_NUMBER_ID}/texts`, body,
    idempotencyKey ? { "Idempotency-Key": idempotencyKey } : {}, fetchImpl);
}

export function listConversations(env, limit = 20, fetchImpl) {
  return call(env, "GET", `/phone/numbers/${env.INKBOX_PHONE_NUMBER_ID}/texts/conversations?limit=${limit}`, null, {}, fetchImpl);
}

export function listNumbers(env, fetchImpl) {
  return call(env, "GET", `/phone/numbers`, null, {}, fetchImpl);
}

// Inkbox signs: hex(HMAC-SHA256(key, `${requestId}.${timestamp}.` + rawBody)), header "sha256=<hex>".
export async function verifyInkbox(request, rawBody, secret, nowMs = Date.now()) {
  if (!secret) return false;
  const sig = request.headers.get("x-inkbox-signature") || "";
  const reqId = request.headers.get("x-inkbox-request-id") || "";
  const ts = request.headers.get("x-inkbox-timestamp") || "";
  if (!sig.startsWith("sha256=")) return false;
  const tsNum = Number(ts);
  if (Number.isFinite(tsNum) && tsNum > 0) {
    const tsMs = tsNum < 1e12 ? tsNum * 1000 : tsNum;
    if (Math.abs(nowMs - tsMs) > 10 * 60 * 1000) return false;
  }
  const key = secret.startsWith("whsec_") ? secret.slice(6) : secret;
  const enc = new TextEncoder();
  const k = await crypto.subtle.importKey("raw", enc.encode(key), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const prefix = enc.encode(`${reqId}.${ts}.`);
  const msg = new Uint8Array(prefix.length + rawBody.length);
  msg.set(prefix, 0);
  msg.set(rawBody, prefix.length);
  const mac = new Uint8Array(await crypto.subtle.sign("HMAC", k, msg));
  const hex = [...mac].map((b) => b.toString(16).padStart(2, "0")).join("");
  return timingSafeEqual(hex, sig.slice(7));
}

function timingSafeEqual(a, b) {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}
