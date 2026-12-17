# Finux Qoin — unified Omega development baseline

Status: development reference only, no genesis, no real funds, not audited.
This is the proposed next baseline, not a modification to any existing ledger.
Use this document for new work; older LAB12 and PQ07–PQ11 documents describe
historical prototypes. Their keys, backups and data must not be deleted.

## Product ownership
- Qoin-core: one native Wownero-derived daemon, validation and shared wallet library.
- QoinWeaver: sole WOWRig-derived mining application; no second mining frontend.
- Qoin.me: desktop wallet, planned WOWlet-derived frontend.
- My.Qoin: Android wallet, not a second currency or a bundled miner.
- Qoin CLI: headless access to the same node and wallet library.
- Ice Lynx: public read-only explorer; never asks for private keys or view keys.

## Policy candidate
Use reference/omega_policy.py: zero premine, 12 decimals, 300-second target,
33,000,000.08241991 QOIN maximum, 13.375 initial subsidy, smooth remaining
supply proportional decay and bounded 2.25 tail. Fees transfer existing coins,
not additional issuance. Use checked 128-bit serialization and wider intermediate
arithmetic where necessary. This exact owner-specified cap supersedes earlier rounded 33M, 100M and Monero-scaled proposals.
Do not activate node/storage payouts until objectively validated and audited.
No owner allocation, privileged mint, ICO, or promised investment return.
This policy still needs native monetary arithmetic and economic security review.

## Security and networking
Preserve upstream validated proof-of-work/fork choice until the independent
network ID, genesis, addresses, seed nodes and difficulty rules are implemented.
Evaluate RandomWOW and test native miner/daemon hash vectors. Never replace
PoW with playback, audio files, self-reported hardware class or thermal data.
DAG/Tangle-inspired propagation is an optional content graph, not a second
settlement or finality system. Bound messages, parent references, fanout and
storage; verify canonical hashes; validate all transactions independently.
Do not make archive availability or sound generation a consensus dependency.

Use reviewed TLS 1.3 libraries supporting X25519MLKEM768 (RFC 10024) for
experimental hybrid peer sessions; require authenticated peer identities
and downgrade protection. Hybrid key agreement alone does not provide
post-quantum authentication. KeyUpdate refreshes traffic keys, but does not
provide recovery from a compromised current secret; fresh authenticated
ephemeral handshakes are needed. Do not invent rotating cipher algorithms.
Use ML-DSA/SLH-DSA for independently reviewed public identity/authentication
and software signing designs. Never derive private keys from public audio.

Native private spending is a mainnet gate, not solved by a public signature.
Review anonymous authorization, confidential commitments and balance/range
proofs, recipient discovery, nullifiers, transaction linkability and metadata.
Use explicitly public transfers only when users consent to irreversible
disclosure. No real-money public-only fallback. Protect offline recovery and
validate backup restoration on a second device. Names are optional and require
authenticated fresh destinations; no global uniqueness claim before consensus.

## Sine layer
reference/omega_resonance.py defines deterministic integer PCM, stereo 8 kHz,
300 s, signed 16-bit, with SHAKE256 public tone selection and SHA3-512 rendering
commitment. Left carrier uses 4/7.83/11.11 Hz amplitude modulation; right
selects nine frequencies in 30-second segments. Band-tagged renderings are
different; they are not universal consensus commitments. Never insert a
final-block-derived commitment into that same block. Generation and
verification are optional, after ordinary block acceptance; the CLI accepts
arbitrary IDs for offline testing and cannot assert that a real block exists.
Future acoustic data transport requires framing, error correction, bounded
decoding and authenticated payloads; this renderer is not a data modem.
8 kHz stereo PCM costs ~9.6 MB per block, so render on demand instead of
requiring every node to store/transmit WAVs.

## Release gates in order
1. Reference tests and cross-platform golden vectors; independent native build.
2. Isolated zero-value network, two independent hosts, restart/sync/reorg,
   replay, double spend, malformed message and supply conservation tests.
3. Native mining, permission-based adaptive thermal limits and wallet recovery
   across desktop/mobile/CLI; no mining on battery by default.
4. Independent PQ privacy review, audited proofs and implementation; no funds
   before completion. Document limitations and open issues publicly.
5. Reproducible signed packages, public testnet, security disclosure policy,
   usability testing, then explicit approval of mainnet genesis.

Sources: https://csrc.nist.gov/projects/post-quantum-cryptography
https://www.rfc-editor.org/rfc/rfc10024.html
https://www.rfc-editor.org/rfc/rfc8446.html
https://github.com/monero-project/research-lab/issues/167
https://github.com/duggavo/wowrig

Run offline reference tests: cd qoin-core/reference && python3 -m unittest discover -v
Run CLI: python3 omega_cli.py status
