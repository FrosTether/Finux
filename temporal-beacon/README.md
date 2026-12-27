# Temporal Beacon

A public UTC block clock that time travelers can sign against.

Every UTC minute the beacon seals a block: a hash chained to the block before, mixed with fresh randomness and the public [drand](https://drand.love) beacon, and signed by the witness key. Anyone can sign a block with their own device key and send it in as a **stamp**. The beacon records when each stamp arrived and seals it into the next block.

It ships with:

- **The API** (`worker/`): a Cloudflare Worker with one Durable Object that keeps the chain in order.
- **A verify page** at `/` and `/beacon/v/<stamp id>`. Sign memories separately at `/mandela`.
- **A King Says plugin** (`plugin/kingsays-temporal.js`): one script tag adds a "Sign UTC Block" panel under the Launch Shift button.
- **The Mandela log**: signed "I remember this differently" entries, grouped by topic, append-only.
- **fOTR encryption**: the text of a stamp or memory can be sealed so only the signer and chosen readers can read it, while its time proof stays public.
- **Plain or FrostQore keys**: sign with a plain Ed25519 key (no account) or a post-quantum ML-DSA-87 key, the key type FrostQore uses.
- **A standalone verifier** (`verify.mjs`): anyone can check a stamp's time without trusting the beacon.
- **The Time Travelers Portal** (`portal/index.html`, live at temporal.finux.tech/portal): the King Says Time Machine layout, signing into the current UTC block, Unix time, free signing and paid API keys for companies.
- **Traveler names**: a key can claim one name, first come. "John Titor" is held for a key that has a stamp rated "Submitted before this block existed". A name is never proof of identity.

> This project detects and records proofs. It does not make time travel possible, and the Mandela log does not change the past.

## What a stamp can prove

| Verdict | Meaning |
|---|---|
| **Present** | The signer quoted a block that already existed, so they signed after that block was sealed and before the witness received the stamp. That pins the signature to a UTC window about a minute wide. |
| **Awaiting** | The quoted block hash doesn't exist yet. A traveler from the future quotes a block hash from their own time. Until a block with that hash is produced, the stamp proves nothing. |
| **Submitted before this block existed** (time slip) | The signer quoted a block whose hash chains over the very block that holds their stamp. Nobody could compute that hash when the stamp arrived. It is evidence of knowing the future, or of a dishonest witness. |

### Why a time slip is hard to fake

- Each block's hash depends on the block before it, so block N+k can't exist until block N, with your stamp inside, has been sealed.
- Each block mixes in 32 fresh random bytes and the latest drand round, so even the witness can't work out a future hash ahead of time.
- Once an hour the block hash is anchored to Bitcoin through OpenTimestamps (`GET /api/anchor/:height` returns the `.ots` file), so the witness can't quietly rewrite old blocks or slip a stamp into one later.

What it can't rule out: a witness that is running with a fake clock from the start. Anchors and drand rounds are the outside checks on that.

## Virtual time traveler

GET /beacon/api/v1/travel returns the latest signed block. Use one selector to replay a window.

- `?height=0` selects genesis.
- `?at=2026-12-27T09:00:00Z` selects the window containing a UTC instant, including its start and excluding its end. Optional milliseconds use three digits.
- Follow previous and next as height selectors. Null marks the edge of recorded history.

The Worker checks the selected hash, witness signature, stamp count and root, and previous hash link. A replay shows the entire sealed window, including stamps later in that window. This does not reconstruct external events. Use an independently trusted witness key for independent verification.

Responses without blocks distinguish before_genesis, pending and projection. Future queries return a time difference in milliseconds (offset_ms), with no proof. Invalid queries return 400, missing heights 404, unsupported methods 405 and failed block checks 503.

Deploy from temporal-beacon with npm run deploy to the existing temporal-beacon Worker in the finux.tech account. Preserve its BEACON binding and main object. Compare /beacon/api/witness and an existing block before and after deployment. Check the root, /mandela, /portal and a known /beacon/v/ link.

## API

Live at **https://temporal.finux.tech/portal** (Time Travelers Portal), **https://temporal.finux.tech/beacon** (verify page) and `https://temporal.finux.tech/beacon/api/...`. Block 0 was sealed on 2026-12-26 at 20:46 UTC.

| Method | Path | What it does |
|---|---|---|
| GET | `/api/latest` | Newest sealed block |
| GET | `/api/block/:height` | Block by height |
| GET | `/api/hash/:hash` | Block by hash |
| GET | `/api/chain?from=&to=` | Up to 500 blocks |
| GET | `/api/witness` | Witness public key |
| POST | `/api/stamp` | Send a signed stamp |
| GET | `/api/stamp/:id` | Stamp, the block that holds it, the quoted block, and the verdict |
| GET | `/api/mandela/topics` | Mandela log topics |
| GET | `/api/mandela/:slug` | Entries for one topic, oldest first |
| GET | `/api/anchor/:height` | OpenTimestamps proof for an hourly block |

### A stamp

```json
{
  "v": 1,
  "alg": "Ed25519",
  "pub": "<base64url raw public key>",
  "quote": "<64 hex block hash>",
  "msg": "up to 1024 characters",
  "client_utc": "2026-12-26T20:31:04.120Z",
  "topic": "optional, Mandela log only",
  "revises": "optional, id of your own earlier stamp (an edit; see the time calendar)",
  "target": "optional, the time you mean, ISO UTC like 2030-07-04T12:00:00Z (a claim, not proof)",
  "sig": "<base64url Ed25519 signature>"
}
```

`sig` signs the canonical JSON of every field except `sig` (keys sorted, no spaces, empty fields left out). See `canon()` in `worker/src/core.js`. The stamp id is `sha256(canon(payload) + "." + sig)`.

Ed25519 is used today because browsers and Workers can do it with no libraries. Every stamp carries `alg`, so ML-DSA-87 (FrostQore) can be added later without breaking old stamps.

## King Says plugin

```html
<script src="https://temporal.finux.tech/beacon/plugin.js" data-api="https://temporal.finux.tech/beacon"></script>
```

- Finds the **Launch Shift** button and puts the panel under it, styled to match the Time Machine page. Leave the hash box empty to sign the current block; paste a hash to quote a block from another time.
- Uses the "Your intention" text as the stamp message.
- The device key is made by the browser and kept in IndexedDB. It can't be exported.
- Voice: pass each final transcript to `TemporalBeacon.onTranscript(text)`. "stamp …", "sign block …" or "I am here" signs the current block.
- JavaScript: `TemporalBeacon.stamp(msg, quote)`, `TemporalBeacon.mandela(topic, memory, revisesId)`, `TemporalBeacon.latest()`.
- `plugin/demo.html` is a copy of the Time Machine layout for trying it.

## The Mandela log

People sign how they remember something, under a topic. Entries are tied to the UTC block they signed, so later anyone can see what was recorded and when. To change your memory, send a new entry with `revises` set to your earlier entry's id; the old entry stays. Only the same device key can revise an entry. There is no edit or delete endpoint.

## The time calendar

The portal has a calendar. When you launch a shift you can pick a date and time (UTC); it is signed into the stamp as `target`, the time you mean. It is the signer's claim, not proof.

Anyone can view time: `GET /api/day/YYYY-MM-DD` lists what was signed on that UTC day and what travelers aimed at it, and `GET /api/signer/:pub` lists one key's entries. No key or account needed.

Only proven time travelers can edit time. An edit is a new signed stamp with `revises` set to the signer's own earlier stamp, and the beacon accepts it only from a key that already has a stamp rated "Submitted before this block existed". The original never changes and links to its edits. (Mandela log revisions stay open to the entry's own signer.)

