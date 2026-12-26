// Temporal Beacon core: UTC block chain, signed stamps, and the verdict logic.
// Zero dependencies. Runs in Cloudflare Workers and in Node 20+ (WebCrypto Ed25519).

const te = new TextEncoder();
const subtle = globalThis.crypto.subtle;

export const BLOCK_MS = 60_000;          // one UTC block per minute
export const MAX_MSG = 1024;             // characters in a stamp message
export const MAX_STAMPS_PER_BLOCK = 2000;
export const ZERO = "0".repeat(64);

// ---------- encoding helpers ----------
export function b64uEnc(bytes) {
  let s = "";
  for (const b of new Uint8Array(bytes)) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
export function b64uDec(str) {
  const s = atob(str.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((str.length + 3) % 4));
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}
export const hex = (bytes) => [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, "0")).join("");
export const hexDec = (h) => Uint8Array.from(h.match(/../g).map((x) => parseInt(x, 16)));
export const isHex64 = (s) => typeof s === "string" && /^[0-9a-f]{64}$/.test(s);

// Canonical JSON: sorted keys, no spaces. Both sides sign exactly this string.
export function canon(v) {
  if (v === null || typeof v !== "object") return JSON.stringify(v);
  if (Array.isArray(v)) return "[" + v.map(canon).join(",") + "]";
  return "{" + Object.keys(v).sort().filter((k) => v[k] !== undefined)
    .map((k) => JSON.stringify(k) + ":" + canon(v[k])).join(",") + "}";
}

export async function sha256(data) {
  return hex(await subtle.digest("SHA-256", typeof data === "string" ? te.encode(data) : data));
}

export const iso = (ms) => new Date(ms).toISOString();
export const floorBlock = (ms) => Math.floor(ms / BLOCK_MS) * BLOCK_MS;

// ---------- Ed25519 ----------
// alg field is kept in every stamp so ML-DSA-87 (FrostQore) can be added later
// without breaking old stamps.
export const ALG = "Ed25519";

export async function verifyEd25519(pubB64u, sigB64u, message) {
  try {
    const key = await subtle.importKey("raw", b64uDec(pubB64u), { name: "Ed25519" }, false, ["verify"]);
    return await subtle.verify({ name: "Ed25519" }, key, b64uDec(sigB64u), te.encode(message));
  } catch {
    return false;
  }
}

export async function signEd25519(privateKey, message) {
  return b64uEnc(await subtle.sign({ name: "Ed25519" }, privateKey, te.encode(message)));
}

export async function newWitnessKey() {
  const kp = await subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"]);
  return {
    jwk: await subtle.exportKey("jwk", kp.privateKey),
    pub: b64uEnc(await subtle.exportKey("raw", kp.publicKey)),
  };
}
export async function importWitness(jwk) {
  return subtle.importKey("jwk", jwk, { name: "Ed25519" }, false, ["sign"]);
}

// ---------- blocks ----------
// The fields that go into a block's hash. sig and stamp ids are kept beside it.
export function blockBody(b) {
  return {
    v: 1,
    height: b.height,
    from: b.from,             // ISO, start of the window (inclusive)
    to: b.to,                 // ISO, end of the window (exclusive)
    prev: b.prev,             // hash of the block before
    entropy: b.entropy,       // 32 random bytes picked when the block is sealed
    drand: b.drand,           // public drand round mixed in, or null
    stamps_root: b.stamps_root,
    stamps_count: b.stamps_count,
    sealed_at: b.sealed_at,   // ISO ms, when the witness sealed it
  };
}
export async function blockHash(b) {
  return sha256(canon(blockBody(b)));
}

// Hash chain over the stamp ids received in a window, in arrival order.
export async function stampsRoot(ids) {
  let acc = ZERO;
  for (const id of ids) acc = await sha256(acc + id);
  return acc;
}

