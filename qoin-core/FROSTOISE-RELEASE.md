# Frostoise PQ10 release contract

Two application families only: My.Qoin for everyday users; Frostoise for miners, audio and node operators. Qoin-core is the shared protocol backend. QoinWAVer, Qclouds and Frostnoise are internal engines/roles, not separate consumer app brands.

## Alpha acceptance
- Preserve My.Qoin's existing signed .qoin.me identity, encrypted backup/restore, offline signing and production authorization.
- Frostoise Android has a separate package ID so earlier alpha installs are not overwritten. Do not uninstall earlier wallets or miners. A new miner needs a new authorization.
- Frostoise accepts only authorized signed notes, validates both ML-DSA signatures and reconstructs the expected audio hash, saves local .qnote records and plays reconstructed WAV previews or locally selected audio.
- The headless Java profile can start the local Frostnoise registry, verify exported .qnote files and import them into its local archive. The node is loopback-only until network hardening.
- No network consensus, real issuance, live payment, global name uniqueness, streaming account authentication, Graysend, WavZ or decentralized social implementation is implied by this alpha.
- Full/pruned/archive P2P roles must come from Qoin-core's Wownero-derived implementation, with isolated network/genesis and mandatory post-quantum spending. Never start unmodified upstream as QOIN.
- Preserve required features in the release contract even when they are not implemented in an alpha. Do not present placeholders as live balances, live blocks or mining income.
