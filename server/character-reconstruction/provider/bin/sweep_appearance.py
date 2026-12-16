#!/usr/bin/env python3
"""Offline paired CPU controls, one encoded photograph for all extractions.
No API input is accepted here; output can contain a private likeness.
"""
import argparse
from pathlib import Path
import time
import resource
import json
import os
import triposr_cpu as t


def main():
    os.umask(0o077)
    parser=argparse.ArgumentParser()
    parser.add_argument("input",type=Path)
    parser.add_argument("--out",type=Path,required=True)
    parser.add_argument("--label",default="case")
    parser.add_argument("--grids",type=int,nargs="+",default=[96,144,192,256],choices=t.GRIDS)
    parser.add_argument("--textures",type=int,nargs="*",default=[],choices=t.TEXTURES)
    parser.add_argument("--thresholds",type=float,nargs="*",default=[])
    parser.add_argument("--base",type=int,choices=t.GRIDS,default=144)
    parser.add_argument("--fixed-texture",type=int,choices=t.TEXTURES,default=1024)
    parser.add_argument("--occupancy",type=float,default=.85)
    args=parser.parse_args()
    if not args.label.isalnum() or not .65<=args.occupancy<=.95:
        parser.error("Expected alphanumeric label, occupancy between .65 and .95")
    if not all(10<=x<=60 for x in args.thresholds):
        parser.error("Thresholds must be between 10 and 60")
    args.out.mkdir(mode=0o700,exist_ok=True,parents=True)
    variants=[(str(g),g,args.fixed_texture,25.) for g in args.grids]
    variants.extend((f"t{size}",args.base,size,25.) for size in args.textures)
    variants.extend((f"d{v:g}",args.base,args.fixed_texture,v) for v in args.thresholds)
    if len(set(x[0] for x in variants))!=len(variants):
        parser.error("Duplicate variants")
    artifacts=[args.out/f"{args.label}-{name}" for name,*_ in variants]
    if any(Path(str(a)+ext).exists() for a in artifacts for ext in (".json",".glb")):
        parser.error("Won't overwrite previous evidence")
    start=time.perf_counter()
    model=t.load()
    loaded=time.perf_counter()
    image,method=t.prepare(args.input,occupancy=args.occupancy)
    prepared=time.perf_counter()
    with t.torch.inference_mode():
        code=model([image],device="cpu")[0]
    elapsed=time.perf_counter()
    key=t.digest(args.input)
    latent=dict(code=code,method=method,sha256=key,occupancy=args.occupancy)
    times=dict(startup=loaded-start,preprocess=prepared-loaded,forward=elapsed-prepared)
    t.emit("shared_encode",**times)
    for artifact,(_,grid,size,threshold) in zip(artifacts,variants):
        path=Path(str(artifact)+".glb")
        r=t.run(model,args.input,path,"offline-control",grid=grid,texture_size=size,
                threshold=threshold,prepared=latent,occupancy=args.occupancy)
        r["providerSha256"]=t.digest(Path(t.__file__))
        r["sharedEncodeSeconds"]=times
        r["seconds"]["imageTotalWithSharedEncode"]=r["seconds"]["imageTotal"]+times["preprocess"]+times["forward"]
        r["rssPeakKiB"]=resource.getrusage(resource.RUSAGE_SELF).ru_maxrss
        r["scope"]="serial variants, process high-water, one shared forward, no identity or animation claim"
        Path(str(artifact)+".json").write_text(json.dumps(r,indent=2)+"\n")
        t.emit("evidence",path=path.name,**r)

if __name__=="__main__":
    main()
