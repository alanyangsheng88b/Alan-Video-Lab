#!/usr/bin/env python3
"""Protected deployment audit. Read the owner verification credential from hidden stdin."""
import concurrent.futures, hashlib, json, pathlib, re, sys, urllib.error, urllib.request
assert len(sys.argv)==3
origin=sys.argv[1].rstrip('/')
assert re.fullmatch(r'https://[a-z0-9.-]+\.chatgpt\.site',origin)
stage=pathlib.Path(sys.argv[2]).resolve(strict=True)
token=sys.stdin.readline().strip()
assert token
class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self,*args,**kwargs):return None
def get(path,owner=False,extra=None,limit=0):
    assert path.startswith('/') and not path.startswith('//') and '..' not in path
    h=dict(extra or {})
    if owner:h['OAI-Sites-Authorization']='Bearer '+token
    with_or_not=urllib.request.Request(origin+path,headers=h)
    try:
        with urllib.request.build_opener(NoRedirect).open(with_or_not,timeout=70) as r:
            return r.status,r.read(limit+1) if limit else b'',r.headers
    except urllib.error.HTTPError as e:
        try:return e.code,b'',e.headers
        finally:e.close()
def deny(path,h=None):
    status,_,_=get(path,extra=h)
    assert status in (401,403,404,302,303,307,308),(path,status)
def check(pair):
    path,local=pair
    data=local.read_bytes()
    html=local.suffix=='.html'
    deny(path)
    status,body,headers=get(path,True,limit=len(data)+(20000 if html else 0))
    assert status==200,(path,status)
    if html:
        markers=re.findall(rb'<title>[^<]+</title>|(?:src|href)="((?:/assets/|/private/)[^"]+)"',data)
        assert markers and all(m in body for m in markers if m),(path,'missing routing markers')
    else:assert hashlib.sha256(body).digest()==hashlib.sha256(data).digest(),(path,len(data),len(body))
    deny(path,{'Range':'bytes=0-63'})
    deny(path+'?auth-check=guest-after-owner')
    if headers.get('ETag'):deny(path,{'If-None-Match':headers['ETag']})
    print('Verified owner response and denied anonymous direct, range and cache variants:',path,flush=True)
catalog=json.loads((stage/'private/manifest.json').read_text())
files=[('/'+p,stage/p) for p in (
    'build-info.json','private/manifest.json','private/release/Alan-1.2.0.zip','private/release/character.glb','private/release/motion.glb',
    'private/release/release.json','private/acting/new-aa.png','downloads/alan-character-sdk-1.2.0.tgz','private/lod/Alan-mobile-candidate.glb','private/lod/side.png')]
files += [(a,stage/b) for a,b in [('/','index.html'),('/examples/','examples/index.html'),('/lod/','lod/index.html'),('/portable/','portable/index.html'),('/acting/','acting/index.html')]]
files += [(v['url'],stage/v['url'].lstrip('/')) for v in catalog['models'].values()]
errors=[]
with concurrent.futures.ThreadPoolExecutor(max_workers=7) as pool:
    tasks={pool.submit(check,entry):entry[0] for entry in files}
    for task in concurrent.futures.as_completed(tasks):
        try: task.result()
        except Exception as e: errors.append((tasks[task],str(e)))
for v in errors: print('AUDIT ERROR',*v,flush=True)
assert not errors,'Protected deployment audit incomplete'
print('Verified',len(files),'protected entry/artifact paths',flush=True)
