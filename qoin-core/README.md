# Qoin-core / Frostnoise development

**New development baseline:** [OMEGA-NEXT.md](OMEGA-NEXT.md). The specifications below describe historical LAB12/PQ prototypes, not the next policy candidate. Do not activate or mix these monetary/network rules.

Upstream snapshot: https://github.com/wownero/wownero/commit/0447e27d8e5d69315b53d9c0d13a0adc0ac07782
Source lives under upstream/. Original licenses retained; malformed submodule metadata normalized. This is a software fork foundation, not a live QOIN chain. Do not run the unchanged upstream daemon as QOIN or connect it to QOIN clients.

## Consensus work order
1. Isolated network ID, new genesis, separate ports/address prefixes/data directory; remove inherited seeds, checkpoints, chain history, hardfork heights and trust assumptions.
2. Migrate all monetary fields, serialization, database, RPC and arithmetic from uint64 to checked 128-bit atomic amounts (12 decimals; 33M cap is 33,000,000,000,000,000,000 atoms). Reject noncanonical encoding and overflow.
3. Mandatory ML-DSA-87 authorization; no classical-only spending fallback. Implement and independently review the full privacy protocol, including commitments, nullifiers, ownership and value conservation. Existing RingCT cannot simply be relabeled post-quantum.
4. Use independently validated CPU proof of work; evaluate RandomWOW/RandomX against quantum mining and conventional ASIC/centralization risks. Q1337 is public deterministic metadata, not secret entropy. Audio reconstruction or playback alone is not proof of work.
5. Qclouds: chain commitments plus replicated note archives; design objective availability and storage-payment rules; enforce cap and 90/10 reward conservation.
6. Name claims: consensus-enforced canonical lowercase aliases with front-running protection; registry service alone is not a global authority.
7. Frostnoise: full/pruned/archive/remote headless modes; restrict RPC, no wallet spending keys on nodes. Build reproducible packages and run isolated multi-node reorg/partition/fuzz tests before mainnet.

## Feature continuity
Existing Android source under pq07-android remains intact. Retain signed .qoin.me names, encrypted local vault, Drive-compatible document backup/restore, offline signing and miner authorization, Qclouds tab, 156-second deterministic notes and cancellation. Global registration, live payments, live explorer and real mining are not yet implemented. Graysend, WavZ, Frost Sub-Zero, recovery, streaming/visualizer and social sharing remain requirements, not claims of completion. Keep legacy installs and backup compatibility; release regression tests required before replacement.

## Monetary reference
33,000,000 Q cap, zero premine, initial 13.3701337 Q, 300-second target, 136+8+156 seconds proposed, 68 calendar months plus one day between halvings. Tail floor 1.33701337 Q is a proposed default, not activated consensus. Subsidies stop at cap, with fees thereafter. Calendar boundaries require consensus timestamp rules and an agreed genesis. No admin minting. No real funds until independent audit and release gates.

## Consolidation (PQ10)
My.Qoin retains wallet, signed name, Drive-compatible encrypted backups, and explorer interface. Frostoise unifies the QoinWAVer studio, a verified persistent local Qclouds note archive, music playback and Frostnoise status. Headless Frostnoise is the server profile; full P2P Wownero-derived integration remains pending. Local archives and toy work are not blockchain consensus. No real rewards. Both app IDs remain isolated from older alpha installs; preserve previous keys and backups.
