"""Private, opt-in correction to the V11.3 silent-laugh lower corner."""
import hashlib,json,os,subprocess,sys
from pathlib import Path
import numpy as np
from author_face import ROOT,Model,G,classify,normals,require,rim_indices,smooth,surface_chart,unit

os.umask(0o077)
src=Path(sys.argv[1]).resolve(strict=True); sha=sys.argv[2]
dst=Path(sys.argv[3]) if len(sys.argv)==4 else None
require(not src.is_relative_to(ROOT) and src.stat().st_size<=20<<20 and hashlib.sha256(src.read_bytes()).hexdigest()==sha,'Expected SHA-pinned owner asset')
if dst is not None: require(not dst.resolve().is_relative_to(ROOT) and not dst.exists() and not dst.is_symlink() and dst.parent.is_dir(),'New isolated output required')
m=Model(src); tag=m.g['asset']['extras']; mesh=m.g['meshes'][0]
require(tag['alanCharacterRevision']==11 and tag['alanSculptRevision']==113 and len(m.g['skins'][0]['joints'])==65,'Expected original V11.3')
skin,lining=mesh['primitives']; P,C=[m.array(a['attributes']['POSITION']) for a in (skin,lining)]
F,W=[m.array(a['indices']).reshape(-1,3) for a in (skin,lining)]; S,Q=m.fields(mesh),m.fields(mesh,1)
grid,top,lo=rim_indices(P,C,S['viseme_aa'],Q['viseme_aa']); head,_=classify(P,F,S)
_,_,construct=surface_chart(P,F,head,S['viseme_aa'],top,lo)
cases={x['name']:x['weights'] for x in json.loads(subprocess.check_output(['node',str(ROOT/'tools/alan-v11/sample_oral.mjs'),str(src)],cwd=ROOT,timeout=40))}
require(len(cases)==670 and cases['laugh'].get(G)==1,'Expected 670 native cases and full corrective')
def pose(base, fields, weights):
 return base+sum((fields[k]*w for k,w in weights.items() if k in fields), start=np.zeros_like(base))
p=pose(P,S,cases['laugh']); rim=p[lo,2]; a=np.zeros_like(P); stations=np.array([len(lo)-3,len(lo)-2])
a[lo[stations],2]=np.clip(.25*(rim[stations-1]-2*rim[stations]+rim[stations+1]),-.00035,.00035)
offset=construct(1.45)(a)
distance=np.linalg.norm(P[:,None,:]-P[lo[stations]][None,:,:],axis=2).min(1)
offset*=(1-smooth(.004,.012,distance))[:,None]
wall=np.zeros_like(C); t=np.linspace(0.,1.,15)[None,:,None]
wall[grid[1:-1]]=smooth(.55,1.,t)*offset[lo[1:-1],None]; wall[grid[:,0]]=offset[top]; wall[grid[:,-1]]=offset[lo]
for bank,edge in ((top,0),(lo,-1)):
 require(np.allclose((S[G]+offset)[bank],(Q[G]+wall)[grid[:,edge]],atol=1e-7,rtol=0),'Oral margin correspondence')
def metric(p):
 return float(np.abs(np.diff(p[lo[-5:],2],n=2)).max()*1000)
before,after=metric(p),metric(p+offset)
require(before>.65 and after<.66*before,'Expected measurable corner relief')
require(np.count_nonzero(offset[:,:2])==0,'Only relief depth may move')
ratio=1.;case_count=0
for name,weights in cases.items():
 w=weights.get(G,0.)
 if not w: continue
 case_count+=1
 for base,faces,fields,delta in [(P,F,S,offset),(C,W,Q,wall)]:
  tris=faces[np.any(np.any(delta!=0,axis=1)[faces],axis=1)]
  old=pose(base,fields,weights); new=old+w*delta
  a,b,c=old[tris].transpose(1,0,2); x,y,z=new[tris].transpose(1,0,2)
  n0,n1=np.cross(b-a,c-a),np.cross(y-x,z-x)
  require(np.all((n0*n1).sum(1)>0),'New triangle reversal: '+name)
  ratio=min(ratio,float((np.linalg.norm(n1,axis=1)/np.maximum(1e-16,np.linalg.norm(n0,axis=1))).min()))
require(ratio>.68,'Poor posed area ratio')
j=mesh['extras']['targetNames'].index(G)
for prim,base,faces,fields,delta in [(skin,P,F,S,offset),(lining,C,W,Q,wall)]:
 target=prim['targets'][j]; m.write(target['POSITION'],fields[G]+delta,True)
 if 'NORMAL' in target:
  ref=m.array(prim['attributes']['NORMAL']); out=m.array(target['NORMAL']); old=base+fields[G]
  d=normals(old+delta,faces)-normals(old,faces); mask=np.any(d!=0,axis=1)
  out[mask]=unit(ref[mask]+out[mask]+d[mask])-ref[mask]; m.write(target['NORMAL'],out)
result=dict(sourceSha256=sha,silentLaughTailBeforeMm=before,silentLaughTailAfterMm=after,largestDepthDeltaMm=float(np.abs(offset).max()*1000),changedOuterVertices=int(np.any(offset!=0,axis=1).sum()),changedLiningVertices=int(np.any(wall!=0,axis=1).sum()),testedNativeCases=len(cases),nonzeroCorrectiveCases=case_count,oldNewMinTriangleAreaRatio=ratio)
if dst is not None:
 with dst.open('xb'): pass
 try: result['candidateSha256']=m.dump(dst)
 except:
  dst.unlink(missing_ok=True);raise
print(json.dumps(result))
