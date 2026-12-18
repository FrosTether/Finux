# Finux repository index

Canonical ecosystem integration: **FrosTether/Finux (main)**. Current private Rust QOIN protocol development: **FrosTether/Frostnote** (devnet, not mainnet).

| Repository | Disposition |
| --- | --- |
| Finux | Keep; ecosystem integration |
| Frostnote | Keep private; integrate verified protocol into qoin-core after comparing native implementations |
| Graysons-Wallet | Migrate supported Android functionality into My.Qoin; preserve signing, history and APK links |
| Getqoin | Reconcile website and wallet with Finux/qoin-site and qoin-mobile |
| frost-os | Migrate unique Ionic/OS code; deduplicate identical contract |
| Blokiechain | Keep puzzle engine; integrate through a versioned interface |
| Frostether | Preserve project links and server until migration |
| Frostcoin-FCN-client | Legacy audio client; retain until Git LFS and release assets backed up |
| Frostchain | Archived historical source; retain full history |
| qoin | Separate commercial ERC-20 generator; preserve commercial license and native-QOIN branches |
| FINP | Independent inventory product |
| NILeonida- | Independent GTA editor |
| alsitter | No branches found; check chemical archive deployment before removal |
| Frostverse, FrostCrafts | No branches found; deletion candidates after metadata and deployment checks |
| Frost-ledher, FrostMines, FEX, FrostChain-core | Legacy default-branch documents preserved under docs/legacy-repositories; source repositories remain intact |

## Audit evidence (2026-12-17)

- 19 accessible repositories; four archived.
- Finux main: 615 root entries, 29 groups of nonempty files with identical Git blob hashes.
- Finux branch comparison (ahead/behind main): finux-qoin-devnet 0/11; FrosTether-patch-1 0/774; finux-qoin-website 1/9; qoin-core-wownero 82/3; pq07-android-private-alpha 30/3; frostmines-update 1/799; trackend-cook 1/11.
- Zero-ahead branches are pruning candidates; check open PRs and deployment references first.
- Legacy documents copied unchanged from their repositories' default branch. Their old protocol descriptions are historical, not current consensus specifications.

## Migration rules

Keep private code private. Preserve licenses, all Git refs, release assets, LFS objects, issues and deployment bindings before retirement. Check file dependencies before removing byte-identical aliases. Test builds and verify routes, wallet compatibility and network parameters before merging. No mainnet activation, deployment, or repository deletion is authorized by this index itself.
