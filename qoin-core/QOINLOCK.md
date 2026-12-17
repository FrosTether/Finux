# QoinLock — proposed wallet onboarding and authorization policy

Status: design proposal; not active in consensus, not implemented in wallet UI, not for real funds. Preserve PQ09/PQ11/LAB12 vault formats and existing identities. No automatic migration or secret export.

## User experience
- Generate keys on-device with the OS cryptographic random generator; no audio, alias, password or biometrics as key entropy.
- Offer an optional canonical .qoin.me alias. Local name creation is not a global reservation. Never require an email address, World ID, phone number or identity scan.
- Use Android device credential/biometric authentication to unlock an encrypted local wallet. This is a local access control, not a consensus authorization or proof of humanity. Do not claim hardware-backed ML-DSA signing unless actually supported.
- Provide an opt-in QoinLock protected wallet policy: three independently generated ML-DSA-87 keys (daily device A, portable offline authorizer B, recovery C); any two distinct keys are required to authorize spending and policy updates. Default daily pair A+B, loss of A recovered by B+C, loss of B by A+C. Loss of two keys means loss of access. Never auto-create a single backup containing all three secrets.
- Portable encrypted .qoinlock authorizer file is a GPG-inspired new format, not OpenPGP-compatible. B should remain on a separate offline device or removable storage, not in the daily device's persistent storage. C is a separate encrypted offline backup. Verify restore before depositing funds; show key roles and fingerprint; provide public watch-only export.
- Offer simple single-key mode with explicit weaker security disclosure until protected mode has passed all integration gates. Do not silently downgrade protected wallets.

## Protocol requirements before implementation
- A policy commits to exactly three distinct valid ML-DSA-87 public keys, threshold 2, explicit network/version and canonical serialization. Use audited library implementations and reject invalid encoding. No generic caller-selected signature algorithms.
- Each signer independently displays and authorizes the exact canonical transaction: chain ID, policy ID and version, input references or nullifiers, recipients, amounts (where visible to authorized signers), fees, expiry and change. Bind all fields to a domain-separated signed transcript; verify two distinct authorized signatures for the same transcript. Enforce input ownership, conservation, replay protection and spent-state checks at validators. Never use server-provided recipient summaries without independent parsing.
- Policy rotation must itself satisfy the current threshold, be bound to current policy state, reject stale or replayed requests, and be handled under reorg rules. No central reset authority. Define recovery and migration for existing output types; do not relabel existing single-key outputs as protected.
- Explicitly separate portable backup encryption from signing authority. Use a reviewed versioned envelope, authenticated encryption, unique random salts/nonces, bounded memory-hard password KDF parameters and authenticated metadata. Threat-model offline guessing, malicious imports, truncation, rollback, substitution and backups stored together. Choose exact format only after review and cross-platform test vectors. Never send secrets to a server.
- Two public signatures and stable policy keys can link transactions; do not ship this transparent prototype as Graysend privacy. Private authorization must prove the threshold under the chosen privacy construction without revealing a stable policy identifier or signer keys. Independent review required.
- Optional World ID or other proof of personhood can be considered for separate voluntary services only. Never make mining, receiving, recovery or spending depend on third-party identity verification.

## Acceptance gates
1. Device onboarding, offline B/C backup and independent recovery drills; no secrets in logs, clipboard or telemetry.
2. Reject one signature, duplicate signer, wrong policy, wrong network, modified recipient/fee, malformed encodings, expired/replayed orders and unauthorized rotations.
3. Test loss of each single key and explicit failure on loss of two; prove existing backups continue to restore without silent downgrade.
4. Test hostile imports, KDF resource bounds, device lock/biometric changes, failed backups, and cross-platform file round trips.
5. Integrate into independently validating nodes, exercise reorgs and competing spends; review privacy implications and obtain independent security audit before enabling real funds.
