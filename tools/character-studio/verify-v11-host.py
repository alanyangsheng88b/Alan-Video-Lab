#!/usr/bin/env python3
"""Owner-side, read-only rollout audit against explicitly staged artifacts.
Read the short-lived owner verification credential from hidden stdin, never argv.
"""
import concurrent.futures, hashlib, json, pathlib, re, sys, urllib.error, urllib.request, urllib.parse

assert len(sys.argv) == 3, 'verify-v11-host.py NEW_OWNER_ORIGIN PRIVATE_STAGING_DIRECTORY'
origin = sys.argv[1].rstrip('/')
assert re.fullmatch(r"https://[a-z0-9.-]+\.chatgpt\.site", origin)
stage = pathlib.Path(sys.argv[2]).resolve(strict=True)
token = sys.stdin.readline().strip()
assert token
class StopRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self,*args,**kwargs): return None

def get(path, *, owner=False, extra=None, limit=0):
    u = urllib.parse.urlsplit(path)
    assert not u.netloc and not u.scheme and u.path.startswith("/") and ".." not in u.path
    hdr = dict(extra or {})
    if owner: hdr["OAI-Sites-Authorization"] = "Bearer " + token
    try:
        req = urllib.request.Request(origin+path, headers=hdr)
        with urllib.request.build_opener(StopRedirect).open(req, timeout=70) as response:
            return response.status, (response.read(limit+1) if limit else b""), response.headers
    except urllib.error.HTTPError as e:
        try: return e.code, b"", e.headers
        finally: e.close()

def denied(path, headers=None):
    status, _, _ = get(path, extra=headers)
    assert status in (401,403,404,302,303,307,308), (path,status)

def probe(pair):
    url,local = pair
    expected=local.read_bytes()
    denied(url)
    status,body,headers=get(url,owner=True,limit=len(expected))
    assert status == 200 and len(body)==len(expected) and hashlib.sha256(body).digest()==hashlib.sha256(expected).digest(), (url,status,len(body))
    # Check again after authenticating once, including range and cache variants.
    denied(url,{"Range":"bytes=0-63"})
    denied(url+"?auth-check=guest-after-owner")
    if headers.get("ETag"):
        denied(url,{"If-None-Match":headers["ETag"]})
    print("Verified bytes and signed-out direct/range/cache denial",url,len(body),flush=True)

catalog=json.loads((stage/'private/manifest.json').read_text())
files=[
    ('/',stage/'index.html'),('/examples/',stage/'examples/index.html'),
    ('/portable/',stage/'portable/index.html'),('/lod/',stage/'lod/index.html'),
    ('/build-info.json',stage/'build-info.json'),
    ('/private/manifest.json',stage/'private/manifest.json'),
    ('/private/release/Alan-1.1.0.zip',stage/'private/release/Alan-1.1.0.zip'),
    ('/private/release/release.json',stage/'private/release/release.json'),
    ('/private/release/character.glb',stage/'private/release/character.glb'),
    ('/private/release/motion.glb',stage/'private/release/motion.glb'),
    ('/private/lod/Alan-mobile-candidate.glb',stage/'private/lod/Alan-mobile-candidate.glb'),
    ('/private/lod/candidate.json',stage/'private/lod/candidate.json'),
    ('/private/lod/full.png',stage/'private/lod/full.png'),
    ('/private/lod/side.png',stage/'private/lod/side.png'),
    ('/downloads/alan-character-sdk-1.1.0.tgz',stage/'downloads/alan-character-sdk-1.1.0.tgz')]
files += [(x['url'],stage/x['url'].lstrip('/')) for x in catalog['models'].values()]
with concurrent.futures.ThreadPoolExecutor(max_workers=5) as pool:
    list(pool.map(probe,files))
