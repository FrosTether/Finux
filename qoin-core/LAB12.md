# FINUX QOIN / LAB12
Private engineering build for disposable identities and transparent test balances only. No real deposits. No assurance of financial safety or quantum immunity. This integration extends branch qoin-core-wownero at 57535c06bc482d56f7ba27fadebf479dc794e4c3. The supplied source ZIP is the build subset. The repository contains the full upstream tree.

## Android test
Install My-Qoin-LAB12.apk and Frostoise-LAB12.apk together. Keep earlier apps installed. LAB12 uses distinct application IDs and a test signing certificate. Back up any old vault before testing. Never import valuable credentials. Use the Android file picker for encrypted .qoinvault backups. Public labels and keys remain visible. Drive requires an installed document provider. There is no account reset or direct iCloud integration.

1. Create a disposable My.Qoin identity and a separate encrypted Frostoise miner key. Save the wallet backup. Copy the miner public key.
2. In My.Qoin enter the wallet passphrase on Wallet, then open Tools, paste the miner public key and authorize seven days. Paste the copied public credential into Frostoise. Keep the wallet password out of Frostoise.
3. For a first name claim, enter the wallet password in My.Qoin and use Qclouds → Sign my test name claim → Copy last signed order. Paste that public order into the LAB12 section of Frostoise. An empty order also works for a plain block.
4. Enter the miner password and choose Produce next LAB12 block. Stay in the foreground. Export the public .fqc chain. In My.Qoin → Qclouds import the file, then Verify history & show balance. This is the lab balance. The main wallet has no live network balance.
5. To test a transfer, use another disposable recipient address or a name already in this chain. Enter the password on Wallet, then review and sign the public test payment in Qclouds. Copy the order into Frostoise at the same tip. Wait at least 300 seconds from the previous block before producing. Export and reimport the extended history on each wallet. An order becomes stale after any intervening block. Clear old orders before producing an empty block. A conflicting history is refused.
6. LAB12 history and wallet backups are separate. Keep both. Clipboard data, public balance history and names are visible. A restored key alone cannot recover missing history.

## Desktop and headless
Linux uses Java 17+ with Swing. Install the .deb and launch Frostoise LAB12 from the application menu. Windows x64 requires Java 17+ on PATH. Extract the whole ZIP before starting Frostoise.exe. The desktop GUI verifies .fqc and .qnote files. The Android apps provide production and wallet actions. No automatic services are installed.

Run these Linux commands in a private test directory. Keep node directories separate. For Windows substitute Frostoise.exe for frostoise-lab.
    
    umask 077
    mkdir -p A B
    cp example.fqc A/history.fqc
    frostoise-lab verify-chain A/history.fqc
    frostoise-lab serve A 18770

In another terminal in the same working directory, start the replica.

    cp A/peer.pub B/source.pin
    frostoise-lab serve B 18771 18770 B/source.pin

The source loads history on startup. Stop it before replacing its history with a verified extension. The replica pulls every three seconds, checks the node signature and replays the proposed chain before atomic replacement. Pin the source's peer.pub through an independently authenticated channel. Protect peer.key with operating system permissions. It is a plaintext server identity with no spending authority. The test registry remains independent and runs with 'frostoise-lab registry registry-data' on 127.0.0.1 port 8789. Never publish these listeners. No public DNS changes are required. The TLS regression script uses a temporary test certificate and separate test trust store.

