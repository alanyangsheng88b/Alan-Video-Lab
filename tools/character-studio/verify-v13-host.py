#!/usr/bin/env python3
"""Owner-approved staging audit. Supply verification bearer on hidden stdin."""
import concurrent.futures, hashlib, pathlib, re, sys, urllib.error, urllib.request
assert len(sys.argv)==3 and re.fullmatch(r'https://[a-z0-9.-]+\.chatgpt\.site',sys.argv[1])
origin=sys.argv[1]
root=pathlib.Path(sys.argv[2]).resolve(strict=True)
token=sys.stdin.readline().strip()
assert token
class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self,*args,**kwargs):return None
def get(path,owner=False,extra=None,limit=0):
    assert path.startswith('/') and not path.startswith('//') and '..' not in path
    h=dict(extra or {})
    if owner:h['OAI-Sites-Authorization']='Bearer '+token
    q=urllib.request.Request(origin+path,headers=h)
    try:
        with urllib.request.build_opener(NoRedirect).open(q,timeout=55) as r:return r.status,r.read(limit+1) if limit else b'',r.headers
    except urllib.error.HTTPError as e:
        try:return e.code,b'',e.headers
        finally:e.close()
def verify_pair(pair):
    path,local=pair
    b=local.read_bytes()
    html=local.suffix=='.html'
    s,a,h=get(path,True,limit=len(b)+(25000 if html else 0))
    assert s==200,(path,'owner',s)
    if html:
        for m in re.findall(rb'<title>[^<]+</title>|(?:src|href)="((?:/assets/|/private/)[^"]+)"',b):
            assert not m or m in a,(path,'asset missing')
        assert re.search(rb'<title>[^<]+</title>',b).group(0) in a,(path,'title')
    else:assert hashlib.sha256(b).digest()==hashlib.sha256(a).digest(),(path,'content mismatch',len(a),len(b))
    guest_headers={'Range':'bytes=0-63'}
    for variant,headers in [(path,None),(path+'?owner-warm-check=1',guest_headers),(path,{'If-None-Match':h['ETag']} if h.get('ETag') else guest_headers)]:
        denied,_,_=get(variant,False,headers)
        assert denied in (401,403,404,302,303,307,308),(path,'unauthorized',denied)
    print('OK',path,flush=True)
paths=[('/','index.html'),('/capture-qa/','capture-qa/index.html'),('/examples/','examples/index.html'),('/portable/','portable/index.html')]
files=[(url,root/name) for url,name in paths]
files += [('/'+str(f.relative_to(root)),f) for f in [root/'build-info.json',root/'private/manifest.json',*sorted((root/'private').glob('*.glb')), *(root/'vision').glob('*'), *(root/'private'/'capture-evidence').glob('*')] if f.is_file()]
errors=[]
with concurrent.futures.ThreadPoolExecutor(max_workers=7) as pool:
    fs={pool.submit(verify_pair,p):p[0] for p in files}
    for job in concurrent.futures.as_completed(fs):
        try:job.result()
        except Exception as e:errors.append((fs[job],str(e)))
for entry in errors:print('AUDIT ERROR',*entry,flush=True)
assert not errors
print('Verified',len(files),'protected routes and objects',flush=True)
