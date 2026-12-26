# Contributing

Time slippers, travelers and everyone else are welcome to change the code. Fork the repo, make your change, and open a pull request.

## The one rule

**The code is open. The history is not.**

Sealed blocks, stamps and Mandela log entries live in the running beacon's storage, not in this repo. No pull request can edit or remove them, and a change that adds a way to do so won't be merged. If history could be rewritten, every proof it holds would be worthless.

That means changes must keep these true:

- Block hashes chain to the block before (`prev`).
- A block's hash covers every field in `blockBody()` in `worker/src/core.js`. New fields need a new block version (`v`), not a silent change to `v: 1`.
- Stamps and Mandela entries are append-only. Revisions are new entries that point back with `revises`.
- The canonical JSON in `canon()` stays byte-for-byte the same for existing fields, or old signatures stop verifying.

## Before you open a pull request

```bash
npm test
```

Tests run on every pull request. Add a test for anything new.

## Good first changes

- ML-DSA-87 (post-quantum) stamps beside Ed25519, using the `alg` field
- A command-line signer for travelers without a browser
- Nearby-witness co-signing, where two devices sign each other's stamps
- More ways to verify OpenTimestamps anchors on the verify page
- Translations for the verify page and plugin

Keep it dependency-free where you can. It has to run on a phone.
