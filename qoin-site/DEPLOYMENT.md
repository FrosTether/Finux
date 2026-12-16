# QOIN homepage and release policy

Canonical public URL: https://qoin.finux.tech/

Deploy only the qoin-site directory as a static website. Do not expose the private repository, build logs, wallets, keys, or test fixtures. Configure the hosting provider's custom domain for qoin.finux.tech and verify DNS, HTTPS and the canonical URL. Do not overwrite existing finux.tech or get.finux.tech records. Hosting deployment requires authorized domain/hosting access; this commit does not modify DNS.

## Mainnet security gates

- Require standardized post-quantum spending authorization from genesis: ML-DSA-87, no classical-only fallback.
- Enforce ownership, conservation, replay protection, double-spend resistance and persistent consensus state on every independently operated validator.
- Use cryptographic RNG for keys. Q1337, timing, waveform and compression metadata are public and are not secret entropy.
- Complete and independently review Graysend privacy proofs and WavZ disclosure. A transparent test ledger is not a private-payment implementation.
- Implement authenticated epoch migration with independent recovery; leap-day retirement must not strand offline holders. Urgent security upgrades must remain possible at any date.
- Evaluate quantum attack economics against proof of work and hash commitments. Signatures alone cannot secure a chain against consensus attacks.
- Verify native Android builds, dependencies, release signing, backup recovery and upgrade behavior; run fuzzing, cross-implementation vectors, distributed adversarial testing and independent audit before real funds.
- No mainnet launch, investment claims, real-money deposits or quantum-proof guarantees until release gates are satisfied.

The Android private alpha is developed on pq07-android-private-alpha until it compiles and passes appropriate testing. No private signing keys belong in Git.
