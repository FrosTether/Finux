# WAVEnote · RFC 0001

**Draft v0.1 · 17 December 2026 · Finux · research and isolated testnet only**

WAVEnote defines one proposed monetary history for QOIN. Qoin-core would validate it on **Tape A**. After validation anyone can render **Tape B**, the Infinite Mixtape. Deleting every recording, disabling speakers and disconnecting every archive MUST leave the same set of valid payments, blocks and winning tips.

There is no WAVEnote genesis, production wallet or audited private payment system in this draft. **Mainnet is blocked.** In particular, a successful build of the imported daemon does not establish a QOIN network.

[Inventory](#1-inventory-and-scope) · [Consensus](#3-tape-a) · [Issuance](#4-monetary-policy) · [Audio](#5-tape-b) · [Privacy](#6-graysend-and-wavz) · [Gates](#11-acceptance-and-release)

## 1. Inventory and scope

The evidence baseline is [FrosTether/Finux at 6205924ea39805f99da442febde1f75a366ffe27](https://github.com/FrosTether/Finux/commit/6205924ea39805f99da442febde1f75a366ffe27) on `qoin-core-wownero`. Paths below are relative to `qoin-core/` unless prefixed by `/` for repository root. Commit IDs identify snapshots. The review covers this development line. Other worktrees and the default branch are not the baseline.

In requirements sections **MUST**, **SHOULD** and **MAY** mean required, recommended with justified exceptions and optional. They govern a proposed profile, never retroactively change legacy bytes. Explanations, comparisons, inventory and example parameters are informative. An **OPEN DECISION** has no default. Implementations MUST refuse activation if a required parameter is absent, inconsistent or unsupported. Test constants below are proposals for conformance work only.

| Existing evidence at the baseline | Status and proposed destination |
|---|---|
| [README](README.md), [OMEGA-NEXT](OMEGA-NEXT.md), [FROSTOISE-RELEASE](FROSTOISE-RELEASE.md) | Proposed. Omega supersedes previous product and economic plans for development. Preserve older readers and installations. |
| [upstream/src/version.cpp.in](upstream/src/version.cpp.in), [configuration](upstream/src/cryptonote_config.h), [difficulty](upstream/src/cryptonote_basic/difficulty.cpp), [wallet](upstream/src/wallet/wallet2.cpp), [miner](upstream/src/cryptonote_basic/miner.cpp), [PoW adapter](upstream/src/crypto/rx-slow-hash.c) | Implemented upstream Wownero 0.11.6.0 scaffold. Isolate reusable daemon, wallet, database and PoW interfaces. Native WAVEnote consensus and miner integration are blocked. |
| [LAB12](LAB12.md), [lab12/test.sh](lab12/test.sh), [Desktop](frostnoise/Desktop.java), [Peer](frostnoise/Peer.java), [replica check](frostnoise/check-sync.sh) | Implemented lab only. Frostoise verifies files and Frostnoise replicates a pinned source. Transparent, extension-only, 64-block bound, test work, reconstructs PCM. Preserve as legacy import and regression fixtures. |
| [MainActivity](../pq07-android/app/src/main/java/me/qoin/pq/MainActivity.java), [Lab](../pq07-android/app/src/main/java/me/qoin/pq/Lab.java), [Frost](../pq07-android/app/src/main/java/me/qoin/pq/Frost.java), [WaverActivity](../pq07-android/waver/src/main/java/me/qoin/waver/WaverActivity.java) | Implemented Android prototypes. My.Qoin handles identity and test orders. QoinWAVer/Frostoise uses separate production credentials. Retain separation in shared wallet and miner APIs. |
| [QOINLOCK](QOINLOCK.md), [fork choice](reference/fork_choice.py) | Proposed wallet policy. Reference-only fork choice accepts a validation callback and computes detach/attach paths. It cannot authenticate a header. |
| [Legacy model](reference/consensus.py), [Omega policy](reference/omega_policy.py), [audio](reference/omega_resonance.py), [CLI](reference/omega_cli.py), [tests](reference/test_omega.py) | Reference-only. Separate historical economics from the candidate accounting module. Reuse integer rendering behind a public export interface. |
| [Native build](native/CMakeLists.txt), [amounts](native/omega_money.hpp), [money CLI](native/omega_money.cpp), [PQ probe](native/omega_pq_probe.cpp) | Implemented component tests only. C++17 wide accounting and OpenSSL ML-DSA-87 / ML-KEM-768 checks. No spend proof, production KEM choice or chain state. |
| Graysend, WavZ, globally unique aliases, rewarded Qclouds and Frost Sub-Zero | Blocked on construction, policy, review or integration. An independent registry cannot confer global ownership. |

### Evidence trail

| Finux commit | Evidence |
|---|---|
| `e6a6cf225b61a418df3289c0c75a5cfd2df130cb` | Imported [Wownero 0447e27d8e5d69315b53d9c0d13a0adc0ac07782](https://github.com/wownero/wownero/commit/0447e27d8e5d69315b53d9c0d13a0adc0ac07782) with normalized submodule metadata. |
| `361095ba84360a1d9c36dbe5d54f339cb6eda3a2` and `1c5a5b0bb73acd94c6afd58086efb554a856eb91` | Rounded 33M plan, timing and storage split reference. |
| `488bd36664847bd73c7613ac515defbac439a5e1` and `57535c06bc482d56f7ba27fadebf479dc794e4c3` | PQ10 product contract and pre-LAB12 integration baseline. |
| `0fac24a1c3a8610a2c020d8e91addf806257f554` and `c88c99ad9a30d0619ee331c525ca7e5f116eea1c` | LAB12 orders and replication, then manual peer rotation. |
| `d644a9b1f69615d1c7ac79ab424ac9c9401f3b29` and `10378159881726a1f9cab2793429cb20bc912b55` | Fork-choice model and QoinLock proposal. |
| `436eddaa27cbbdabac4bfab3e99207c8931fead7` and `669ca0cd62a5233c46693b7e54a615f65eae6d63` | Omega stereo renderer and unified baseline. |
| `86c089abb54330ff4999025e16b965708e327783`, `7339b1b16f6c33e89efe981d8557aa9d527f7c58` and `46c00b35b9bcc9799c1bdc66c05571b0a20c8b89` | Exact cap correction in tests, policy and specification respectively. |

[Omega run 49990493946](https://github.com/FrosTether/Finux/actions/runs/49990493946) at the baseline succeeded. [Workflow](../.github/workflows/qoin-native-omega.yml) and job logs show upstream compilation with `BUILD_TESTS=OFF`, two component CTests, Python/C++ subsidy parity, 16 discovered Python tests and packaging. The separate [Conda run 49990493954](https://github.com/FrosTether/Finux/actions/runs/49990493954) failed. Do not infer a green repository, successful multi-host sync or independent verification. Run `python3 reference/fork_choice.py -v` explicitly because its tests live under the main guard.

### Names and trust boundaries

| Name in this RFC | Role and history |
|---|---|
| WAVEnote / QOIN / Qoin-core | Independent protocol / single native currency / implementation and shared validation library. Qoin CLI uses the same rules. |
| QoinLocker / My.Qoin | Desktop full-node wallet / mobile wallet. Omega calls the planned desktop app Qoin.me. QoinLock denotes the authorization proposal. |
| FrostWeaver | Miner, audio and storage tooling. This RFC uses FrostWeaver for the role called QoinWeaver in Omega. No second mining frontend or rename of old packages is implied. |
| FrostCloud / Qclouds | P2P block and transaction transport / optional archive. Frostnoise is the legacy headless profile. Ice Lynx remains read-only. |
| Graysend / WavZ / Frost Sub-Zero | Private payments / scoped disclosure / cryptographic migration. |

## 2. Threat model

Assume arbitrary transactions and files, dishonest miners, hash-rate shocks, reorgs, Sybils, eclipse attacks, compromised discovery and archive providers, malicious RPC, clock skew, network observers, stolen devices, backup rollback, hostile build dependencies and future quantum adversaries. Protect scarce issuance, spend authority, unlinkability, availability and independent validation separately.

Work-based convergence assumes sufficiently distributed honest work, eventual message delivery and bounded clock error. A sustained work majority can censor or reorganize valid spends. It cannot make invalid issuance valid to a correct node. Long partitions, a compromised endpoint or two stolen authorities defeat different guarantees. An observer can retain ciphertext indefinitely. Future key compromise and quantum attacks on classical public keys threaten old records. A migration cannot erase past disclosures.

Only Tape A state transitions can create or consume QOIN. Nodes MUST validate untrusted data locally. The wallet MUST treat remote balances, names, timestamps, proof services, recordings and confidence estimates as untrusted. Avoid wallet identifiers in network logs. Keep spend, viewing, mining, archive, peer and release credentials independent. No telemetry by default.

## 3. Tape A

### Independent profile and canonical bytes

Each environment MUST pin a distinct immutable manifest before initialization. **OPEN DECISION** values are `NETWORK_ID[32]`, `GENESIS_BYTES`, `GENESIS_ID[32]`, initial timestamp, address prefix and checksum, P2P/RPC ports, seed list, storage directory, key derivation context, activation heights, `POW_SUITE`, `T0`, `Tmax`, `MONEY_POLICY` and `SPEND_SUITE`. No copied WOW parameters, premine, founder output, balance import, inherited checkpoints or privileged validation bypass. Height zero MUST match the configured bytes and ID exactly, with empty monetary state, zero issued and zero chainwork. No ordinary validation exception at later heights. Include the network ID in genesis and bind the resulting ID in subsequent transcripts to avoid a self-reference.

Proposed test profile uses unsigned, fixed-width **big-endian** integers `u8/u16/u32/u64/u128/u256`, raw digest bytes in output order, concatenation `||`, and `bytes[n]` of exactly n octets. `blob(x) = u32(len(x)) || x`. `list(x)` is a u16 count followed by that many schema-defined elements. No host structs, floats, implicit padding, alternate encodings, ignored fields or trailing bytes. Reject invalid lengths and products before allocation. Decode and require byte-identical re-encoding. RPC amounts are canonical decimal atom strings matching `0|[1-9][0-9]*` in range. Display decimals never enter consensus.

Define `D(tag,x) = SHA3-256(ASCII("FINUX/WAVENOTE/" + tag + "/V1") || 00 || x)` where `00` is one zero octet. All tags are case sensitive. `ctx = network || genesis_id`. Hash widths are a draft interoperability choice. Reassess quantum collision margins before freezing any suite.

```text
header   = "WNA1" || u16(1) || network[32] || genesis_id[32] || height:u64
           || parent[32] || time:u64 || target:u256 || pow_suite:u16
           || body_id[32] || nonce:u64
block    = header || body
body     = list(blob(tx))
tx       = intent || blob(authorization) || blob(proof)
intent   = "WNT1" || u16(1) || ctx || kind:u8 || suite:u16 || expiry:u64
           || fee:u128 || blob(effects)
txid     = D("TX", tx)
body_id  = D("BODY", ctx || list(txid))
block_id = D("BLOCK", header)
sign_id  = D("INTENT", intent)
```

Quoted literals above are ASCII. A non-genesis header is 192 bytes. The body ID commits to exact transaction order including witnesses. Header size excludes the body count. Ordinary blocks MUST use their own network and configured genesis ID. `kind` 0 is coinbase, 1 private transfer, 2 alias operation, 3 policy update. No other kind is active. All kinds require explicitly activated suite schemas. Coinbase effects are `u64(height) || u128(claim) || blob(destination)`, with zero fee, expiry equal to height and empty authorization. Its proof MUST bind the destination and exact public claim under the suite. A zero claim requires an empty destination and proof. Other intents require `height <= expiry <= height + 720`. Check additions in wider arithmetic. Transfers use `anchor[32] || list(nullifier[32]) || list(blob(note_output))`. A note output holds `commitment[32] || blob(encrypted_note)`. Alias and policy actions append a single typed action blob to the transfer effects. Their exact inner encodings, proof and signature schemas and private state commitments are **OPEN DECISION**. Unknown formats MUST fail closed, including in test mode. No decoder may accept an opaque proof as valid.

### Proposed test bounds and work

Limit the complete block to 4,194,304 bytes, including header, and 1–1,024 transactions including coinbase. Limit each tx to 262,144 bytes, authorization to 32,768, proof to 196,608, each encrypted note to 8,192 and each non-coinbase list to 1–16 entries. Aggregate at most 4,096 nullifiers and 4,096 new notes per block. Before enabling any proof system, pin a deterministic operation budget per suite and block, including batch fallback. CPU timeouts are local denial-of-service protection only. Revisit sizes with measured proofs before activation.

For height h ≥ 1, time is integer Unix UTC seconds. Require strictly greater than the median of the last min(11,h) ancestor timestamps, taking sorted index `count // 2`. Queue headers over local UTC + 7,200 seconds for later reconsideration within bounded storage. Never permanently invalidate a branch on a local clock reading. Quarantine skewed peers and warn on unhealthy local time. No minimum 300-second wall-clock gap.

The proposed retarget comparison profile has spacing 300 seconds and window W = 720. Require `1 <= T0 <= Tmax < 2^256`. For h = 1 through W use T0. Otherwise inherit the parent target except when `(h-1) mod W = 0`. Then take branch elapsed seconds `time[h-1] - time[h-1-W]` in signed wide arithmetic. With `E = 216000`, clamp elapsed to [54000,864000] and set

```text
T = max(1, min(Tmax, floor(parent_target * elapsed_clamped / E)))
work(T) = floor(2^256 / (T + 1))
chainwork(h) = chainwork(parent) + work(T)
```

Use exact intermediates and at least 320 bits for accumulated work with u64 heights. Reject overflow, zero target and any target different from the recomputed one. Require the selected PoW output interpreted as an unsigned big-endian 256-bit integer ≤ T. Hash the exact header with the approved PoW API. `block_id` is a lookup identifier. A plain header digest cannot replace PoW. The retarget is intentionally simple for differential tests. Endpoint timestamp manipulation, slow recovery after work loss and oscillation require simulation before selection.

RandomX leads the evaluation. A proposed seed rule uses the block ID at `max(0, 2048 * floor((h-1-64)/2048))` on the candidate ancestry, with mathematical floor and signed subtraction. Use `D("POW-SEED",ctx || seed_block_id)` as key. **OPEN DECISION** on algorithm version, seed rule, retarget and activation. Miners and verifiers MUST agree on key, epoch lag, byte order, cache regeneration, light/full and interpreter/JIT output. No audio, self-reported hardware metric or proprietary substitute.

### Validation and state transition

Process each candidate in this order. Failure discards the entire staged transition. Missing parents, unavailable historical data and temporarily future blocks are deferred separately from invalid data.

1. Bound transport and block sizes. Decode the header and enforce magic, version, network, genesis, suite activation and canonical encoding. Handle duplicate IDs idempotently without awarding work twice.
2. Resolve the parent and branch state. Check height increment, timestamp, expected target and PoW. Rate-limit repeated work requests. Never select a tip from a peer's advertised difficulty.
3. Decode the entire bounded body. Check all counts, sizes, canonical encodings, typed effects and aggregate costs. Recompute IDs and body commitment. Require exactly one coinbase at index zero, correct height and no duplicate transaction IDs.
4. Stage expiry processing for names. For each remaining transaction in wire order, check context, version, kind, suite, expiry, fee, ordering rules and ranges. Require the parent note root as anchor in this profile. This makes unconfirmed transfers stale after any intervening change to that root. A bounded historical-root window requires separate review. Enforce distinct nullifiers against parent and staged set, unique commitments, active policy versions, valid name state and unspent referenced inputs. No spending new outputs in the same block.
5. Verify authorization and binding to the exact intent, then membership, ownership, range, balance, correct nullifiers and output validity proofs. Reject malformed keys, invalid encodings, proof errors and missing backends. Apply staged effects only on success. Consume name commitments and policy versions at most once. Add fees using checked wide sums.
6. Derive subsidy S from parent issuance and height. Require coinbase claim exactly `S + sum(fees)` under the no-storage profile, verify its proof and enforce a proposed 60-block maturity (spend at h + 60 or later). Accumulate only S as new issuance. Append commitments in body and output order, coinbase first. Check all state invariants, then assign work.
7. Persist block, branch index, undo data and validated state atomically or by recoverable journal. Publish a new tip only after durable commit. Notify wallets, then optional renderers. An audio error MUST NOT roll back this transaction.

Test fee floor is one atom per serialized transaction byte except coinbase. Alias charges are additional fees. Nodes MAY demand higher relay fees locally. Dust and fee pressure require economic analysis. Mempools MUST revalidate against the next height, enforce count and byte quotas, reject conflicting pending spends locally and never make arrival order a block validity rule.

### Forks, recovery and sync

Select greatest cumulative valid work. Keep the active tip on equal work, persist it across restart and do not use height or arrival time to override a heavier branch. With no persisted tip replay in stored acceptance order. Local ties may diverge until another block arrives. Report confirmations as best height minus inclusion height plus one or zero off-chain. Display pending, confirmed depth, reorganized and conflicted states. Settlement is probabilistic.

Find the last common ancestor. Disconnect losing blocks newest first and attach winners oldest first. Undo MUST restore issuance, maturity, notes, nullifiers, policy versions, alias leases and commitments, fee effects, indexes, work and wallet cursors. Journal old and intended tips. On recovery roll back incomplete work or verify and finish the complete new state. Revalidate disconnected non-coinbase transactions together with survivors, removing included, expired, conflicting and stale-anchor intents. Never silently resign a payment. Invalidate dependent disclosures and derived history from the fork point.

Sync bounded header batches from diverse peers, check parent links and work, fetch bodies and replay from genesis. Pruned nodes retain headers, work, live state, spent tags, required proof witnesses or reconstruction data and recent undo. They MUST refetch and verify earlier data or rebuild for deep reorgs. Never treat pruning depth as finality. No trusted snapshots or privileged checkpoints. If required bodies cannot be obtained, expose incomplete sync and suspend claims of a current balance.

## 4. Monetary policy

**BLOCKING DECISION.** Preserve Omega's exact owner-specified maximum of **33,000,000.08241991 QOIN** as the current development baseline. The earlier 33,000,000 and 100,000,000 figures are historical comparisons. Omega explicitly supersedes both and the interim `floor((2^64-1)*3/2)` atom model. The 100M figure is documented retrospectively in Omega. No active 100M implementation was verified here. Changing the exact cap requires a new explicit owner decision. No schedule, tail, halving, split or mainnet genesis is approved by this RFC.

One QOIN equals 10^12 atoms. Height zero issues zero. With 300-second target spacing there are nominally 288 blocks/day. The historical 13.3701337 reward gives exactly 3,850.5985056 QOIN/day before decay. Omega's first reward is 13.375. Multiplying it by 288 would overstate its actual first 288 subsidies because the second is already smaller.

Use gross lifetime issuance I on the candidate branch, before the current block. For a capped model, `0 <= I <= C`. Store every amount, total, RPC conversion, rollback value and database record without narrowing. Cap C = 33,000,000,082,419,910,000 atoms exceeds u64. For monetary arithmetic use 16-byte big-endian u128 and checked u256 products and sums, floor every nonnegative division and reject overflows before conversion. Never use floating point. Burned, inaccessible and lost outputs never restore headroom. Fees transfer existing value. With total fees F, require `miner + storage = S + F` and `I_next = I + S`. Do not count a fee twice. Tables assume no penalty, no skipped subsidy and exactly one reward at each positive height.

### Option O · preserve Omega for evaluation

`S = min(C-I, max(2250000000000, floor(13375000000000 * (C-I) / C)))`. There are no halvings. The 2.25 floor is bounded by remaining issuance. Do not inherit a block-weight penalty implicitly. A new penalty needs its own schedule, vectors and accounting review.

| Height | Subsidy in QOIN | Gross issued in QOIN |
|---:|---:|---:|
| 0 | 0 | 0 |
| 1 | 13.375000000000 | 13.375000000000 |
| 288 | 13.373444283827 | 3,851.775972543029 |
| 1,000,000 | 8.918114868627 | 10,996,435.811769739801 |
| 2,000,000 | 5.946373127114 | 18,328,580.706558691710 |
| 3,000,000 | 3.964890998574 | 23,217,469.222657584822 |
| 4,000,000 | 2.643688899859 | 26,477,256.265304619559 |
| 4,397,838 | 2.250000128072 | 27,448,600.133403024096 |
| 4,397,839 | 2.250000000000 | 27,448,602.383403024096 |
| 6,865,126 | 2.250000000000 | 32,999,998.133403024096 |
| 6,865,127 | 1.949016885904 | 33,000,000.082419910000 |
| 6,865,128 onward | 0 | 33,000,000.082419910000 |

Reproduce by starting I at zero, applying the integer recurrence once per height and recording the first floor, last full reward and clipped final reward. At the floor, divide the remaining atoms by 2,250,000,000,000 to obtain full blocks and the final remainder. Independent economic and implementation verification remains required.

### Options H and F · compare the calendar proposals

The LAB12 Java model halves by timestamp, leaves 10% inaccessible and turns the tail off. The older Python reference uses a 1.33701337 floor and computes a 90/10 split. To compare equivalent **height-based** alternatives, use the following illustrative schedule. Never consult a miner's timestamp to decide subsidy.

1. Let d[0] be 2026-01-01 UTC for comparison only. Add 68 Gregorian months to the preceding date, clamping the day to the last valid day of the resulting month, then add one day. Include leap days under the Gregorian 4/100/400 rule. This is a civil-date calculation, independent of leap seconds or DST.
2. Set `b[e] = 1 + 288 * days(d[e] - d[0])`. Use e when `b[e] <= h < b[e+1]`. An activation would freeze a reviewed boundary table and anchor. The example date does not schedule genesis.
3. H uses `S = min(C-I, 13370133700000 >> e)` with zero after 44 shifts. F uses `S = min(C-I, max(13370133700000 >> e, 1337013370000))`. H and F are identical for the first four epochs.

| Last height in interval | Reward per block in QOIN | Gross issued in QOIN |
|---:|---:|---:|
| 596,160 | 13.370133700000 | 7,970,738.906592000000 |
| 1,192,320 | 6.685066850000 | 11,956,108.359888000000 |
| 1,789,056 | 3.342533425000 | 13,950,718.385788800000 |
| 2,385,504 | 1.671266712500 | 14,947,542.073926000000 |
| 2,981,376 (H only) | 0.835633356250 | 15,445,472.593181400000 |
| 26,239,392 (H last positive) | 0.000000000001 | 15,943,963.541522871456 |
| 26,239,393 onward (H) | 0 | 15,943,963.541522871456 |

For H, sum each epoch length times its integer subsidy. Height 25,643,233 starts the one-atom epoch. **H never reaches even 33M.** For F start at 2,385,505, pay the floor until the last partial block, then zero forever. With R remaining after height 2,385,504 and floor f, the last positive height is `2385504 + ceil(R/f)` and the last payment is `1 + ((R-1) mod f)` atoms.

| F cap in QOIN | Last positive height | Last subsidy in QOIN | Lifetime issuance in QOIN |
|---:|---:|---:|---:|
| 33,000,000 | 15,887,582 | 0.454304510000 | 33,000,000 |
| 33,000,000.08241991 | 15,887,582 | 0.536724420000 | 33,000,000.08241991 |
| 100,000,000 | 65,999,272 | 0.931009210000 | 100,000,000 |

**Option U** would remove the cap. After height 2,385,504, issuance would be `14947542073926000000 + (h-2385504)*1337013370000` atoms without bound as h grows. A permanent nonzero tail is incompatible with a finite cap. U conflicts with the owner baseline and would require a separate mandate, long-horizon arithmetic and security review.

**Separate allocation decision.** Proposed zero-value testing gives the miner all subsidy and fees, storage zero. If ever approved, the historical alternative computes `storage = floor(S/10)` and `miner = S-storage+F` with F here meaning fees. For 13,370,133,700,000 atoms this yields 1,337,013,370,000 and 12,033,120,330,000 before fees. Reject unauthorized reserves and extra minting. Eligibility, absent-provider fallback and activation remain blocked. Owner approval must record cap, schedule, floor, split, penalty, fee-only security analysis and independently reproduced tables as one versioned policy.

## 5. Tape B

### The Infinite Mixtape

Tape B interprets publicly accepted history. `B[h]` consumes `A[h]` and, above zero, `B[h-1]`. **A[h] MUST NOT depend on B[h]**, any other B record, a track, provider, local clock phase or FrostWeaver. B has no balances, mining rewards, votes or independent fork choice. A downloaded file cannot establish which A block won.

LAB12's 136 + 8 + 156 second sequence is a historical UI schedule. The 156-second note and the later Omega 300-second stereo receipt are incompatible renderings. Keep the former in a labeled legacy reader. Algorithm 1 selects the complete Omega delta profile for one deterministic interpretation. Other bands and excerpts MAY be exported separately but cannot replace the canonical recording. None of these times controls block acceptance.

```text
record = u16(1) || network[32] || height:u64 || A_id[32] || previous_B_id[32]
         || u16(1) || parameter_commitment[32] || rendered_digest[32]
identity = ASCII("FINUX/QOIN/OMEGA/AUDIO/V1") || 00 || network || A_id
           || height:u64 || ASCII("delta") || 00
parameter_commitment = D("TAPE-B/PARAMS", u16(1) || identity)
rendered_digest      = D("TAPE-B/AUDIO", canonical_WAV)
B_id                 = D("TAPE-B/RECORD", record)
```

The first u16 is the record version and the second the algorithm. Exactly 172 bytes. The all-zero previous ID is reserved for h = 0. Require the actual preceding ID otherwise. The full record domain is `FINUX/WAVENOTE/TAPE-B/RECORD/V1` followed by a zero octet. Algorithm 1 fixes all following parameters, including band. Omega CLI's SHA3-512 identity-plus-PCM digest is a separate legacy receipt. Never substitute it for this digest.

After a reorg retain the common prefix, detach all later B records from canonical indexes and regenerate in increasing height. Tag caches by network, A ID, previous B ID and version. A worker MUST recheck ancestry before publishing a delayed result. Orphan recordings MAY remain labeled as such. Missing B data is recoverable by replay from earlier A IDs. Do not include keys, private notes or recipient metadata in any track. Audio and its hashes MUST NOT serve as entropy, randomness for security, proof of listening, energy, work or ownership.

### Algorithm 1

1. Produce exactly 2,400,000 frames at 8,000 Hz, stereo signed 16-bit two's-complement left then right, little-endian. Use 10 segments of 240,000 frames. For counters starting at zero through 2^32−1 concatenate 64-byte `SHAKE256(identity || ASCII("tones") || 00 || u32(counter))` outputs. Skip bytes ≥ 252. For each remaining byte b take index `b mod 9` in [174,285,396,417,528,639,741,852,963] Hz. Stop after ten choices. Exhaustion is a local render error.
2. Freeze Q[i] for i = 0…256 as nearest integer to `8192 sin(pi i/512)`, ties upward. Use the committed `QUARTER` table in [omega_resonance.py](reference/omega_resonance.py) at the inventory revision. Verify raw SHA3-256 over 257 consecutive big-endian u16 values equals `0a508703346b5244a9fa6704b6ce04ee6cf7813bc6a368014dd560600be5f354`. Do not generate samples using host floating-point trigonometry.
3. For unsigned 32-bit phase p, let `(q,i) = divmod(p >> 22,256)`. Select `s(p)` from `[Q[i],Q[256-i],-Q[i],-Q[256-i]]` at q. Initialize L, R, P to zero. Steps are `floor(2^32 * f / 8000)` for left 220 Hz, right selected segment frequency and pulse 4 Hz. No reset at segment boundaries.
4. Before each increment emit `floor(s(L)*(16384+s(P))/32768)` and `floor(s(R)/2)`. Round negative division toward minus infinity. Use signed 64-bit intermediates and wrap only phase addition modulo 2^32. Reject out-of-range samples. No clipping, normalization, gain adjustment, dither, fade or resampling.
5. Write RIFF/WAVE with a 16-byte `fmt ` chunk, format 1, two channels, rate 8000, byte rate 32000, alignment 4, bits 16, then `data` size 9,600,000. RIFF size 9,600,036. Little-endian fields. Exactly 9,600,044 bytes including the header. No tags, optional chunks or trailing bytes. Reject malformed sizes before decoding. Regenerate and compare exact canonical bytes before accepting an archive as verified.

### Reproducible byte vectors

Synthetic fixture only. Network = 32 zero bytes, height = 0, A ID = bytes 00 through 1f in ascending order, predecessor = 32 zero bytes. No genesis is implied. Tones in Hz are 174, 528, 852, 741, 285, 852, 852, 528, 174, 963. Hex below is in byte order. Form the record by concatenating the fields above and the two listed commitments.

```text
WAV header   52494646247c920057415645666d74201000000001000200401f0000007d00000400100064617461007c9200
PCM first 32 00000000bc02270268054404e9074e06360a4f08300c130ad90da80b190f060d
PCM last 32  82f09a032ff14d0d58f2c30fdef39c09cbf53cfe14f8d2f38dfa06f02dfdf7f4
parameters   c6e6fc5db7bbc830cc74c35d061b2dddc34e80b92793a3c98a3b274a5260a543
rendered     b5798afa10c5ab148b6bcbb64c8fba6726ed0323142ec8dd615acc45f67b1ad5
B ID         e003a69182fea0619f383854c77078306b3a1808b9d11b3cd049dd6fe0cc558a
WAV SHA-256  9b7874c90692f82b23cf40d75561c9b2e46564515cb57e00f8d585426872bb02
```

The SHA-256 line is a file checksum only. A changed predecessor changes the record ID even if PCM stays fixed. A one-byte PCM edit, wrong network, wrong height, extra chunk or substituted band MUST fail comparison. This vector is a single-host fixture pending independent architectures.

## 6. Graysend and WavZ

**OPEN DECISION · mainnet blocker.** Evaluate shielded notes with a commitment tree and unique nullifiers. This is a statement of what an implementation must prove. No proof construction, commitment, anonymous signature, accumulator, note encryption scheme or key derivation function has been selected. Until independent review and activation, reject private spends. Any separately enabled transparent experimental ledger MUST have a distinct network and explicit public-data warnings. It cannot graduate to real-money operation by changing a label.

### Required statement and verifier

The parent state consists of issued supply, ordered note tree and root, spent-nullifier set, policy state, maturity metadata and alias state. Bind the following under a versioned, network-specific proof system.

- Public inputs MUST include context, kind, suite and activation version, parent anchor, complete ordered nullifiers, commitments and encrypted output bytes or their binding digest, fees, expiry and action effects. Bind authorizations and proof to the same `sign_id` without including a proof in its own preimage. Any mutable relay envelope is outside the spend.
- Private witnesses MUST open each input note under the accepted root with valid path, asset, value, creation height and recipient policy. Prove authority, maturity and that each nullifier is uniquely determined for that note by its authorized secret. Two different spend attempts, including after rotation or suite migration, MUST conflict. Reveal neither membership position nor signer. Reject duplicate tags within a transaction, across the block and in branch history.
- Require hiding and binding commitments over unique note randomness, hidden recipient and policy, amount and asset. Enforce a single QOIN asset, canonical openings and integer ranges from zero through the approved cap. Enforce positive economic outputs or a separately specified indistinguishable dummy rule. Prove `sum(inputs) = sum(outputs) + fee` over integers without field wrap, negative values or unconstrained padding. Only the typed subsidy relation can increase gross issuance. Check private coinbase value equals the public claim.
- Require recipient-anonymous, authenticated encrypted note discovery using fresh randomness. Bind ciphertexts to context, output index and commitment with a specified non-circular associated-data transcript. Recipients MUST authenticate, decrypt and recompute the commitment before crediting. Prevent malformed keys, tagging, chosen ciphertext and sender substitution attacks. Scanning SHOULD operate locally with bounded work, without address-specific queries. Reject unsupported parameter sets, ambiguous encodings and proof truncation before expensive work.
- Recompute every public input from canonical bytes and branch state. Require all verification equations, knowledge soundness, non-malleability, simulation/privacy analysis and a defined failure mode under malicious inputs. A batch verifier MUST preserve individual validity or fall back to deterministic individual checks. No trusted indexer may attest to conservation. Audit setup, circuit constraints, serialization, verifier, side channels and supply soundness independently.

Even with correct proofs, timing, fees, counts, size, peer IP, scanning queries, alias actions, device logs, change and a small anonymity set can link payments. Wallets SHOULD minimize distinguishing patterns and explain irreversible public disclosures. Never send witness material to an untrusted prover.

**WavZ** MUST authorize a specific disclosure with network, transaction and output, selected fields, verifier or audience, purpose, freshness challenge and expiration. Verify inclusion against current Tape A and the chosen claim under a reviewed disclosure proof. Fail on substitution, reorg, replay or wider scope. Do not disclose a wallet-wide view key, spend key, unrelated notes, nullifier secret or change. Obtain consent and preview exactly what will be revealed. Expiry limits future verification, not copies already made.

### Construction comparison and evidence limits

| Candidate | Assumptions, size and cost evidence | Decision and missing work |
|---|---|---|
| Abelian lattice RingCT | [Whitepaper v1.0, 18 Feb 2022](https://download.abelian.info/release/docs/whitepaper.pdf), pp. 74–75, discusses component estimates around 8 KB per commitment and 7.5 KB per opening proof. [Go parameters at a249e5320cbc2ede1d0b424726b1129997fc3072](https://github.com/pqabelian/pqringct/blob/a249e5320cbc2ede1d0b424726b1129997fc3072/param.go) include seeded public parameters. | Research structured lattice hardness, ring selection, rejection sampling, setup trust and linkage. Component estimates do not establish deployed payment sizes. Full proof and key sizes, mobile cost and audit coverage unverified. No confirmed license grant for this snapshot. Do not copy. |
| MatRiCT | [IACR 2019/1287, Tables 1–2](https://eprint.iacr.org/2019/1287.pdf) reports 4 KB public keys and 120 KB proof for 2 inputs, 2 outputs, anonymity 1/100, with 620 ms generation and 40 ms verification at 3 GHz. | Literature baseline for lattice assumptions and parameter growth. Require current review of assumptions, setup, soundness and subsequent work. No code license or audit inferred from the paper. No phone extrapolation. |
| Transparent hash-based proofs | [Winterfell v0.12.3](https://github.com/meta/winterfell/blob/v0.12.3/README.md), MIT, reports 102 KB and 0.07 s proving for a 2^10 Rescue chain at its 128-bit setting on an eight-core Intel laptop. Transparent setup. | Analyze hash security, low-degree testing, transcript security against quantum queries and masking. This library explicitly warns of missing perfect zero knowledge and lack of audit. No payment verification time or key sizes inferred. A private circuit and reviewed proof system are still required. |
| Orchard model | [Orchard 0.17.0 bundle](https://github.com/zcash/orchard/blob/a8a1880230faa6c4ce45b6149fe7f9fa0085aced/src/bundle.rs) illustrates anchors, value commitments and binding. MIT OR Apache-2.0. | Learn the state transition. Classical curve assumptions in Orchard/Halo 2 and RingCT do not meet the quantum threat model. No transplant. |
| Standardized primitives | [FIPS 204 final](https://csrc.nist.gov/pubs/fips/204/final) ML-DSA-87 has 2,592-byte public key, 4,896-byte private key and 4,627-byte signature. [FIPS 203 final](https://csrc.nist.gov/pubs/fips/203/final) ML-KEM-1024 has 1,568-byte encapsulation key, 3,168-byte decapsulation key, 1,568-byte ciphertext and 32-byte shared secret. Both published 13 Aug 2024. | Module-lattice signatures and key establishment with public parameters, no ceremony. Neither hides a signer or proves balance. Check NIST errata, provider version, implementation license and side channels. The native probe uses KEM-768, LAB12 replication uses KEM-1024. Neither selects Graysend. |

Treat structural lattice assumptions, quantum random-oracle reductions, setup provenance, post-quantum hiding **and** binding, metadata privacy and implementation safety as separate gates. Require a reviewed parameter set, concrete quantum security estimates, key sizes for every role, exact proof/ciphertext sizes and an audit tied to the selected revision. Benchmark 1→2, 2→2 and maximum fan-in/out on named Android ARM64 and Linux x86-64 devices. Publish cold/warm p50 and p95 prove, verify and scan times, peak RAM, storage, thermal throttling, battery cost and worst-case invalid-proof throughput. **OPEN DECISION** on budgets and all unmeasured entries. Reject candidates that exceed limits, expose signing keys or rely on a hidden setup authority.

## 7. Wallets, recovery and Frost Sub-Zero

Generate independent secrets on device using the OS cryptographic RNG. Separate derivation and signing domains by network, genesis, suite, purpose and version. Public broadcasting services, aliases and WAVs may carry deliberately public material only. Never derive a key from a track, password alone, fingerprint or username. Biometrics MAY unlock local hardware-backed storage where available. No biometric data, mandatory World ID, KYC or remote reset authority belongs on-chain.

A `.qoinvault` backup encrypts local state. It cannot change a spend condition. A portable `.qoinlock` holds independent authority B and is not an OpenPGP file. Require authenticated versioned envelopes, fresh salts and nonces, bounded memory-hard password KDFs, authenticated metadata and bounded import before allocation. Exact algorithms, resource limits and cross-platform restore vectors remain open. Reject tamper, substitution, wrong network, rollback and unsupported downgrade. Keep originals read-only until verified recovery on a second device. Never combine all secrets, log them, put them on a clipboard or send them to an archive.

| Opt-in protected policy | Required operation |
|---|---|
| A daily device, B encrypted portable authorizer, C offline recovery | Generate three distinct independent keys. Register exactly three valid keys in fixed role order, threshold two, with version and network bound in the policy. Keep B off A and C separate. |
| Daily A+B | Each signer independently parses and displays recipients, amounts, change, fees, expiry, chain, input references, action and policy version. Require two distinct authorized signatures or a reviewed private equivalent on the same intent. |
| Lose A, B or C | Use B+C, A+C or A+B respectively. Replace the missing authority with a fresh one, verify possession and confirm the new policy. Two lost keys mean lockout. Two stolen keys can spend. |
| Rotation or recovery | Authenticate under the **current** threshold. Bind prior policy commitment, sequence, new policy, action, expiry and context. Require exactly next sequence and consume old state once. Reject duplicates and competing updates. Restore old state on detach and rescan before signing again. |

Ordinary ML-DSA multisig reveals stable keys and potentially the signing pair. A protected private spend MUST prove satisfaction of the hidden policy without public signer keys, pair or stable policy ID. A public signature added to a ring spend can expose its signer. **OPEN DECISION** on private threshold construction and hiding rotation links. For immutable note policies rotate by an authorized spend to fresh notes. A mutable policy requires a reviewed privacy-preserving state update. Never relabel legacy outputs, silently accept single-key fallback or treat peer-key rotation as wallet recovery.

Frost Sub-Zero MUST use a reviewed activation manifest with network, old/new suite IDs, minimum versions, activation height, last old-creation height, migration window, sunset and replay domains. Require authenticated old authority, proof of new control and one conserved transition consuming the old spend tag. During overlap enforce the defined combination of checks, never attacker-selected fallback. Reject retired creation, unsupported downgrade and post-sunset old spends. Historical validation uses rules at each height, including after reorg. Unmigrated outputs require explicit policy before sunset. No administrator may reassign them. Preserve PQ09/PQ11/LAB12 identities and backups in separate domains. No automatic balance or key import.

## 8. Optional .qoin.me names

Proposed public test registry only. Consensus names require the following state machine and an approved action encoding. Until then local labels and signed claims MUST be shown as unregistered.

1. Accept exactly one ASCII label plus `.qoin.me`. Fold ASCII A–Z to lowercase in the UI. Require canonical lowercase bytes on wire. Label length 3–32, characters a–z, 0–9 or single interior hyphens. Reject consecutive hyphens, `xn--`, whitespace, trailing dots, Unicode, mixed scripts and invisible characters. Warn on ASCII lookalikes such as l/1 and o/0. Display the full name and destination fingerprint.
2. Commit `D("NAME",ctx || blob(name) || owner_commitment[32] || destination_commitment[32] || salt[32])` with fresh secret random salt, authenticated owner and ordinary fee. Track commit txid, owner and height. Permit reveal only at commit height + 12 through + 144 inclusive. Bind opening, owner authorization and intent. An attacker copying the reveal cannot change owner or destination.
3. Process reveals against live branch state in transaction order. Consume the matching commitment once. First valid reveal for an available canonical name wins. A conflicting later reveal is invalid even in the same block. This prevents simple copied registrations but cannot stop censorship, ordering advantage or independent precommitment.
4. Candidate registration and renewal charge is 10^12 atoms **in addition** to the byte fee, paid as fees. Test lease length is 105,120 blocks. Set exclusive expiry to registration height plus lease. Only the current owner can renew in the final 8,640 blocks before expiry. Extend from previous expiry. Release at start of expiry height. Expired commitments cannot reveal. No retroactive renewal.
5. For updates and transfer require current owner, exact previous sequence and next sequence, destination commitment, freshness and new owner's proof of control for transfer. Preserve expiry. Journal and undo every transition including expiry. Resolve from current validated state, require a fresh authenticated destination matching the commitment and reconfirm any change before payment.

Public names leak timing, repeated use and possibly ownership. Never publish a wallet-wide viewing key. Salt hides an unrevealed name but cannot defeat bulk squatting. Evaluate pricing, auction alternatives, Sybil cost and address correlation before activation. A name conveys no proof of human identity or legal ownership.

## 9. FrostCloud and Qclouds

### Networking

Bootstrap from multiple independent seed operators and manually supplied peers. Never grant seeds authority over blocks. Use a reviewed authenticated transport with fresh ephemeral sessions, channel binding to network, genesis, role, version range, selected suite and both peer challenges. Evaluate [TLS 1.3, RFC 9846](https://www.rfc-editor.org/rfc/rfc9846) plus reviewed hybrid agreement and authenticated identities. Fail closed on downgrade. Hybrid key exchange alone cannot authenticate a peer. Use fresh authenticated handshakes after compromise. Exact identity, transport suite and framing are **OPEN DECISION**. LAB12's pinned replica is not permissionless P2P.

Proposed local defaults are eight outbound connections across at least four independent network groups when possible, at most two per IPv4 /16 or IPv6 /32, periodic outbound probes, separate tried/new peer pools, capped address referrals and randomized replacement. Preserve trusted manual peer settings without trusting their data. Warn on isolation, incompatible tips or poor diversity. Authentication alone cannot prevent Sybils. Never silently disable validation to regain sync.

Bound frames to 4 MiB before allocation, header batches to 512, address batches to 64, in-flight blocks to four per peer and orphan cache to 128 entries or 32 MiB, whichever comes first. Apply per-peer token buckets (example 2 MiB/s, 8 MiB burst), global budgets, timeouts, bounded retries and invalid-message backoff. Disable compression until bounded decoding is reviewed. Separate archive bandwidth. Relay inventories with deduplication and jitter, support optional anonymity transports, avoid unsolicited wallet lookups, keep RPC local and authenticated. Timing correlation and global traffic analysis remain risks.

### Archives

Manifest v1 proposal uses `u16(1) || ctx || tape:u8 || first:u64 || last:u64 || list(entry)`. Tape code 0 denotes A, 1 denotes B. One entry per consecutive height in the inclusive range, maximum 256. Each entry holds `object_id[32] || length:u32 || list(chunk_id[32])`. Object bytes are the exact serialized A block or B record plus canonical WAV. Require correct length and ID against local history, chunk size 65,536 bytes except the final nonempty chunk. Compute `D("CHUNK",blob(chunk))` and `D("MANIFEST",manifest)`. Reject reordered chunks, mismatched ranges, stale branches and unbounded manifests.

Provider receipts bind manifest ID, context, provider public key, epoch, proof version, challenge digest, range and expiry by a purpose-specific signature. Challenge with unpredictable fresh verifier nonce, manifest ID, epoch, provider and requested indices. Require the exact bytes and signed transcript before deadline. Verify hashes, content, nonce uniqueness and provider binding. Invalid, expired or replayed responses earn no credit. Receipt and challenge schemas, signature suite, epoch length, sampling and deadlines require review. They have **no monetary effect**.

One response suggests possession at one instant. Repeated unpredictable sampling gives evidence about persistence. Independent successful retrieval and reconstruction measure availability. A signature alone establishes none of these. Test outsourcing, shared backends, collusion, self-dealing, Sybil providers, withheld chunks, stale histories, replay and recovery from surviving replicas. Fetch missing A data from ordinary full peers and regenerate B locally. All archives may disappear without affecting validation or spending on a synced node. Do not promise historical recovery if every source of required A blocks is gone. No service-node tier, storage staking or payouts in v1.

## 10. Provenance, maintenance and rejected features

These are comparison pins, not recommendations to ship historical releases. No third-party implementation is adopted merely by citation. Each import requires an immutable revision, dependency tree, notice and license review, vulnerability review, maintainer, update cadence, reproducible build and differential tests. Preserve [upstream notices](upstream/LICENSE) and [Bouncy Castle notices](BC-LICENSE.txt). The [Finux root LICENSE](../LICENSE) contains GPLv3 text followed by MIT text. Do not infer a blanket choice of license. Resolve file-level applicability, submodule terms and redistribution rights before distribution.

| Primary reference | What to adapt | Cost, assumptions and exclusions |
|---|---|---|
| [Bitcoin Core v28.0 chain work](https://github.com/bitcoin/bitcoin/blob/v28.0/src/chain.cpp) and [difficulty](https://github.com/bitcoin/bitcoin/blob/v28.0/src/pow.cpp), MIT | Validate before adding work, deterministic bytes and conservative release review. | Reimplement for the new header and target rules. No script expansion or inherited network constants. |
| [Wownero 0.11.6.0](https://github.com/wownero/wownero/blob/0447e27d8e5d69315b53d9c0d13a0adc0ac07782/src/version.cpp.in) and [Monero v0.18.4.0](https://github.com/monero-project/monero/blob/v0.18.4.0/src/cryptonote_core/blockchain.cpp), BSD-3-Clause core with separate dependencies | Keep Wownero/CryptoNote as a transitional build scaffold. Compare Monero daemon, P2P, wallet and database fixes component by component. | Staying preserves build work but inherits consensus assumptions and ongoing backport risk. Rebasing costs schema, RPC, miner and wallet adaptation plus full regression. Both need wide money paths and replacement private proofs. No wholesale fork, legacy spend compatibility or PQ claim for RingCT. |
| [RandomX v1.2.1](https://github.com/tevador/RandomX/tree/v1.2.1) and [RandomWOW ff47479662593fa18295642752b4df8d04c21b66](https://github.com/wownero/RandomWOW/blob/ff47479662593fa18295642752b4df8d04c21b66/src/configuration.h), BSD-3-Clause | CPU work evaluation. CI's recursive checkout established the RandomWOW pin, not merely the `1.2.1-wow` branch label. | Different salts, 8 versus 16 programs and 2 versus 1 MiB L3 scratchpads respectively. No interchangeable outputs. Track upstream JIT, interpreter, CPU architecture and security fixes separately. |
| [Dash Core v22.0.0](https://github.com/dashpay/dash/blob/v22.0.0/src/llmq/chainlocks.cpp), MIT | Explain confidence states and learn service operation failure modes. | ChainLocks use quorum assumptions excluded from Tape A. No required masternodes or privileged finality. |
| [QRL v4.0.0 XMSS](https://github.com/theQRL/QRL/blob/v4.0.0/src/qrl/crypto/xmss.py), MIT | Learn key-state and backup hazards from one-time signature indices. | State synchronization and rollback prevention are expensive. No assumption of anonymous authorization or adoption of stateful signatures. |
| [Filecoin actors v14.0.0](https://github.com/filecoin-project/builtin-actors/blob/v14.0.0/actors/miner/src/lib.rs), Apache-2.0/MIT, and [PoSt description](https://spec.filecoin.io/algorithms/pos/post/) | Learn challenge windows and the distinction between storage evidence and retrieval. | Proof infrastructure, provider economics and Sybil assumptions require separate review. No mandatory storage consensus. |

Section 6 records the Zcash, Abelian, transparent proof and NIST references. Also consider the following design lessons only. No software revision or redistribution license is selected for these comparisons.

| Design family | Limited use | Excluded from v1 |
|---|---|---|
| Grin and Beam | Minimize retained data, review pruning and relay leakage. | Classical Mimblewimble as PQ privacy. |
| Ethereum and TON | Narrow signing scopes, expiry, replay domains and recovery. | General VM, account bundlers and sharding. |
| Aleo | Distinguish private computation from public verification. | General private VM and outsourced witnesses. |
| Cardano, Avalanche and Polkadot | Specify threat models and compare finality failure cases. | Additional consensus engines, privileged committees or stake overrides. |
| Nano and IOTA | Cross-link public records for retrieval. | Monetary DAG or parallel settlement. |
| Chia and Arweave | Investigate challenge costs and long-term persistence. | Proof-of-space mining, guaranteed availability and unreviewed archive rewards. |

### Audit scope and mining comparison

[Trail of Bits, RandomX Security Assessment, 28 May 2019](https://github.com/tevador/RandomX/blob/v1.2.1/audits/Report-TrailOfBits.pdf) assessed 1.0.2, commit `378d5de`. VM correctness tests and parameter sensitivity matter for a fork. [OSTIF's 10 August 2019 synthesis](https://ostif.org/four-audits-of-randomx-for-monero-and-arweave-have-been-completed-results/) covers four reviews and subsequent changes. Neither certifies the selected pins or a QOIN integration. [NCC Group, Zcash NU5 Cryptography Review, 1 November 2021](https://www.nccgroup.com/media/hzlftzlu/_ncc_group_zcash_nu5_publicreportfinal.pdf) specifies historical review boundaries, including Orchard `93a7f1db228479228f768e9d86dd5868e4c2ff1e` with a circuit exclusion in that scope. It does not cover the later comparison revision or a PQ redesign. [QRL's 6 June 2018 summary](https://www.theqrl.org/blog/red4sec-security-audit-concludes-a-summary/) is a project account, not verification of v4.0.0. No matching independent audit is established here for WAVEnote, RandomWOW modifications, Abelian integration, wallets or distribution.

**Benchmark status is unmeasured.** Before adopting PoW, review changes since both pins and pin the precise candidates again. Use the same compiler flags, nonce range, correctly sized keys, warmup and at least five repeated runs on low-memory and desktop x86-64, ARM64 and a thermally constrained mobile device with explicit consent. Compare one thread and physical-core saturation, light/full, interpreter/JIT, cold seed initialization and epoch changes. Record model, RAM, OS, compiler, frequency policy, huge pages, hashes/s, J/hash, peak RSS, throttling and p95 verification latency under valid and invalid loads. Check exact hashes per algorithm against independently built miners. Use sandboxed workers and strict executable-memory controls. Evaluate ASIC and pool concentration, botnets, memory asymmetry and possible quantum search advantage. No performance, decentralization or quantum-speedup guarantee follows from a CPU design. Do not ship a configuration on the strength of a reference build.

## 11. Acceptance and release

### Additional conformance vectors

- Amounts. One atom is 15 zero bytes then 01. 2^64 encodes as `00000000000000010000000000000000`. Omega cap encodes as `0000000000000001c9f78d3bc4800570`. At C−1 pay one atom, at C pay zero. Reject C+1 as issued, 15 or 17 bytes, negative input, booleans, overflow and noncanonical text.
- Header serialization only. Use version 1, network bytes 00…1f, genesis and parent each 32 copies of 02, height 1, time 300, target 1000, suite 1, body ID 32 copies of 03 and nonce 42. The 192-byte header yields `9a0b2bd2f53fc4afc840f60480f66adf1adf323dd74f5a305b6515690e8875cf` under D("BLOCK", header). This is deliberately **not** a valid block or PoW vector.
- Retarget arithmetic. With parent target 1000, Tmax ≥ 4000 and height 721, elapsed 1, 216000 and 999999 yield 250, 1000 and 4000 respectively. At height 720 use the original target. Reject exact median time. Defer rather than permanently reject a header 7201 seconds ahead.
- Work arithmetic only. Let M = 2^256−1. T = M yields work 1 and T = floor(M/4) yields 4. With a synthetic validator, two successive work-1 blocks lose to one work-4 sibling of the first. Undo second then first, attach sibling. Two work-1 siblings keep the existing tip. M here is a unit-test boundary, outside the proposed network Tmax.
- **OPEN DECISION** vectors `GENESIS_KAT`, `POW_KAT`, `PRIVATE_SPEND_KAT`, `ROTATION_KAT`, `ALIAS_KAT` and `ARCHIVE_PROOF_KAT` require selected schemas and independent generation. Missing fixtures MUST fail activation checks. No placeholder is a successful test.

### Ordered gates

Each phase requires retained inputs, expected and observed outputs, source IDs, hardware, build flags, failures and an independent reproduction where applicable. All gates below remain open except the documented inventory and isolated component evidence. A plan, simulation, single-host fixture or CI badge cannot pass an integration gate.

| Phase | Evidence required to advance |
|---|---|
| 1 · Inventory | Confirm paths, licenses and upstream pins. Review this draft, freeze profile IDs and record all decisions with owners and rationale. |
| 2 · Consensus testnet | On independent hosts replay canonical bytes with identical roots, issuance and tips. Test malformed and valid blocks, boundary targets and times, equal work, shorter heavier fork, deep reorg, partition/rejoin, conflicting spends, overflow, crash at each journal stage, restart, pruned recovery and hostile peer sync. |
| 3 · Mining | Two independent miners and verifier reproduce known answers across CPUs, seed transitions and modes. Measure the comparison above. Fuzz malformed templates, oversized frames, stale work, resource exhaustion and peer failures. |
| 4 · Tape B | Match complete WAV and record bytes on ARM64 and x86-64 with independent implementations. Reorg and regenerate a suffix, race an orphan render, reject edited bytes and show identical A state with audio and all storage disabled. |
| 5 · Graysend | Select reviewed construction and parameters. Reject forged membership, duplicate or alternate nullifiers, negative and overflowing values, inflation, replay, malformed proof, modified fee or recipient, cross-suite substitution and excessive disclosure. Publish privacy analysis, mobile measurements and independent cryptographic audit with fixes retested. |
| 6 · Wallets and names | Restore on a second device. Exercise each lost key, two lost or stolen keys, duplicate signer, malicious backup, stale rotation, wrong network, conflicting update and migration rollback. Race commits, copied reveals, expiry, confusables, name collisions and reorgs. Run privacy regression and archive failure tests. |
| 7 · Distribution | Pin dependencies, toolchains, submodules and actions by digest. Two independent clean builders compare outputs. Produce SBOM, provenance, checksums and signed release manifest, verify signatures out of band, test compromised-signer recovery, publish vulnerability reporting and remediation process and resolve audit findings. Protect signing material and private source. |

**Six gaps** are native consensus, private payments, mining, global names, independent audit and secure distribution. Each needs its own evidence. Mainnet additionally requires explicit economic approval, documented residual risks, independent security review, adversarial public testnet results and separate genesis authorization. No automatic promotion, deployment or real-money fallback.

**Smallest next change.** Add a strict 192-byte header codec and the serialization fixture above to repository tests in Python and C++. Compare bytes, reject truncation, trailing bytes and wrong network, and keep the resulting test outside production acceptance. Do this before adding PoW, contacts with peers or genesis data.
