"""Offline serial benchmark. Reuse one CPU model without retaining previous images."""
import argparse
import json
import os
import sys
from pathlib import Path
import time
import traceback
import resource
import triposr_cpu as provider


def main():
    os.umask(0o077)
    p=argparse.ArgumentParser()
    p.add_argument("inputs",nargs="+",type=Path)
    p.add_argument("--out",required=True,type=Path)
    p.add_argument("--quality",choices=provider.QUALITY,default="standard")
    a=p.parse_args()
    a.out.mkdir(parents=True,exist_ok=True)
    if len(set(x.stem for x in a.inputs))!=len(a.inputs):
        p.error("Every test needs a distinct case stem")
    expected="cde7a17d5953a354c864249ca4f93a8f51ce4f738f6145985dbada9137f9024a"
    if provider.digest(Path(provider.__file__))!=expected:
        raise RuntimeError("Frozen provider mismatch")
    start=time.monotonic()
    m=provider.load()
    loaded=time.monotonic()-start
    items=[]
    for inp in a.inputs:
        out=a.out/(inp.stem+".glb")
        if out.exists(): raise FileExistsError(out.name)
        t=time.monotonic()
        try:
            r=provider.run(m,inp,out,a.quality)
            r["seconds"]["sharedStartup"]=loaded
            r["status"]="ok"
        except Exception as error:
            traceback.print_exc()
            r={"status":"failed","reason":type(error).__name__,"inputSha256":provider.digest(inp),
               "seconds":{"sharedStartup":loaded,"imageTotal":time.monotonic()-t},
               "rssPeakKiB":resource.getrusage(resource.RUSAGE_SELF).ru_maxrss}
        r.update(providerSha256=expected,caseId=inp.stem)
        out.with_suffix(".json").write_text(json.dumps(r,indent=2)+"\n")
        items.append(r)
        report={"scope":"CPU process RSS high-water marks; single shared model load; no identity claim",
                "threads":provider.THREADS,"requested":len(a.inputs),"completed":len(items),
                "success":sum(x["status"]=="ok" for x in items),"records":items}
        tmp=a.out/"aggregate.json.tmp"
        tmp.write_text(json.dumps(report,indent=2)+"\n")
        tmp.replace(a.out/"aggregate.json")
        print(json.dumps(r),flush=True)
    return 0 if report["success"]==len(a.inputs) else 1


if __name__=="__main__":
    sys.exit(main())

