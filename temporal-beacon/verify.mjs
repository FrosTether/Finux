#!/usr/bin/env node
// Check a Temporal Beacon stamp yourself. No account, no frostchain or FrostQore key, no installs.
//   node verify.mjs <stamp id> [beacon url]
// Every hash and signature is recomputed here; the beacon's own verdict is not trusted.
import {
  canon, stampPayload, stampId, verifySig, verifyEd25519, blockHash, stampsRoot,
  commitOf, revealPayload, verdict,
} from "./worker/src/core.js";

export async function verifyStamp(id, base = "https://temporal.finux.tech/beacon", get = (u) => fetch(u)) {
  const api = async (p) => {
    const r = await get(base.replace(/\/$/, "") + "/api" + p);
    if (!r.ok) throw new Error(`${p}: HTTP ${r.status}`);
    return r.json();
  };
  const checks = [];
  const ok = (name, pass, detail = "") => { checks.push({ name, pass: !!pass, detail }); return !!pass; };

  const w = await api("/witness");
  const r = await api("/stamp/" + id);
  const s = r.stamp;
  const payload = stampPayload(s.payload);

  ok("stamp id matches its contents", (await stampId(payload, s.sig)) === id);
  ok(`signer's ${payload.alg} signature`, await verifySig(payload.alg, payload.pub, s.sig, canon(payload)));

  const checkBlock = async (b, label) => {
    ok(`${label}: hash`, (await blockHash(b)) === b.hash, `block ${b.height}`);
    ok(`${label}: witness signature`, await verifyEd25519(w.pub, b.sig, b.hash), `block ${b.height}`);
  };

  if (r.sealed_in) {
    const b = r.sealed_in;
    await checkBlock(b, "block holding the stamp");
    ok("stamp is inside that block", b.stamp_ids.includes(id) && (await stampsRoot(b.stamp_ids)) === b.stamps_root);
    ok("arrival is inside the block's window", Date.parse(b.from) <= Date.parse(s.arrival) && Date.parse(s.arrival) < Date.parse(b.to));
    ok("witness receipt signature", await verifyEd25519(w.pub, s.witness_sig, canon({ id, arrival: s.arrival, window_from: b.from })));
  } else {
    ok("stamp sealed into a block", false, "not sealed yet; try again in a minute");
  }

  if (r.quoted_block) {
    const q = r.quoted_block;
    await checkBlock(q, "quoted block");
    if (r.sealed_in && q.height >= r.sealed_in.height) {
      // Time slip claim: walk the chain from the stamp's block to the quoted one.
      const chain = (await api(`/chain?from=${r.sealed_in.height}&to=${q.height}`)).blocks;
      let linked = chain.length === q.height - r.sealed_in.height + 1;
      for (let i = 1; linked && i < chain.length; i++) linked = chain[i].prev === chain[i - 1].hash && (await blockHash(chain[i])) === chain[i].hash;
      ok("quoted block's hash depends on the stamp's block", linked, `${chain.length} linked blocks`);
    }
  }

  if (payload.sealed) {
    if (r.reveal) ok("revealed text matches the commitment", commitOf(r.reveal.salt, r.reveal.text) === payload.commit &&
      await verifySig(payload.alg, payload.pub, r.reveal.sig, canon(revealPayload({ id, salt: r.reveal.salt, text: r.reveal.text }))));
    else ok("text is sealed with fOTR (not revealed)", true, `${payload.sealed.to.length} reader(s), commitment ${payload.commit.slice(0, 16)}…`);
  }

  const v = verdict({ ...s, block_height: r.sealed_in ? r.sealed_in.height : null }, r.quoted_block, null);
  return { id, verdict: v, checks, all_pass: checks.every((c) => c.pass), drand: r.sealed_in && r.sealed_in.drand };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [id, base] = process.argv.slice(2);
  if (!/^[0-9a-f]{64}$/.test(id || "")) {
    console.log("usage: node verify.mjs <stamp id> [beacon url]");
    process.exit(2);
  }
  const out = await verifyStamp(id, base);
  for (const c of out.checks) console.log(`${c.pass ? "PASS" : "FAIL"}  ${c.name}${c.detail ? "  (" + c.detail + ")" : ""}`);
  console.log(`\n${out.verdict.title}\n${out.verdict.detail}`);
  if (out.drand) console.log(`\nThe block holding it mixed in drand round ${out.drand.round}; anyone can look that round up at drand.love.`);
  process.exit(out.all_pass ? 0 : 1);
}
