# Temporal Beacon

A public UTC block clock that time travelers can sign against.

Every UTC minute the beacon seals a block: a hash chained to the block before, mixed with fresh randomness and the public [drand](https://drand.love) beacon, and signed by the witness key. Anyone can sign a block with their own device key and send it in as a **stamp**. The beacon records when each stamp arrived and seals it into the next block.

It ships with:

- **The API** (`worker/`): a Cloudflare Worker with one Durable Object that keeps the chain in order.
- **A verify page** at `/` and `/v/<stamp id>`, where anyone can sign a block or a Mandela entry.
- **A King Says plugin** (`plugin/kingsays-temporal.js`): one script tag adds a "Sign UTC Block" panel under the Launch Shift button.
- **The Mandela log**: signed "I remember this differently" entries, grouped by topic, append-only.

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

## API

Live at **https://temporal.finux.tech/beacon** (verify page) and `https://temporal.finux.tech/beacon/api/...`. Block 0 was sealed on 2026-12-26 at 20:46 UTC.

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
  "revises": "optional, id of your earlier Mandela entry",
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

## Run it

```bash
npm test
```

Deploy (needs a Cloudflare account): `npm run deploy`. Settings are in `worker/wrangler.toml`.

## Contributing

Open source under the MIT license. See [CONTRIBUTING.md](CONTRIBUTING.md).
