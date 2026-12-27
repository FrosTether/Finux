import { iso, blockHash, stampsRoot, verifyEd25519, ZERO } from "./core.js";

// Resolve a virtual clock against actual sealed windows. A delayed seal may
// cover many minutes, so never infer a block height from elapsed minutes.
export async function travel(beacon, req, json) {
  if (req.method !== "GET") return json({ error: "GET required" }, 405);
  const q = new URL(req.url).searchParams;
  const now = beacon.now();
  const head = await beacon.head();
  const tip = head?.height ?? -1;
  const context = { now: iso(now), tip };
  const empty = (mode, error, status = 200) =>
    json({ ...context, mode, block: null, error }, status);
  if (q.size > 1 || (q.size && !q.has("at") && !q.has("height")))
    return empty("invalid", "Use at or height, one time only.", 400);

  let h = tip;
  if (q.has("height")) {
    const raw = q.get("height");
    if (!/^(0|[1-9][0-9]{0,14})$/.test(raw))
      return empty("invalid", "Enter a nonnegative block height.", 400);
    h = Number(raw);
    if (h > tip) return empty("missing", "This block has not sealed.", 404);
  }
  if (q.has("at")) {
    const raw = q.get("at");
    const t = Date.parse(raw);
    if (!Number.isFinite(t) || ![iso(t), iso(t).replace(".000Z", "Z")].includes(raw))
      return empty("invalid", "Use UTC, e.g. 2026-12-27T09:00:00Z.", 400);
    context.at = iso(t);
    context.offset_ms = t - now;
    if (t > now) return empty("projection");
    if (!head || t >= Date.parse(head.to)) return empty("pending");
    let lo = 0, hi = tip;
    while (lo < hi) {
      const mid = Math.floor((lo + hi) / 2);
      const candidate = await beacon.blockAt(mid);
      if (!candidate) return empty("unavailable", "Gap in block storage.", 503);
      if (Date.parse(candidate.to) <= t) lo = mid + 1;
      else hi = mid;
    }
    h = lo;
  }
  if (tip < 0) return q.has("at") ? empty("before_genesis") : empty("pending");
  const block = await beacon.blockAt(h);
  if (!block) return empty("unavailable", "Missing block.", 503);
  if (context.at && Date.parse(context.at) < Date.parse(block.from))
    return h === 0 ? empty("before_genesis") : empty("unavailable", "Gap in coverage.", 503);
  const { pub } = await beacon.witness();
  const prev = h ? (await beacon.blockAt(h - 1))?.hash : ZERO;
  if (block.height !== h || block.prev !== prev ||
      block.stamps_count !== block.stamp_ids.length ||
      await blockHash(block) !== block.hash ||
      !await verifyEd25519(pub, block.sig, block.hash) ||
      await stampsRoot(block.stamp_ids) !== block.stamps_root)
    return empty("unavailable", "Block verification failed.", 503);
  return json({ ...context, mode: q.size ? "replay" : "latest", block,
    witness: pub, previous: h ? h - 1 : null, next: h < tip ? h + 1 : null });
}
