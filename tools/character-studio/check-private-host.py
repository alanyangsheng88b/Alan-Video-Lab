#!/usr/bin/env python3
"""Check the private Site and every published binary with exact-hash GET;
an existing owner verification grant goes on hidden stdin only."""
import argparse
import hashlib
import json
import re
import sys
import urllib.error
import urllib.parse
import urllib.request

p = argparse.ArgumentParser(description=__doc__)
p.add_argument("origin")
args = p.parse_args()
origin = urllib.parse.urlsplit(args.origin)
if (origin.scheme != "https" or origin.username or origin.port or origin.path
    or origin.query or origin.fragment or not origin.hostname.endswith(".chatgpt.site")):
    raise ValueError("Expected the exact HTTPS Sites origin")
token = sys.stdin.readline().strip()

class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs): return None

opener = urllib.request.build_opener(NoRedirect)

def read(path, owner=False, cap=256000, ranged=False):
    if not re.fullmatch(r"/[\w./-]*", path) or path.startswith("//") or ".." in path:
        raise ValueError("Invalid same-origin resource")
    hdr = {}
    if owner: hdr["OAI-Sites-Authorization"] = "Bearer " + token
    if ranged: hdr["Range"] = "bytes=0-63"
    try:
        with opener.open(urllib.request.Request(args.origin + path, headers=hdr), timeout=60) as res:
            body = res.read(cap+1)
            if len(body)>cap: raise ValueError("Resource exceeded declared bound")
            return res.status, body, dict(res.headers.items())
    except urllib.error.HTTPError as e:
        code = e.code
        e.close()
        return code, b"", {}

def blocked(path, allow_redirect=False, ranged=False):
    code, body, _ = read(path, cap=2000000, ranged=ranged)
    if code in (401,403,404) or (allow_redirect and code in (302,303,307,308)):
        print("signed-out",code,path,flush=True)
        return
    raise ValueError(f"Signed-out path {path}: expected login redirect or explicit denial, got {code}")

for path in ("/", "/examples/"):
    blocked(path, True)
    code, content, _ = read(path, owner=True)
    if code != 200 or b"<canvas" not in content or b"/assets/" not in content:
        raise ValueError(f"Owner received invalid page {path}: {code}")
    print("owner",code,path,flush=True)
path = "/private/manifest.json"
blocked(path, True)
code, content, _ = read(path, owner=True, cap=2000000)
if code != 200:
    raise ValueError(f"Owner manifest HTTP {code}")
manifest_sha = '6b691b3257746dc820f765323ed532e7f65ea81994116eba0b545ebbe6fb3c4e'
if hashlib.sha256(content).hexdigest() != manifest_sha: raise ValueError('Wrong published manifest bytes')
manifest = json.loads(content)
models = manifest["models"]
if set(models) != {"low","medium","closeup","v112"}: raise ValueError("Unexpected model catalog")
for key, model in models.items():
    path = model["url"]
    blocked(path, True)
    blocked(path, True, ranged=True)
    size = model["bytes"]
    if not isinstance(size,int) or not (0 < size <= 25000000): raise ValueError("Suspicious asset length")
    code, data, headers = read(path, owner=True, cap=size)
    if code != 200 or len(data)!=size or data[:4]!=b"glTF" or hashlib.sha256(data).hexdigest()!=model["sha256"]:
        raise ValueError(f"Invalid owner asset: {key} HTTP {code}")
    print("owner",key,code,len(data),"bytes SHA-256 verified",flush=True)

example_index = "/private/examples/examples.json"
blocked(example_index, True)
code, body, _ = read(example_index, owner=True)
if code != 200:
    raise ValueError("Protected export example index missing")
examples = {f["name"]: f for f in json.loads(body)["files"]}
for name in ("Alan-greet.glb", "Alan-greet-motion.glb"):
    expected = examples[name]
    path = "/private/examples/" + name
    blocked(path, True)
    blocked(path, True, ranged=True)
    size = expected["bytes"]
    if not isinstance(size,int) or not (0 < size <= 25000000): raise ValueError("Suspicious example length")
    code, body, _ = read(path, owner=True, cap=size)
    if code != 200 or len(body)!=size or body[:4] != b"glTF" or hashlib.sha256(body).hexdigest()!=expected["sha256"]:
        raise ValueError("Protected exported example missing")
    print("owner",code,path,len(body),hashlib.sha256(body).hexdigest(),flush=True)
