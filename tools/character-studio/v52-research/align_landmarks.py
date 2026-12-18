"""Offline similarity alignment for *confirmed* corresponding mesh/splat landmarks.
Does not auto-match identities or claim a usable skinning/binding solution.
"""
import argparse, json
from pathlib import Path
import numpy as np

def align(source,target,max_error,allow_three=False):
    p,q=np.array(source,dtype=np.float64),np.array(target,dtype=np.float64)
    need=3 if allow_three else 4
    if p.ndim!=2 or p.shape!=q.shape or p.shape[1:]!=(3,) or not need<=len(p)<=256 or not np.isfinite(np.stack((p,q))).all():
        raise ValueError('paired finite 3D points, preferably four non-coplanar, required')
    if not np.isfinite(max_error) or not 0<max_error<=100:
        raise ValueError('specify a positive maximum point error in target units')
    if max(np.abs(p).max(),np.abs(q).max())>1e6: raise ValueError('units out of range')
    pc,qc=p.mean(0),q.mean(0)
    x,y=p-pc,q-qc
    def sufficient(a):
        d=np.linalg.svd(a,compute_uv=False)
        return d[0]>1e-8 and d[1 if allow_three else 2]>d[0]*1e-4
    if not sufficient(x) or not sufficient(y):
        raise ValueError('landmarks are geometrically ambiguous or coplanar')
    H=y.T@x/len(x)
    u,s,vh=np.linalg.svd(H)
    mirror=np.linalg.det(u@vh)<0
    if mirror and not allow_three:raise ValueError('reflection detected; check handedness and point pairing')
    D=np.array([1.,1.,-1. if mirror else 1.])
    R=(u*D)@vh
    scale=float(np.sum(s*D)/(np.sum(x*x)/len(x)))
    if not 1e-4<=scale<=1e4: raise ValueError('scale out of range')
    T=qc-scale*(R@pc)
    errors=np.linalg.norm((p@R.T)*scale+T-q,axis=1)
    if errors.max()>max_error:raise ValueError('landmark residual exceeds requested tolerance; do not bind')
    mat=np.eye(4);mat[:3,:3]=scale*R;mat[:3,3]=T
    return {'sourceToTargetColumnMatrix':mat.tolist(),'scale':scale,
            'rotationDeterminant':float(np.linalg.det(R)),
            'pointErrors':errors.tolist(),'maxError':float(errors.max()),
            'rms':float(np.sqrt(np.mean(errors**2))),'planarAllowed':allow_three,
            'scope':'landmark alignment only; not automatically tracked, skinned or visual-identity verified'}

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('correspondences',type=Path)
    p.add_argument('--max-error',type=float,required=True)
    p.add_argument('--allow-three',action='store_true',help='allow ambiguous coplanar case explicitly')
    a=p.parse_args()
    if a.correspondences.stat().st_size>100_000:raise ValueError('correspondence file is too large')
    d=json.loads(a.correspondences.read_bytes())
    print(json.dumps(align(d['splat'],d['mesh'],a.max_error,a.allow_three),indent=2))
if __name__=='__main__':main()
