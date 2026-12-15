"""Verify owner-only origin and private assets, never emit the token."""
import concurrent.futures
import hashlib
import json
from pathlib import Path
import re
import sys
from urllib import error, request

assert len(sys.argv) == 3 and re.fullmatch(r'https://[a-z0-9.-]+\.chatgpt\.site', sys.argv[1])
base = sys.argv[1]
root = Path(sys.argv[2]).resolve(strict=True)
token = sys.stdin.readline().strip()
assert token

class NoRedirect(request.HTTPRedirectHandler):
    def redirect_request(self,*a,**k):
        return None

def get(path, owner=False, extra=None, limit=0):
    assert path.startswith('/') and not path.startswith('//') and '..' not in path
    headers = dict(extra or {})
    if owner:
        headers['OAI-Sites-Authorization'] = 'Bearer ' + token
    try:
        opener = request.build_opener(NoRedirect)
        with opener.open(request.Request(base + path, headers=headers), timeout=75) as r:
            return r.status, r.read(limit+1) if limit else b'', r.headers
    except error.HTTPError as e:
        try:
            return e.code, b'', e.headers
        finally:
            e.close()

def check(pair):
    path, local = pair
    data = local.read_bytes()
    html = local.suffix == '.html'
    s, body, headers = get(path, True, limit=len(data)+32000 if html else len(data))
    assert s == 200, (path, 'owner', s)
    if html:
        assert re.search(rb'<title>[^<]+</title>',data).group(0) in body, path
    else:
        assert hashlib.sha256(body).digest() == hashlib.sha256(data).digest(), (path,'not identical',len(body),len(data))
    for suffix,h in [('',{}),('?private-cache-check=guest',{'Range':'bytes=0-80'}),
        ('',{'If-None-Match':headers['ETag']} if headers.get('ETag') else {'Range':'bytes=0-80'})]:
        guest,_,_=get(path+suffix,False,h)
        assert guest in (401,403,404,302,303,307,308),(path,'guest',guest)
    print('OK',path,flush=True)

report = json.loads((root/'private/blender-hybrid/asset-manifest.json').read_text())
entries = {'/':'index.html','/blender-evidence/':'blender-evidence/index.html',
    '/build-info.json':'build-info.json','/private/manifest.json':'private/manifest.json',
    '/vision/manifest.json':'vision/manifest.json','/vision/vision-worker.mjs':'vision/vision-worker.mjs',
    '/vision/vision_wasm_module_internal.wasm':'vision/vision_wasm_module_internal.wasm',
    '/private/blender-hybrid/asset-manifest.json':'private/blender-hybrid/asset-manifest.json'}
for e in report['files']:
    entries[e['href']] = e['href'].lstrip('/')
pairs = [(p, root/f) for p,f in entries.items()]
with concurrent.futures.ThreadPoolExecutor(max_workers=10) as pool:
    err=[]
    futures={pool.submit(check,pair):pair[0] for pair in pairs}
    for future in concurrent.futures.as_completed(futures):
        try: future.result()
        except Exception as e: err.append((futures[future],str(e)))
for item in err: print('AUDIT ERROR',*item,flush=True)
assert not err, 'Expected auth/content failed'
print('Verified',len(pairs),'owner-only entry and data paths',flush=True)