## Run it

```bash
npm test
```

Deploy (needs a Cloudflare account): `npm run deploy`. Settings are in `worker/wrangler.toml`.

## Encryption (fOTR seal)

Tick "Encrypt with fOTR" and the text never reaches the beacon. Your device:

1. Makes an fOTR identity the first time (ML-KEM-1024 + X25519, the same key layout and fingerprint as `crates/qoin-fotr` in FrostQore).
2. Picks a fresh content key, encrypts the padded text with XChaCha20 and tags it with SHA3, using fOTR v2's key derivation (`FOTR2/` labels).
3. Wraps that key to you and up to 4 readers with a hybrid ML-KEM-1024 + X25519 exchange, so breaking it needs both broken.
4. Publishes only the sealed copy and a commitment to the text.

The stamp's time proof doesn't change. Later the signer can **reveal** the text; anyone can check it matches the commitment that was public from the start. Readers share their fOTR ID (2134 characters) to be sealed to.

This is a one-shot (offline) use of fOTR's building blocks, not the interactive fOTR channel: there is no ratchet, and because stamps are signed, sealed stamps are not deniable. Neither fOTR nor this seal has had an outside review yet.

## Check a stamp yourself

No account, no frostchain or FrostQore key, nothing to install beyond Node:

```bash
node verify.mjs <stamp id>
```

It fetches only public data and recomputes the stamp id, the signer's signature, the block hashes, the witness signatures, the chain links for a time-slip claim, and any reveal.

## Plans

- **Free:** read and verify everything; sign up to 30 stamps an hour per network.
- **Company:** an API key for commercial use, up to 600 stamps a minute. Keys are issued automatically after a Stripe payment and switched off if the subscription ends. Only a hash of each key is stored. See [API-TERMS.md](API-TERMS.md).

Turning sales on needs three settings on the Worker: `CHECKOUT_URL` (a Stripe Payment Link whose success page is `https://temporal.finux.tech/portal?session_id={CHECKOUT_SESSION_ID}`), `COMPANY_PRICE` (shown on the portal), and the secret `STRIPE_WEBHOOK_SECRET` (for a webhook to `/beacon/api/stripe/webhook` sending `checkout.session.completed` and `customer.subscription.deleted`).

## Contributing

Open source under the MIT license. See [CONTRIBUTING.md](CONTRIBUTING.md).
