# FrostChain (clean)

Open-ledger FrostChain tooling for **FrosTether / Finux**.

## Mine tonight

See [docs/MINE-TONIGHT.md](docs/MINE-TONIGHT.md).

```bash
cd apps/frostbyte
python3 -m frostbyte mine --once --mode theta --username YOURNAME
```

**Delta** = low CPU verify · **Alpha** = medium · **Theta** = full mint-to-verify.

## Layout

| Path | What |
|------|------|
| `apps/frostbyte/` | FrostBytes miner CLI + resource tiers |
| `apps/graysons-wallet/` | Grayson’s Wallet (Fort Knox PWA / Android) |
| `contracts/src/FrostHashes.sol` | Scaffold: mint-to-contract, digest-bound (not deployed) |
| `sites/finux.tech/` | Portal + FrostBytes UI |

## Hard rules

- Stay on **ETC** for DeployETC until Jacob says go.
- Never invent contract addresses.
- Never put seeds, spend keys, SSN, DOB, or phone in recovery or git.
- FrostHashes digest `0x35c63bee…f3ae` is a **hash**, not an address.

## Deprecated

`FrosTether/Frostchain` (old Termux dump) is retired. Use this repo.
