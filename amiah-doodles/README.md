# Amiah.Doodles

A small Steemit-style blog for Finux updates and releases, live at https://blog.finux.tech and https://doodles.finux.tech.
It is written from scratch: one Cloudflare Worker (`worker.js`) and one D1 database (`schema.sql`). It does not use Steemit's code or the Steem blockchain, and taps carry no payout.

## Sounds

Each post has a 4-second stereo sine wave. The first eight bytes of SHA-256(title, newline, body) each pick one of the nine tones used by wav.finux.tech, and each tone plays for half a second. The right channel runs 4 Hz above the left, like the Qoin.me tone. It is a public fingerprint of the post, not encryption.

## Author access

Only the author can post. A one-time `/claim#TOKEN` link creates the author key; the database holds hashes only. To issue a new link, store the SHA-256 of a random 64-character hex token:

    npx wrangler d1 execute amiah-doodles --remote --command "INSERT OR REPLACE INTO settings VALUES ('claim','<sha256 of token>')"

Visitor comments wait on `/desk` until approved.

## Run and deploy

    npx wrangler d1 execute amiah-doodles --local --file schema.sql
    npx wrangler dev
    npx wrangler deploy