// ---------- stamps ----------
// What the traveler signs.
export function stampPayload(s) {
  return {
    v: 1, alg: s.alg || ALG, pub: s.pub, quote: s.quote, msg: s.msg, client_utc: s.client_utc,
    topic: s.topic || undefined,       // Mandela log: what the memory is about
    revises: s.revises || undefined,   // Mandela log: id of the signer's earlier entry
  };
}

export const MAX_TOPIC = 120;
// "The Berenstain Bears!" -> "the-berenstain-bears"
export function topicSlug(t) {
  return String(t).normalize("NFKD").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80);
}

export function checkStampShape(s) {
  if (!s || typeof s !== "object") return "body must be JSON";
  if ((s.alg || ALG) !== ALG) return "only Ed25519 is accepted right now";
  if (typeof s.pub !== "string" || s.pub.length < 40 || s.pub.length > 50) return "pub must be a base64url Ed25519 public key";
  if (!isHex64(s.quote)) return "quote must be a 64-character lowercase hex block hash";
  if (typeof s.msg !== "string" || s.msg.length > MAX_MSG) return `msg must be text up to ${MAX_MSG} characters`;
  if (s.client_utc !== undefined && (typeof s.client_utc !== "string" || s.client_utc.length > 40)) return "client_utc must be an ISO string";
  if (typeof s.sig !== "string" || s.sig.length > 100) return "sig must be a base64url signature";
  if (s.topic !== undefined && (typeof s.topic !== "string" || !s.topic.trim() || s.topic.length > MAX_TOPIC || !topicSlug(s.topic))) return `topic must be text up to ${MAX_TOPIC} characters`;
  if (s.revises !== undefined && !isHex64(s.revises)) return "revises must be a stamp id";
  if (s.revises !== undefined && s.topic === undefined) return "revises needs a topic";
  return null;
}

export async function stampId(payload, sig) {
  return sha256(canon(payload) + "." + sig);
}

// ---------- the verdict ----------
// stamp:   stored stamp { id, payload, arrival, block_height | null }
// quoted:  the block whose hash equals payload.quote, or null
// latest:  the newest sealed block
export function verdict(stamp, quoted, latest) {
  const sealedIn = stamp.block_height;
  if (!quoted) {
    return {
      status: "awaiting",
      title: "Quoted block does not exist yet",
      detail: `No block up to height ${latest ? latest.height : 0} has this hash. If a block with this hash is ever produced, this stamp becomes a time-slip proof. Until then it proves nothing.`,
    };
  }
  if (sealedIn === null || sealedIn === undefined) {
    // Not sealed yet. Any quoted block that exists now was sealed before arrival.
    return {
      status: "present_pending",
      title: "Present (waiting to be sealed)",
      detail: `Signed after block ${quoted.height} existed (${quoted.sealed_at}) and received at ${stamp.arrival}. It will be sealed into the next block.`,
      window: { after: quoted.sealed_at, before: stamp.arrival },
    };
  }
  if (quoted.height < sealedIn && Date.parse(quoted.sealed_at) <= Date.parse(stamp.arrival)) {
    return {
      status: "present",
      title: "Present at this UTC moment",
      detail: `Signed after block ${quoted.height} was sealed (${quoted.sealed_at}) and received at ${stamp.arrival}. Sealed into block ${sealedIn}.`,
      window: { after: quoted.sealed_at, before: stamp.arrival },
    };
  }
  // quoted.height >= sealedIn: the quoted block's hash chains over the block that
  // holds this stamp, so it could not be computed until after the stamp arrived.
  return {
    status: "time_slip",
    title: "Submitted before this block existed",
    detail: `This stamp was received at ${stamp.arrival} and sealed into block ${sealedIn}. It quotes block ${quoted.height}, sealed at ${quoted.sealed_at}, whose hash depends on block ${sealedIn}. Nobody could know that hash when the stamp arrived, unless they had seen the future or controlled the witness.`,
    gap_ms: Date.parse(quoted.sealed_at) - Date.parse(stamp.arrival),
  };
}
