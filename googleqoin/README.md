# Google Qoin · Finux Unix wallet lab

**Test units, no real value.** Local, transparent files, no network or
consensus. Not a Wownero or QOIN client. Never deposit assets or import real
keys. Not affiliated with or endorsed by Google LLC.

## Try two wallets

From the repository root on a Unix machine with Python 3.13 or 3.14:

```sh
app="$HOME/.local/share/googleqoin"
mkdir -p "$app"
python3 -m venv "$app/venv"
"$app/venv/bin/python" -m pip install -r googleqoin/requirements.txt
install -m 644 googleqoin/gq.py googleqoin/neuro.py "$app/"
gq() { "$app/venv/bin/python" "$app/gq.py" "$@"; }

gq init
gq mint 19
gq change
gq pay 7 payment.gq
gq balance                                      # 12
GQ_HOME="$HOME/.gq-second" gq init --mint "$HOME/.googleqoin/mint"
GQ_HOME="$HOME/.gq-second" gq receive payment.gq # 7
gq status
gq tick
```

`init` requires an empty directory. Use a fresh `GQ_HOME` for each wallet.
Start a new shell by defining `app` and `gq` again. `mint` creates arbitrary
positive integer test units; a wallet can hold at most 2^48 − 1 units.
`change` exchanges all notes for fresh serials without changing the balance.

## What a file represents

- `notes/<serial>.note` holds a power-of-two denomination, serial, owner key
  fingerprint and the mint's Ed25519 **and** ML-DSA-87 signatures. A loose
  note is owner-bound. Moving it by hand is not a payment.
- `pay` consumes the sender's notes, returns change and signs a fresh bundle
  with both wallet keys. The `.gq` file is **bearer data**: whoever redeems
  it first wins, including the sender. Deliver it privately. `outbox/` keeps
  a copy for recovery if exporting fails; don't issue another payment blindly.
- `receive` verifies the bundle and each note, rejects repeats and reissues
  notes under the receiver's keys. The mint serializes changes with `flock`
  and replays `pending.json` on restart. After interruption, run `status` and
  check `outbox/` before retrying. Keep wallet and mint paths in place.
- This is one trusted OS user's experiment. Use only your **own** mint on a
  local filesystem, never a downloaded directory, network mount or forked
  copy. The mint holds signing keys and `spent.json`; anyone controlling it
  can mint units or roll back history. The spent list grows with use. Copying
  or restoring old state defeats replay protection. Files are private by Unix
  permissions (directories 0700, keys 0600), **not encrypted**. No protection
  against a compromised account, disk loss or malicious local state.

## Leap cycle

Each wallet counts UTC dates from its own creation date in `epoch.json`.
Four 365-day cycles are followed by one off day (day 1,461, then 2,922,
etc.), independent of February 29. `mint`, `pay`, `receive` and `change`
pause for that date. All commands after initialization check for missed
rollovers before use, including `balance`, `status` and `tick`. Each due
rotation replaces `wallet.key`, reissues the held notes and records a count,
total and SHA-256 hash of the new note set under `checkpoints/`. This is
not secure disk erasure. Already exported payments remain redeemable.

Optional Linux automation for the default wallet, after installing as above:

```sh
mkdir -p ~/.config/systemd/user
install -m 644 googleqoin/systemd/gq-tick.* ~/.config/systemd/user/
systemctl --user daemon-reload
systemctl --user enable --now gq-tick.timer
```

The persistent user timer runs at midnight UTC (7 p.m. EST or 8 p.m. EDT
the preceding evening). Disable with `systemctl --user disable --now gq-tick.timer`.
For other wallets, set `Environment=GQ_HOME=/absolute/path` in a service override.

## Optional BrainFlow gate

```sh
"$app/venv/bin/python" -m pip install -r googleqoin/requirements-neuro.txt
gq pay 1 signal.gq --confirm neuro
```

The default [BrainFlow](https://brainflow.org/) synthetic board (`--board -1`)
usually declines. The first EEG channel supplies two seconds of baseline and
two one-second windows that must each reach twice its mean 8–13 Hz power.
Missing data, flat baseline, driver errors and timeouts decline. Samples stay
in memory. No implant integration, intent detection, medical use or identity
verification. Noise can also pass. This optional gesture does not replace the
keys and is not enforced on ordinary `pay`. Physical boards are untested;
`--board ID` accepts a BrainFlow ID and `GQ_SERIAL_PORT` sets a serial device
when needed. Boards requiring other connection parameters are not configured.

Run `"$app/venv/bin/python" -m unittest discover -s googleqoin/tests -v`
from the repository root. Signal tests skip without BrainFlow.

The [public page](https://googleqoin.finux.tech/) serves only
[`googleqoin-site/public/`](../googleqoin-site/public/). Never serve the
repository root, a wallet directory or a mint.
