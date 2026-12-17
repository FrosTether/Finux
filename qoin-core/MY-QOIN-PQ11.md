# My.Qoin PQ11 node integration

The Android wallet uses the imported Wownero daemon's read-only JSON-RPC methods get_info and get_last_block_header (upstream/src/rpc/core_rpc_server.h). Reported headers and height are diagnostics, not verified QOIN chain state. No spending RPC is allowed. Frostnoise's existing local test registry uses /status, /claim and /name/NAME; signed public-only name claims can be explicitly submitted and checked against the local public address.

## Connecting
Use a trusted HTTPS origin without a path, credentials, query or fragment. The current headless Frostnoise server listens on loopback only; for development use a private VPN or private HTTPS reverse proxy with an Android-trusted certificate and appropriate access restrictions. Do not expose the prototype to the public internet. No hosted node is provisioned by this release. Standard HTTPS is transport protection, not a promise of post-quantum TLS. A selected server can misreport state; its name reservations are local only.

## Migration
PQ11 uses a new application ID to avoid replacing independently debug-signed alpha APKs. Export your PQ09 .qoinvault through Drive/Files, install PQ11 alongside PQ09, then restore that file using the original passphrase. Do not uninstall the previous wallet or create a replacement identity if you want to preserve the key. The backup wire format and Frostchain production credentials remain compatible. Public alias/key data is visible in the encrypted vault envelope.

## Scope
The imported Wownero source is not yet a consensus-compatible QOIN daemon. Native post-quantum transaction validation, Graysend, WavZ, P2P synchronization, globally unique aliases and spendable mining rewards are not implemented. All current money tests are isolated and disposable. Preserve existing apps and the agreed 33M cap, 13.3701337 initial subsidy and 300s target. No real funds.
