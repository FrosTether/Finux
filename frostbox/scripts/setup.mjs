// One-time wiring of your Inkbox relay to the deployed Frostbox Worker.
// Run from the frostbox folder:  node scripts/setup.mjs https://frostbox.<you>.workers.dev [identity-handle] [--rotate]
// It reads INKBOX_API_KEY from your shell, and writes secrets straight into Cloudflare,
// so no key is ever printed.
import { Inkbox } from "@inkbox/sdk";
import { spawnSync } from "node:child_process";

const args = process.argv.slice(2);
const workerUrl = args.find((a) => a.startsWith("https://"));
const handle = args.find((a) => !a.startsWith("https://") && !a.startsWith("--"));
const rotate = args.includes("--rotate");
if (!workerUrl) { console.error("Give the Worker URL, e.g. https://frostbox.example.workers.dev"); process.exit(1); }
if (!process.env.INKBOX_API_KEY) { console.error("INKBOX_API_KEY is not set in this shell."); process.exit(1); }

const putSecret = (name, value) => {
  const r = spawnSync("npx", ["wrangler", "secret", "put", name], { input: value, stdio: ["pipe", "inherit", "inherit"] });
  if (r.status !== 0) throw new Error(`wrangler secret put ${name} failed`);
};

const inkbox = new Inkbox();
let identity;
if (handle) identity = await inkbox.getIdentity(handle);
else {
  for (const s of await inkbox.listIdentities()) {
    const id = await inkbox.getIdentity(s.agentHandle);
    if (id.phoneNumber) { identity = id; break; }
  }
}
if (!identity?.phoneNumber) { console.error("No Inkbox identity with a phone number found. Pass its handle as the second argument."); process.exit(1); }
const pn = identity.phoneNumber;
console.log(`Using ${identity.agentHandle}, number ${pn.number ?? pn.phoneNumber ?? pn.id} (SMS ${pn.smsStatus ?? "unknown"})`);

putSecret("INKBOX_API_KEY", process.env.INKBOX_API_KEY);
putSecret("INKBOX_PHONE_NUMBER_ID", pn.id);

const status = await identity.getSigningKeyStatus();
if (status.configured && !rotate) {
  console.log("This identity already has a webhook signing key, and making a new one would break anything else using it.");
  console.log("Run: npx wrangler secret put INKBOX_WEBHOOK_SECRET   and paste that existing key, or rerun with --rotate.");
} else {
  const key = await identity.createSigningKey();
  putSecret("INKBOX_WEBHOOK_SECRET", key.signingKey);
}

const hook = `${workerUrl.replace(/\/$/, "")}/hooks/inkbox`;
const subs = await inkbox.webhooks.subscriptions.list({ agentIdentityId: identity.id });
if ((subs.items ?? subs).some((s) => s.url === hook)) console.log("Webhook already points at Frostbox.");
else {
  await inkbox.webhooks.subscriptions.create({ agentIdentityId: identity.id, url: hook, eventTypes: ["text.received", "call.ended"] });
  console.log(`Inkbox now sends texts and finished calls to ${hook}`);
}
console.log("Done. Text the number START once from your cell, then text: help");
