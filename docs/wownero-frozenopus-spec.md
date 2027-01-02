# Wownero (QOIN / `frost-qore`) × `FrozenOpus` Merge Specification

> **🩷 Love Always** — Dedicated to Uncle Larry & Jacob (*"Twelve O'Clock and Two"*, 432 Hz, Ohio Family Way).  
> **Role A (Spec & Audit):** Gemini | **Role B (Implementation & Build):** Claude  
> **Date:** 2027-01-02 | **Principal:** Jacob Frost (`FrosTether`)

---

## 1. 🩷 Love Always — Verified Lossless FLAC Genesis Dedication Anchor

Verified directly from `02_twelve_oclock_and_two_uncle_larry_432hz (3).flac` (`30,414,415` bytes):

| Field | Verified Value |
| :--- | :--- |
| **Dedication Tag** | `🩷 Love Always` (`FROSTCHAIN/LOVE_ALWAYS/v1`) |
| **Audio Format** | Lossless FLAC (RFC 9639), `192,000 Hz`, 2-ch stereo, 16-bit PCM, fixed blocksize `16384` |
| **Samples / Duration** | `35,200,360` samples (`183.335 s`), `140,801,440` decoded `pcm_s16le` bytes |
| **FLAC `STREAMINFO` MD5** | `0aa38e2d9386dd14401f9dfaf711248f` (verified bit-exact match against decoded PCM) |
| **Decoded PCM `SHA3-256`** | `68df31b182c092536ccf478e483aa4034cc21bba2866ad1bccbff21a04f31744` |
| **32-Byte Commitment Leaf** | `6214f1318d1aa0656cfbf519369f8a6f5331d223b605bbde3e44ad445d1c7e62` |
| **Commitment Formula** | `SHA3-256("FROSTCHAIN/LOVE_ALWAYS/v1" \|\| streaminfo_md5_16B \|\| total_samples_u64_be)` |

### Mandatory FLAC & Genesis Imprint Rules
1. **Hash decoded PCM or `STREAMINFO` MD5 — never raw `.flac` container bytes.** Metadata tags or re-muxing must never break consensus commitments.
2. **Off-chain sidecar storage:** Keep the 30.4 MB FLAC (and any future FLAC shards) off-chain in a sidecar relay; validate frame-by-frame via streaming decode so 4 GB RAM nodes never buffer full files in memory.
3. **Dual-Mode Genesis Imprint (`frostchain.opus` / Block 0):** Support mode `0x01` (**IceLynx Frequency**) and mode `0x02` (**Face Scan NIL Imprint**); both emit an indistinguishable 32-byte commitment leaf on-chain with **zero raw biometrics** ever stored on-chain.

---

## 2. Hard Guardrails (Non-Negotiable)

- **No repo deletions:** `FrosTether/frost-qore` (`75816b3`) is the canonical L1 Rust monorepo. `FrosTether/Frostnote` (`7f9a15d`) stays archived read-only; `FrosTether/qoin-qore` (`da7eab4`, README stub) consolidates into `frost-qore` and archives once migrated.
- **Strict layer isolation:** Off-chain chat, OTR sessions, audio transport, and AI logs must **never** mutate `frostchain` consensus or block validation.
- **Preserve permanent APK signing & user identities:** Never silently rotate the Android release keystore or break existing `.frostchain` / private WAV identities.
- **Hardware & CI constraints:** Throttle local Rust builds (`CARGO_BUILD_JOBS=1`) for Jacob's 4 GB RAM Linux laptop; keep desktop UIs pure Rust (`egui` + `wgpu`, zero Electron/WebView). Use **GitHub-hosted `ubuntu-latest` runners only** (no self-hosted runners or Cloudzy while the safety hold is active).
- **Zero fabricated results:** Report only real commit hashes, executed test logs, APK size, SHA-256 signing cert fingerprint, and live release URL.

---

## 3. Layer 1 — Wownero-Aligned Quantum Monero (`frost-qore`)

