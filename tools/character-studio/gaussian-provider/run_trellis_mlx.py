#!/usr/bin/env python3
"""Offline Apple Silicon TRELLIS v1 adapter for the optional same-origin worker."""
from __future__ import annotations
import argparse
import hashlib
import json
import os
import platform
from pathlib import Path
import resource
import subprocess
import sys
import tempfile
import time
from trellis_gaussian_to_binary import save_gaussians

def main() -> int:
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--input",type=Path,required=True)
    parser.add_argument("--output",type=Path,required=True)
    parser.add_argument("--weight",type=Path,action="append",required=True)
    parser.add_argument("--steps",type=int,choices=range(4,26),default=25)
    args=parser.parse_args()
    if platform.system()!="Darwin" or platform.machine()!="arm64":
        sys.exit("TRELLIS MLX worker requires native Apple Silicon.")
    from PIL import Image
    import mlx.core as mx
    from mlx_diffuser import TrellisImageTo3DPipeline
    if not mx.metal.is_available():
        sys.exit("MLX cannot access Metal.")
    source=args.input.resolve(strict=True)
    output=args.output.absolute()
    weights=[p.resolve(strict=True) for p in args.weight]
    if len(weights)!=5 or len(set(weights))!=5 or any(p.suffix!=".safetensors" for p in weights):
        sys.exit("Exactly five locally pinned converted TRELLIS stages are required.")
    checkpoint=Path(os.path.commonpath([w.parent for w in weights]))
    if checkpoint==Path("/"):
        sys.exit("The converted stages need a shared model directory.")
    # The wrapper is a no-download adapter. Operator checks model runtime and pins
    # configs and code in addition to the five weight files; OS egress is separate.
    os.environ["HF_HUB_OFFLINE"]="1"
    os.environ["TRANSFORMERS_OFFLINE"]="1"
    os.environ["HF_HUB_DISABLE_IMPLICIT_TOKEN"]="1"
    segment=Path(__file__).resolve().with_name("foreground-mac")
    if not segment.is_file() or not os.access(segment,os.X_OK):
        sys.exit("Build and pin the companion local Vision foreground executable.")
    start=time.monotonic()
    with tempfile.TemporaryDirectory(prefix=".foreground-",dir=output.parent) as work:
        png=Path(work)/"foreground.png"
        completed=subprocess.run([str(segment),str(source),str(png)],
                                 capture_output=True,timeout=60,check=False)
        if completed.returncode!=0:
            sys.exit(15)
        provenance=json.loads(completed.stdout)
        with Image.open(png) as image:
            if image.format!="PNG" or image.mode!="RGBA" or max(image.size)>1280 or image.getchannel("A").getextrema()==(255,255):
                sys.exit(15)
            pipeline=TrellisImageTo3DPipeline.from_pretrained(checkpoint)
            out=pipeline(image,num_samples=1,seed=42,sparse_structure_steps=args.steps,
                         slat_steps=args.steps,preprocess=True,remove_background=False,low_memory=True)
            meta=save_gaussians(out.gaussians[0], output,max_output_bytes=64*1024**2, transform=True)
    with source.open("rb") as f:
        input_sha=hashlib.file_digest(f,"sha256").hexdigest()
    print(json.dumps({"engine":"trellis-v1","inputSHA256":input_sha,
                      "coordinateAxisInferred":"y-","mask":provenance.get("mask"),
                      "actualWallSeconds":time.monotonic()-start,
                      "stepsPerStage":args.steps,"metalPeakBytes":mx.get_peak_memory(),
                      "processPeakRSSBytes":resource.getrusage(resource.RUSAGE_SELF).ru_maxrss,
                      "asset":meta},ensure_ascii=False),flush=True)
    return 0

if __name__=="__main__":
    raise SystemExit(main())
