"""Offline development commands; never handles spend keys or funds."""
import argparse
import json
from pathlib import Path
import omega_policy as policy
import omega_resonance as resonance

def ident(raw):
    try:
        b=bytes.fromhex(raw)
    except ValueError as exc:
        raise argparse.ArgumentTypeError("expected 64 hex digits") from exc
    if len(raw)!=64 or len(b)!=32:
        raise argparse.ArgumentTypeError("expected 64 hex digits")
    return b

def main():
    p=argparse.ArgumentParser(prog="qoin")
    s=p.add_subparsers(dest="command",required=True)
    s.add_parser("status")
    a=s.add_parser("emission")
    a.add_argument("--issued-atoms",type=int,default=0)
    for name in ("render-audio","verify-audio"):
        a=s.add_parser(name)
        a.add_argument("path",type=Path)
        a.add_argument("--chain",type=ident,required=True)
        a.add_argument("--block",type=ident,required=True)
        a.add_argument("--height",type=int,required=True)
        a.add_argument("--band",choices=tuple(resonance.PULSES),default="delta")
    a=p.parse_args()
    try:
        if a.command=="status":
            print(json.dumps({"mode":"OMEGA-REFERENCE-NO-FUNDS","connected":False,"spendable":False,"private_spends":False}))
        elif a.command=="emission":
            print(json.dumps({"cap_atoms":str(policy.CAP),"subsidy_atoms":str(policy.reward(a.issued_atoms)),"status":"proposed"}))
        elif a.command=="render-audio":
            if a.path.exists():
                p.error("refusing to overwrite existing file")
            print(resonance.write(a.path,a.chain,a.block,a.height,a.band))
        else:
            ok=resonance.verify(a.path,a.chain,a.block,a.height,a.band)
            print("VERIFIED AUDIO ONLY" if ok else "REJECTED")
            return 0 if ok else 1
    except (ValueError,OSError) as exc:
        p.error(str(exc))
    return 0

if __name__=="__main__":
    raise SystemExit(main())