### Consensus & Monetary Schedule (Locked — Passes `mainnet-preflight.py`)
- **Option 3A Integer Monetary Schedule** (zero floats, zero premine, 60-block coinbase maturity):
  - Hard cap: `33,000,000.08241991 QOIN` (`3,300,000,008,241,991` atoms at `10^8`)
  - Initial reward: `13.37013370 QOIN` (`1,337,013,370` atoms)
  - Epoch length: `596,364` blocks | Step-down: `-24.1621%` (`758_379 / 1_000_000`) | Terminal dust height: `43,534,572`
- **Zero-ECC PQ Consensus (Phase 1 Mainnet):**
  - Spending auth: **ML-DSA-65** (FIPS 204)
  - Cold recovery vaults / rotating epoch anchor: **SLH-DSA-SHAKE-128s/192s** (FIPS 205)
  - Output locks: **`SHA3-256`**
  - Stealth addresses & P2P (`FrostCloud`): Hybrid **X25519 + ML-KEM-768**
  - Wownero-aligned spend privacy: Consensus key images + non-repudiable on-chain spends
  - **300-second block spend key gating:** HKDF-derived key bound to `H || block_hash(H-1)` and consensus key image (**never bare TOTP**), with optional RSW time-lock delay and SLH-DSA cold recovery path
  - **PoW & Resonance:** RandomX v2 + integer ASERT (`T = 300s`, with backdated-header protection) + deterministic **Tape B / Proof of Resonance** commitments (reference waveform: `40 Hz` sync tone, `4.00 / 7.83 Hz` body, seed-selected `10.10 / 11.11 Hz` binaural offset)
- **Phase 2 (Keep Feature-Gated Until Audited):** Shielded Hash-ZK pool (`Graysend`) and PQ lattice RingCT stay disabled at genesis.

### Exact Code Targets to Clear the 6 `mainnet-preflight.py` Blockers
1. **Durable storage (`crates/qoin-node/src/main.rs:20,42`):** Replace `const LIMIT: usize = 512;` and in-memory `entries: BTreeMap<Hash, Entry>` with crash-safe disk storage (`redb` or SQLite WAL); remove local `receipts/` filesystem dependency (`due()` / `write_receipt()` at L52–65).
2. **Authenticated P2P (`crates/qoin-node/src/main.rs:604` + `crates/qoin-p2p`):** Replace the loopback-only gate (`!open_network(net)`) with authenticated, rate-limited `FrostCloud` remote peer transport (`ML-KEM-768 + X25519`) wired into `serve_public` / `follow`.
3. **Independent two-node verification:** Pass two-node genesis, PoW, reorg, restart, and matured payment tests in CI (`CARGO_BUILD_JOBS=1`).
4. **PQ audit evidence & production genesis charter:** Keep disposable candidate genesis (`909ad77603c2b2c42be20b092522b460be27abfc87fd05c691b16d9e023481ff`) gated until explicit owner activation approval.

---

## 4. Layer 2 — `FrozenOpus` / `fOTR` Off-Chain Encrypted Comms & Audio Transport

### Reconcile the Divergent `fOTR` Wire Stacks
Merge `frost-qore/crates/qoin-fotr/src/lib.rs` (`FOT2`, `ML-KEM-1024 + X25519`, `XChaCha20`, `PAD = 256`, revealed MAC keys) and `FrozenOpus` (`protocol/src/org/smssecure/smssecure/crypto/{SecureChat,SignalChannel,LiveOtr}.java` using `libsignal-client 0.110.0` PQXDH + `otr4j 0.24` + BouncyCastle `1.80`) into a **two-profile canonical wire spec** (`docs/fotr-wire-v2.md` + shared JSON/hex test vectors):

1. **Profile A — `FOT2-Session` (Live Deniable E2EE, Rust ↔ Android):**
   - Hybrid **ML-KEM-768 + X25519** baseline (optional `ML-KEM-1024` upgrade negotiation so `qoin-fotr` and `FrozenOpus` interoperate natively).
   - 4-second public FrostWave identity exchange (never transmit private keys).
   - Double Ratchet with per-message hash-chain key deletion (forward secrecy) + OTRv4-style revealed MAC keys (deniability) + 256-byte bucket padding.
   - **15-minute default rekey** (configurable in 5-minute increments, **24-hour max session lifetime**), authenticated `.destroy` termination, and replay/MITM protection.
