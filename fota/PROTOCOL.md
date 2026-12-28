# FOTA/1 — Frozen Over-The-Air protocol

FOTA/1 is how a Finux device (a Frostbox Pi, a phone running a Finux app, a
FrostQoin node) gets updates it can trust from a host it doesn't. It replaces
the earlier sketches in this repo (`FOTA.html`, `frost_ota_push.py`,
`GrokOTAMonitor.py`, `froid_ota.py`), keeping their good ideas: a manifest
with a SHA-256 (`frost_ota_push.py`) and A/B partitions with self-healing
rollback (`GrokOTAMonitor.py`).

"Frozen" means a release can't be changed once it's signed: every byte of the
payload and every field of the manifest is covered by two signatures.

## 1. Goals

1. **Only Jacob's keys can ship code.** A hacked host, CDN, Wi-Fi network or
   DNS can't push anything a device will run.
2. **Quantum-safe today.** Each manifest is signed with Ed25519 *and*
   ML-DSA-87 (FIPS 204, the same scheme the Qoin vault uses). A device needs
   both to verify, so breaking one algorithm isn't enough.
3. **No going backwards.** A host can't replay an old, buggy release
   (rollback attack) or keep showing a stale one forever (freeze attack).
4. **Can't brick.** A bad update is caught by a health check and the device
   stays on, or returns to, the last good slot without anyone touching it.
5. **Cheap to host.** A release is static files. No update server, database
   or device registry is needed.
6. **No secrets on devices.** Devices hold only public keys.

## 2. Keys

A **signing key** is a pair: an Ed25519 key and an ML-DSA-87 key. Its
`key_id` is the first 16 hex digits of
`SHA-256("FOTA/1 key\n" || ed25519_pub || ml_dsa_87_pub)`.

The secret file (`fota-signing.key`, mode 600) holds both 32-byte seeds and
stays offline, on the machine that builds releases.

A **trust file** (`trust.json`) is what a device pins:

```json
{
  "protocol": "FOTA/1",
  "threshold": 1,
  "keys": [
    {"key_id": "e5b709cae35e378c", "ed25519": "<64 hex>", "ml_dsa_87": "<5184 hex>"}
  ]
}
```

`threshold` is how many listed keys must sign a manifest. Use 2 with two keys
on two machines if you want no single stolen laptop to be enough.

## 3. A release

A release is a folder with two files, published together at one base URL:

```
manifest.json
<payload file>     e.g. frostbox-1.4.0.tar.gz, Cookie.apk, trust-next.json
```

`manifest.json`:

```json
{
  "signed": {
    "protocol": "FOTA/1",
    "product": "frostbox",
    "channel": "stable",
    "version": "1.4.0",
    "sequence": 7,
    "created": 1798448000,
    "expires": 1801040000,
    "install": "archive",
    "payload": {
      "file": "frostbox-1.4.0.tar.gz",
      "size": 48213,
      "sha256": "<64 hex>",
      "sha3_512": "<128 hex>"
    },
    "notes": "Faster menu sync"
  },
  "signatures": [
    {"key_id": "e5b709cae35e378c", "ed25519": "<128 hex>", "ml_dsa_87": "<9254 hex>"}
  ]
}
```

| Field | Meaning |
|---|---|
| `product` | What the device runs. A device refuses other products. |
| `channel` | `stable`, `beta`, etc. A device refuses other channels. |
| `version` | Shown to people. Never used for ordering. |
| `sequence` | Whole number that goes up with every release on that product and channel. This is what ordering uses. |
| `created`, `expires` | Unix seconds. A device refuses an expired manifest. Default lifetime is 30 days, so re-sign (same payload, next sequence) at least monthly. |
| `install` | `archive` (zip or tar, unpacked into a slot), `file` (copied as is, e.g. an APK), or `trust` (a new trust file, for key rotation). |
| `payload.file` | A plain file name next to the manifest. No folders. |
| `payload.size`, `sha256`, `sha3_512` | Exact size and two hashes of the payload. |

### Signing

```
message   = "FOTA/1 manifest\n" || canonical_json(signed)
canonical = JSON with sorted keys, separators "," and ":", UTF-8, no extra spaces
```

Each signer adds one entry with both signatures over the same message.

## 4. What a device does

State lives in one folder per product, e.g. `/var/lib/fota/frostbox`:

```
trust.json        pinned keys, copied there once when the device is set up
state.json        installed sequence and version, active slot, failed sequences
slots/A  slots/B  the two install slots
current -> slots/A or slots/B   (the app runs from here)
```

On every check (a timer, every 15 minutes by default):

1. Download `manifest.json` (refuse anything over 256 KB).
2. Verify signatures: at least `threshold` pinned keys, each with **both**
   Ed25519 and ML-DSA-87 valid. Otherwise stop.
3. Check `protocol`, `product`, `channel` and `install`.
4. Check `expires` is in the future. **(freeze attack)**
5. Check `sequence` is greater than the installed one, and isn't in the
   failed list. **(rollback attack)**
6. Download the payload, stopping once it passes `payload.size`. Check the
   size and both hashes. Otherwise delete it and stop.
7. For `trust`: check the new trust file parses, replace `trust.json`, record
   the sequence. Done. (Key rotation: the old key signs the new keys in.)
8. Unpack into the **spare** slot. Refuse any archive entry that points
   outside the slot or is a device file.
9. Run the health check against the spare slot (`$FOTA_SLOT`). If it fails,
   record the sequence as failed and stay put.
10. Switch `current` to the new slot with one atomic rename.
11. Run the health check again through `current`. If it fails, switch back,
    record the sequence as failed, stop.
12. Save the new sequence, version and slot.

A manual `rollback` switches `current` back to the previous slot and marks
that sequence as failed. The installed sequence doesn't go down, so an old
manifest still can't come back in; the fix ships as a newer sequence.

## 5. What it protects against

| Attack | Stopped by |
|---|---|
| Host or network swaps the code | Payload size and SHA-256 + SHA3-512 are signed |
| Host edits the manifest | Both signatures cover the whole `signed` body |
| Someone with a future quantum computer forges Ed25519 | ML-DSA-87 must also verify |
| Bug in the ML-DSA code | Ed25519 must also verify |
| Replaying an older signed release | `sequence` must go up |
| Hiding new releases forever | `expires` |
| Endless download to fill the disk | Size limit from the signed manifest |
| Zip-slip / tar path tricks | Entries outside the slot are refused |
| One stolen signing laptop | `threshold: 2` with two keys |
| A release that boots but breaks | Health check before and after switch, then rollback |

Not covered in v1: encrypting the payload (releases are public), and
stopping someone who has your offline signing key. Keep that key off any
machine that also serves releases.

## 6. Transport

Anything that serves static files: GitHub Releases, Cloudflare (Pages, R2 or
a Worker), surge.sh, or `fota.py serve` on a LAN. HTTPS is preferred but not
relied on. `file://` and plain paths work too, for USB sticks.
