"""Run inside Blender using -- script.glb case-list.json (local files only)."""
from mathutils.bvhtree import BVHTree
import sys, json
from pathlib import Path
from itertools import combinations
import numpy as np
from collections import defaultdict

sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'alan-v9'))
from sculpt_contours import Binary, classify, crosses

def run(source,cases):
    m=Binary(Path(source).read_bytes())
    body=m.g['meshes'][0]
    def geometry(mesh,i=0):
        p=mesh['primitives'][i]
        F=m.get(p['indices']).reshape(-1,3).astype(int)
        V=m.get(p['attributes']['POSITION']).astype(float)
        D={name:m.get(t['POSITION']).astype(float) for name,t in zip(mesh.get('extras',{}).get('targetNames',[]),p.get('targets',[]))}
        return V,F,D
    face,triangles,morphs=geometry(body)
    head,nose=classify(face,triangles,morphs)
    x,y,z=face.T
    sel=head&(abs(x)<.085)&(y>.625)&(y<.731)&(z>.040)
    index=triangles[sel[triangles].all(1)]
    uniques,ids=np.unique(index,return_inverse=True)
    ids=ids.reshape(-1,3)
    parts={'skin':(face[uniques],ids,{k:v[uniques] for k,v in morphs.items()}),'lining':geometry(body,1)}
    for k in ('UpperTeeth','LowerTeeth','Tongue'):
        parts[k]=geometry(next(mesh for mesh in m.g['meshes'] if mesh['name']=='Alan_'+k))
    # Keep contacts at rest-coincident vertices (the two authored banks).
    joined=np.unique(np.concatenate([parts['skin'][0],parts['lining'][0]]).round(7),axis=0,return_inverse=True)[1].reshape(-1)
    exterior=joined[ids]
    interior=joined[len(uniques):][parts['lining'][1]]
    base=crosses(face,index)
    bad=defaultdict(list);minima={'xy':1.,'projected':1.}
    for case in cases:
        w=case['weights']
        trees={}
        for name,(P,F,fields) in parts.items():
            v=P+sum(fields[k]*s for k,s in w.items() if k in fields)
            if name=='skin':
                normal=crosses(v,F)
                for key,score in [('projected',(base*normal).sum(1)/(base*base).sum(1)),('xy',normal[:,2]/base[:,2])]:
                    val=float(score.min())
                    minima[key]=min(minima[key],val)
                    if val<=0:
                        bad[key].append((case['name'],round(val,5),index[score.argmin()].tolist()))
            trees[name]=BVHTree.FromPolygons(v.tolist(),F.tolist(),all_triangles=True,epsilon=0.)
        for a,b in combinations(trees,2):
            hits=trees[a].overlap(trees[b])
            if hits and (a,b)==('skin','lining'):
                pair=np.asarray(hits)
                shared=(exterior[pair[:,0],:,None]==interior[pair[:,1],None,:]).any(axis=(1,2))
                hits=[hits[i] for i in np.flatnonzero(~shared)]
            if hits:
                bad[a+'-'+b].append((case['name'],len(hits),hits[0]))
    print(json.dumps({'samples':len(cases),'minimum':minima,'failures':{k:len(v) for k,v in bad.items()},'first':{k:v[:8] for k,v in bad.items()}}))
    if bad:
        raise ValueError("Oral test failed")
if __name__=='__main__':
    file,sequence=sys.argv[sys.argv.index('--')+1:]
    run(file,json.loads(Path(sequence).read_text()))