2. **Profile B — `FOTR-Container` (`.ice` / Lossless FLAC + Experimental Lossy Audio):**
   - **Lossless canonical transport:** Bit-exact FLAC (RFC 9639) / PCM16 carrying signed public identity and encrypted offline payloads, with offline signature verification and strict rejection of corrupted/unauthenticated frames.
   - **Experimental lossy transport (Opus / AAC):** `FrostAudioModem.java` tuned to `48` carriers below `4 kHz` (`FIRST_BIN = 25`, `SPACING = 3`, `586–3,891 Hz`, `RS(255,127)` `PARITY = 128`, chirp `600–3,900 Hz`) to survive `m4a -c:a aac -b:a 32k` and Opus (RFC 6716) recompression. Keep explicitly labeled **experimental** until automated Opus/AAC recompression tests pass in CI.

### `FrozenOpus` / `IceSilence` Android Release Requirements (`74b016d`)
- **Keystore catch (already fixed at `74b016d`):** `frost-core/src/org/smssecure/smssecure/lock/FrozenKeystore.java` already preserves both `ALIAS = "frozenopus.gate.v1"` and `VAULT = "frozenopus.wave.v1"` AND wraps both `store.load(null)` calls in `catch (java.io.IOException e)` (L77–85). **Do not re-apply `1e4a416`.**
- **Client completeness:** Remove mandatory XMPP/Jabber registration and centralized accounts; keep SMS/MMS integration with automatic E2EE between compatible clients and clearly marked unencrypted SMS fallback; local `.frostchain` identity creation/restoration; fingerprint-protected Android Keystore; encrypted local backups; public `Qoin.me` identity support; lightweight blue-and-gold UI; request SMS permission after onboarding.
- **Release & verification (`ubuntu-latest`):** Reduce APK size, test two-device automatic handshakes, session rotation, fingerprint unlock/recovery, offline verification, and Opus/AAC recompression; publish an **Obtainium-compatible signed APK** using the existing signing identity and update `https://frosted.finux.tech`.

---

## 5. Concrete Execution Checklist for Claude (Role B)

Execute on feature branches (never force-push `main`):

1. **Commit Shared Spec & Dedication Anchor (`frost-qore` + `FrozenOpus`):**
   - Add `docs/wownero-frozenopus-spec.md` and `docs/fotr-wire-v2.md` with shared JSON/hex test vectors validated by both `cargo test -p qoin-fotr` and `FrozenOpus` JVM tests.
   - Register the **`🩷 Love Always`** dedication commitment leaf (`6214f1318d1aa0656cfbf519369f8a6f5331d223b605bbde3e44ad445d1c7e62` / PCM `SHA3-256` `68df31b182c092536ccf478e483aa4034cc21bba2866ad1bccbff21a04f31744`) in the genesis charter draft (off-chain FLAC sidecar, never raw `.flac` bytes in consensus).
2. **PR 1 — `FrozenOpus` Wire Unification & Signed Obtainium APK:**
   - Implement `ML-KEM-768 + X25519` `FOT2-Session` interop + `.ice` / FLAC lossless container verification + `FrostAudioModem.java` Opus/AAC recompression CI suite.
   - Produce and verify the slimmed, signed Obtainium APK preserving the existing keystore.
3. **PR 2 — `frost-qore` Storage, P2P & Two-Node Verification:**
   - Replace `LIMIT = 512` in-memory ledger and `receipts/` filesystem dependency with durable storage, enable authenticated `FrostCloud` remote peers, and pass `CARGO_BUILD_JOBS=1 cargo test --workspace` + two-node genesis/PoW/reorg/restart/payment tests + `python3 scripts/test-mainnet-preflight.py`.

### Required Report Back to Jacob
- Exact branches and commit hashes per repo.
- Actual executed test outputs (`cargo test`, `mainnet-preflight.py`, JVM/Android tests, Opus/AAC recompression results).
- `FrozenOpus` APK size, SHA-256 signing certificate fingerprint, Obtainium verification status, and live release URL.
- Any blocker requiring owner sign-off (production genesis charter or keystore/deployment secrets).
