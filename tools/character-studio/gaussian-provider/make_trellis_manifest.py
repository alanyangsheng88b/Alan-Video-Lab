#!/usr/bin/env python3
"""Write a local manifest draft; it never enables the deployment automatically."""
import argparse, hashlib, json, os
from pathlib import Path
import sys

def file_pin(path):
    p=Path(path).absolute()
    with p.open("rb") as f:
        return {"path":str(p),"sha256":hashlib.file_digest(f,"sha256").hexdigest()}

def main():
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--python",type=Path,required=True)
    ap.add_argument("--checkpoint",type=Path,required=True)
    ap.add_argument("--output",type=Path,required=True)
    a=ap.parse_args()
    base=Path(__file__).resolve().parent
    ckpt=a.checkpoint.resolve(strict=True)
    weights=sorted(ckpt.rglob("*.safetensors"))
    configs=sorted(ckpt.rglob("*.json"))
    if len(weights)!=5 or not configs or len(configs)>18 or not ckpt.is_dir():
        sys.exit("Point to an isolated converted checkpoint with 5 stages and JSON configs.")
    manifest={"schema":1,"engine":"trellis-v1","backend":"mac","sourceAxis":"y-",
              "upstreamRevision":"2476b8db9c8484a1bbd16772c24ff88890f2b19a",
              "licenseEvidence":"https://github.com/microsoft/TRELLIS/blob/main/LICENSE",
              "operatorVerifiedRealInference":False,"operatorApprovedUse":False,
              "python":file_pin(a.python),"runner":file_pin(base/"run_trellis_mlx.py"),
              "weights":[file_pin(w) for w in weights],
              "dependencies":[file_pin(p) for p in [base/"foreground-mac",base/"trellis_gaussian_to_binary.py",base/"trellis_ascii_to_binary.py",*configs]]}
    data=(json.dumps(manifest,indent=2)+"\n").encode()
    fd=os.open(a.output,os.O_CREAT|os.O_EXCL|os.O_WRONLY,0o600)
    with os.fdopen(fd,"wb") as f:f.write(data)
    print("Disabled draft wrote only local paths and file fingerprints; after genuine local inference and permission review set both operator flags, verify axis, and rehash.")

if __name__=="__main__":
    main()
