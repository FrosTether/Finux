# Grayson's Qoiner

The public page at gta.finux.tech: choose a `.frostchain` name, make a wallet and FrostQoin receive address on your own device, make a Lucia or Jason avatar, export a GTA VI story save at $0, and save a signed identity card. No login.

Based on Save Garage by NotHGM (https://github.com/NotHGM/save-garage)

This is an unofficial modified version of Save Garage's engine, not the official one. NotHGM doesn't make, check or support it. See NOTICE and CREDITS.md.

## What is true today

- The balance is always 0 QOIN. No verified FrostQoin main network exists, so the page never looks one up. Sending and payments don't exist here.
- Addresses follow the live frost-qore format (ML-DSA-87 spend keys). They may change before the main network opens.
- Names are held by the me.finux.tech server, not on chain.
- The Wownero address made with each wallet is a real main-network address.
- Spend keys exist in the page's memory while the wallet is made, then only in the locked vault file. They are never in the wallet file, the card or a save.
- A save can't hold a scanned face, a key or a QOIN balance. The scan shapes a drawn portrait, and the in-game look is one the game already has.
- No save exported here has been reloaded on a console.

## Build and test

```
npm ci
node build.mjs <save-garage checkout at 7bd60a4>   # leave the path out to keep the engine archive
FROSTGTA_WEB=<NILeonida- checkout>/story-editor/web npm test
FROSTGTA_WEB=... node test/browser.mjs <FrostAIGPT checkout at d62982c, npm ci run in server/frostchain-names>
```

`public/` is committed because the Worker serves it from a fixed commit. After changing `src/` or `engine/`, build and commit it too.

## Deploy

gta.finux.tech is the Cloudflare Worker `finux-frostgta`. Its main module is `worker/qoiner.mjs`, next to FrostGTA's own `worker.mjs` and files, which stay as they are. FrostGTA's home moved to `/frostgta`; its other addresses didn't change. `files.mjs` exports `FILES`, the contents of `worker/manifest.json`, and `COMMIT`, a pushed commit of this repository whose `public/` matches it.