## Changes and limits
- Existing PQ11 identity format, encrypted restore, read-only upstream RPC, offline signing, seven-day authorization, local music and PQ10 archives retained. Added an isolated Java test ledger shared by the APKs and headless verifier. Original headless registry and archive code restored from the owner's PQ10 distribution.
- Distinct network and zero-premine genesis. No WOW seeds or peer connections. WorkTarget ports the imported Wownero difficulty.cpp overflow test to big-endian 32-bit limbs. The small fixed threshold is test work. Signed Qclouds notes bind the parent, credential, timestamp and order through SHAKE256. Playback is optional. Neither heat nor audio demonstrates scarce resources. No RandomWOW or production daemon integration.
- Amounts follow the existing 12-place reference during testing, bounded to 33M Q with BigInteger. First subsidy 13.3701337 Q. Halving calendar anchored provisionally at 2026-01-01 UTC, repeated 68 months plus one day. Tail off. 10% reserved and inaccessible. Storage eligibility, bonding, withdrawal and availability proofs remain undecided. The 136/8/156 phases remain reference timings. Validation checks a 300-second timestamp gap and reconstructs 156 seconds of PCM. Timestamps can be backdated.
- Every LAB12 order requires ML-DSA-87 and the current tip. SHA3-512 fingerprints. Single public order per block. The local first-claim rule cannot guarantee global names or prevent front-running. Only extensions accepted, 64-block bound. No fork choice, reorganization, censorship resistance, private payments, WavZ, or mainnet. No full or pruned peer discovery.
- Each pull generates a fresh ML-KEM-1024 key pair. The source signs the requester key and encrypted response with its pinned ML-DSA-87 identity. AES-256-GCM protects the response. This experimental protocol lacks client authentication, ratchet analysis and assured memory erasure. Anyone able to reach the local port can request public history. A dishonest source may withhold blocks. No spend-key rotation or theft recovery is implied. Compromised spending keys can spend. Leap-day retirement and emergency migration remain unimplemented.
- No release signing key is included. Establish an owner-controlled signer, independent review, provider verification, physical device testing, cold restore drills, hostile network tests and audited privacy before release.

## Regression and build
From repository root set TOOLS to an absolute directory with ecj-3.37.0.jar, bcprov-jdk18on-1.80.jar, json-20240303.jar, junit-4.13.2.jar, hamcrest-core-1.3.jar. Use Java 17 or later, Python 3, Go, zip and dpkg-deb. For Android add sdk/android.jar (API 35) and android-15/ (Build Tools 35). Set KEYSTORE and PASSFILE to private external paths for an authorized test key with alias finux. The custom LAB12 build overrides package IDs. The existing Gradle workflow targets the older package IDs.

    bash qoin-core/lab12/test.sh
    bash qoin-core/frostnoise/check-private.sh
    bash qoin-core/frostnoise/check-sync.sh
    bash qoin-core/lab12/android.sh
    bash qoin-core/lab12/package.sh

The sync regression takes over five minutes. It creates temporary keys, makes a signed name claim and payment, checks replay, runs two loopback nodes, checks the peer pin and tests restart. The temporary keys are discarded. Never use this build for real funds.

## Operator-controlled peer rotation
Stop both processes first. Preserve the original node directory securely and keep a separate trusted copy of the public pin on B. For a planned rotation, run the first command on A. Verify its printed SHA3-512 fingerprint through an independent trusted channel. Transfer only the public transition.bin to B. Replace EXPECTED_HEX with the independently checked fingerprint.

    frostoise-lab rotate-peer A NewA
    frostoise-lab repin-peer B/source.pin NewA/transition.bin EXPECTED_HEX
    frostoise-lab serve NewA 18770
    frostoise-lab serve B 18771 18770 B/source.pin

The last two commands run in separate terminals. The new directory receives a fresh peer signing key and a verified copy of history. This operation does not migrate the separate name registry. The old and new identities sign different purposes over the same ordered key pair. The receiving command verifies both signatures and the expected fingerprint against its current pin. It refuses replays against the updated pin. Local backup rollback remains possible. Keep the retired node offline and protect its old data. This procedure assumes trusted machines and an authenticated out-of-band fingerprint. For suspected compromise, suspend replication and re-establish trust independently. Wallet credentials are unaffected.

After building the desktop package, test rotation with the supplied disposable history.

    bash qoin-core/frostnoise/check-rotation.sh example.fqc
