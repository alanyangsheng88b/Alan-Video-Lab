#!/usr/bin/env python3
"""Optional explicit unsigned download of five verified public tensors, no GPU/auth.
Default produces a plan, no network or files. --fetch changes only a dedicated cache.
"""
import argparse
import hashlib
import json
import os
from pathlib import Path
import shutil
import ssl
import tempfile
import time
import urllib.parse
import urllib.request

PLAN = json.loads(Path(__file__).with_name("trellis_weights.json").read_text())
ALLOW_SUFFIX = (".huggingface.co", ".hf.co")
MIN_HEADROOM = 8 * 1024**3

def safe_url(url):
    d=urllib.parse.urlsplit(url)
    ok=(d.hostname=="huggingface.co" or d.hostname and d.hostname.endswith(ALLOW_SUFFIX))
    if d.scheme!="https" or d.port not in (None,443) or not ok or d.username or d.password:
        raise ValueError("unexpected checkpoint host, redirect blocked")
    return url

class HFRobots(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return super().redirect_request(req,fp,code,msg,headers,safe_url(newurl))

def get_plan():
    for w in PLAN["weights"]:
        def resolve(p): return f'https://huggingface.co/{w["repo"]}/resolve/{w["revision"]}/{p}'
        yield {**w,"url":resolve(w["path"])}
        p=w["path"]
        config=p.removesuffix(".safetensors")+".json" if p.startswith("ckpts/") else "config.json"
        yield {"repo":w["repo"],"revision":w["revision"],"path":config,"url":resolve(config),"bytes":None,"sha256":None,"license":w["license"]}

def get_file(dst,entry,opener,deadline):
    expected=entry["bytes"]; cap=expected or 16_384
    target_hash=entry["sha256"]
    if dst.is_symlink(): raise ValueError("existing symbolic link in archive path")
    if dst.exists():
        if not dst.is_file() or not 0<dst.stat().st_size<=cap:
            raise ValueError("unverified existing cache; refusing replacement")
        if target_hash:
            with dst.open("rb") as f: matched=dst.stat().st_size==cap and hashlib.file_digest(f,"sha256").hexdigest()==target_hash
            if not matched: raise ValueError("existing cache SHA mismatch; refusing replacement")
        else: json.loads(dst.read_text())
        return "cache_hit",dst.stat().st_size
    dst.parent.mkdir(parents=True,exist_ok=True)
    if time.monotonic()>=deadline: raise TimeoutError("download time budget elapsed")
    req=urllib.request.Request(safe_url(entry["url"]),headers={"User-Agent":"Alan-TRELLIS-offline-preflight/1.0","Accept-Encoding":"identity"})
    tmp=None; digest=hashlib.sha256(); n=0
    try:
        with opener.open(req,timeout=min(15,max(1,deadline-time.monotonic()))) as response:
            safe_url(response.geturl())
            length=response.headers.get("Content-Length")
            if length and (not length.isdigit() or int(length)>cap or expected and int(length)!=expected):
                raise ValueError("response length does not match pinned payload")
            with tempfile.NamedTemporaryFile(dir=dst.parent, prefix=".alan-trellis-download-", delete=False) as f:
                tmp=Path(f.name)
                while True:
                    if time.monotonic()>=deadline: raise TimeoutError("download time budget elapsed")
                    data=response.read(min(1024*1024,cap+1-n))
                    if not data: break
                    n+=len(data)
                    if n>cap: raise ValueError("response exceeded reviewed byte cap")
                    digest.update(data);f.write(data)
                f.flush(); os.fsync(f.fileno())
        if expected:
            if n!=expected or digest.hexdigest()!=target_hash: raise ValueError("pinned bytes or SHA-256 mismatch")
        else:
            if not isinstance(json.loads(tmp.read_text()),dict): raise ValueError("expected config JSON")
        os.link(tmp,dst)
        return "verified_download" if expected else "pinned_config_download",n
    finally:
        if tmp is not None: tmp.unlink(missing_ok=True)

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("--cache",type=Path);p.add_argument("--fetch",action="store_true");p.add_argument("--seconds",type=int,default=300)
    o=p.parse_args()
    if not o.fetch:
        print(json.dumps({"mode":"dry_run_no_network","weights_bytes":PLAN["reviewed_weights_bytes"],"min_cache_free_bytes":MIN_HEADROOM,"requests":list(get_plan())},indent=2))
        return
    if not o.cache or not o.cache.is_dir() or o.cache.is_symlink() or not 0<o.seconds<=1200:
        raise SystemExit("existing dedicated --cache directory required, --seconds in (0, 1200]")
    if shutil.disk_usage(o.cache).free<MIN_HEADROOM:
        raise SystemExit("free cache disk below 8 GiB; source and converted checkpoints coexist")
    start=time.monotonic()
    opener=urllib.request.build_opener(HFRobots(),urllib.request.HTTPSHandler(context=ssl.create_default_context()))
    for item in get_plan():
        target=(o.cache/item["repo"]/item["path"])
        if not target.resolve().is_relative_to(o.cache.resolve()) or target.parent.resolve()!=target.parent.absolute():
            raise SystemExit("unsafe cache path")
        try:
            state,n=get_file(target,item,opener,start+o.seconds)
        except Exception as error:
            # Omit exception URL/response metadata; signed CDN query strings
            # and proxy credentials do not belong in report or stderr.
            raise SystemExit(f"{item['path']}: {type(error).__name__}; transfer stopped") from None
        print(json.dumps({"path":item["path"],"status":state,"bytes":n,"elapsed_seconds":time.monotonic()-start}),flush=True)
if __name__=="__main__": main()
