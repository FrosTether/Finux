# Omega native development components

This directory builds a C++ monetary reference for the new Finux Qoin chain.
It is NOT a node, wallet, or native currency release. It preserves the exact
owner-specified supply: 33,000,000.08241991 QOIN at 12 decimals. It implements
the same proposed declining subsidy as reference/omega_policy.py. The
16-byte big-endian amount format is a candidate for new accounting fields,
not the existing Wownero transaction encoding. No genesis or funds exist.

Build on Ubuntu with CMake, a C++17 compiler and Boost headers:
    sudo apt install build-essential cmake libboost-dev
    cmake -S qoin-core/native -B build/qoin-native -DCMAKE_BUILD_TYPE=Release
    cmake --build build/qoin-native --parallel 2
    ctest --test-dir build/qoin-native --output-on-failure
    ./build/qoin-native/qoin-omega-money status

The imported Wownero snapshot uses uint64_t for lifetime issuance, amounts,
coinbase validation, block templates, fee calculations, alternative chains,
database persistence, wallet totals, serialization and RPC. Do not replace
MONEY_SUPPLY alone: this cap is 33000000082419910000 atoms, above uint64.
Migrate and audit those paths, including intermediate arithmetic, penalty
calculation, range proofs, reorg rollback and exact RPC strings, before
activating the policy. Existing consensus fields and proof ranges must not
be silently truncated. Fees transfer existing funds; only actual coinbase
subsidy adds to issuance. Reference code does not implement block penalties,
coinbase validation or confidential transactions.

## Native build baseline
The upstream-compile job compiles the pinned imported Wownero source only
to establish a build baseline. It must never launch the upstream daemon,
connect to WOW peers, or distribute its binaries as QOIN. QOIN still needs
an independent genesis, identifiers, address format, hardfork rules, seeds
and data directory, audited private post-quantum spending and node/miner
integration. See ../OMEGA-NEXT.md. Audio transport and receipts remain
optional and cannot authorize spending or establish consensus.
