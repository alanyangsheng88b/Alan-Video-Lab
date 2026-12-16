"""Offline hypothesis ONLY: an operator supplies the prior that the arm points forward.

Never infer depth from a monocular silhouette alone. Reject unsupported silhouettes.
Recover a centreline from intrinsic distances, then re-embed cross sections using
parallel transported frames; keep the original mesh and texture as a control.
"""
import json
import argparse
import os
from pathlib import Path

import numpy as np
from scipy.sparse import csr_matrix
from scipy.sparse.csgraph import dijkstra
from scipy.spatial import cKDTree
from scipy import ndimage as ndi
from scipy.spatial.transform import Rotation
from skimage.morphology import skeletonize

import fit_visible_geometry as g


def unit(v):
    return v/np.maximum(np.linalg.norm(v,axis=-1,keepdims=True),1.e-9)


def centerline(v,f,cam,mask,side):
    n=mask.shape[0]
    xy=g.project(v,cam)*n-.5
    mid=cam[2]*n
    sk=np.column_stack(np.nonzero(skeletonize(mask))).astype(float)
    if side not in (-1,1) or len(sk)<12:
        raise ValueError('No isolated arm skeleton')
    tree=cKDTree(sk)
    a,b=tree.query_pairs(np.sqrt(2),output_type='ndarray').T
    graph=csr_matrix((np.linalg.norm(sk[a]-sk[b],axis=1),(a,b)),(len(sk),len(sk)))
    dist,prev=dijkstra(graph,directed=False,indices=tree.query((n*.49,mid))[1],return_predecessors=True)
    deg=(graph.sign()+graph.T.sign()).sum(1).A1
    top,bottom=np.where(mask)[0][[0,-1]]
    span=bottom-top
    candidates=np.where((deg==1)&np.isfinite(dist)&(sk[:,0]-top>.33*span)&
                        (sk[:,0]-top<.62*span)&(side*(sk[:,1]-mid)>.07*span))[0]
    if len(candidates)!=1:
        raise ValueError('Need one unoccluded isolated wrist on selected side')
    i=candidates[0]
    path=[]
    while i>=0:
        path.append(i)
        i=prev[i]
    path=sk[path]
    elbow=np.argmax(side*path[:,1])
    if (side*(path[elbow,1]-path[0,1])<.035*span or
        not .03*span<path[0,0]-path[elbow,0]<.18*span):
        raise ValueError('No supported inward bend')
    y,x=path[0].astype(int)
    radius=ndi.distance_transform_edt(mask)[y,x]
    hand=np.linalg.norm(xy-[x,y],axis=1)<radius*.98
    if hand.sum()<5:
        raise ValueError('Insufficient hand geometry')
    edges=np.stack((f.flatten(),np.roll(f,-1,axis=1).flatten()),axis=1)
    edges=np.unique(np.sort(edges,axis=1),axis=0)
    graph=csr_matrix((np.linalg.norm(v[edges[:,0]]-v[edges[:,1]],axis=1),tuple(edges.T)),(len(v),len(v)))
    d=dijkstra(graph,directed=False,indices=np.flatnonzero(hand),min_only=True)
    h=np.ptp(v[:,1])
    ds=np.arange(0,.34,.004)*h
    weights=np.exp(-.5*((ds[:,None]-d[None,:])/(.012*h))**2)
    if weights.sum(1).min()<4:
        raise ValueError('Insufficient connected surface')
    guide=(weights@v)/weights.sum(1)[:,None]
    guide=ndi.gaussian_filter1d(guide,4,axis=0)
    proj=g.project(guide,cam)*n-.5
    distances=np.linalg.norm(proj-path[elbow,::-1],axis=1)
    peak=np.argmax(side*(proj[:,0]-mid))
    k=int(peak)
    if distances[k]>.055*span:
        raise ValueError('Inconsistent 2D/3D bend')
    if (k<15 or k>len(ds)-16 or
        guide[k,2]-guide[0,2]<.06*h or guide[k,2]>np.median(v[:,2])+.05*h):
        raise ValueError('Not a strong backward forearm candidate')
    return guide,k,d,ds,hand


def reembed(v,guide,k,d,ds,width):
    h=np.ptp(v[:,1])
    t=np.diff(guide,axis=0)
    lengths=np.linalg.norm(t,axis=1)
    src=unit(t)
    dst=src.copy()
    gate=np.clip((ds[1:]-ds[k])/h/width,-1.,1.)
    dst[:,2]*=np.sin(gate*np.pi/2)
    dst=unit(dst)
    target=guide.copy()
    target[:-1]=guide[-1]-np.cumsum((dst*lengths[:,None])[::-1],axis=0)[::-1]
    def transport(t0,t1):
        w=np.cross(t0,t1)
        return Rotation.from_quat(np.hstack([w,1.+np.dot(t0,t1)])).as_matrix()
    # Distribute residual wrist projection error over arc length. Smoothstep
    # keeps wrist/shoulder tangents unchanged; do not flatten measured depth.
    weight=np.clip((ds[-1]-ds)/ds[-1],0,1)
    weight=weight*weight*(3-2*weight)
    target[:,:2]+=weight[:,None]*(guide[0,:2]-target[0,:2])
    dst=unit(np.diff(target,axis=0))
    frames=np.zeros((len(ds),3,3))
    frames[-1]=np.eye(3)
    for i in range(len(ds)-2,-1,-1):
        j=min(i+1,len(src)-1)
        frames[i]=transport(dst[j],dst[i])@frames[i+1]@transport(src[i],src[j])
    # Extend distal frame to avoid twisting the hand cap.
    sel=np.where(d<ds[-1])[0]
    dif=v[sel,None]-guide
    dist=(dif*dif).sum(-1)
    weights=np.exp(-.5*(dist-dist.min(1)[:,None])/(.015*h)**2)
    weights/=weights.sum(1)[:,None]
    around=np.einsum("nij,mnj->mni",frames,dif)+target
    result=v.copy()
    result[sel]=np.einsum('mn,mni->mi',weights,around)
    return result


def apply(raw,output,side,width=.096):
    if side not in (-1,1) or not .065<=width<=.135:
        raise ValueError('Require one explicit direction and conservative bend width')
    if output.suffix!='.glb' or any(p.exists() or p.is_symlink() for p in (output,output.with_suffix('.json'))):
        raise FileExistsError('Choose an unused .glb and .json')
    prev=json.loads(raw.with_suffix('.json').read_text())
    if (prev['provider']!='TripoSR-CPU' or prev['glbSha256']!=g.provider.digest(raw)
            or prev.get('checkpoint')!=g.provider.WEIGHT_SHA or prev.get('sourceCommit')!=g.provider.SOURCE
            or not prev.get('geometryCorrection') or 'poseHypothesis' in prev):
        raise ValueError('Expected an unposed, fitted, matching source')
    camera=np.array(prev['geometryCorrection']['camera'])
    doc,chunk,faces,v,uv,normals,tex=g.parse_raw(raw.read_bytes())
    verts,idx=np.unique(v.astype(np.float64),axis=0,return_inverse=True)
    if len(verts)>100000:
        raise ValueError('Mesh too large for this offline tool')
    f=idx[faces]
    shape=np.isfinite(g.zbuffer(verts,f,camera,384))
    guide,k,d,ds,hand=centerline(verts,f,camera,shape,side)
    w=reembed(verts,guide,k,d,ds,width)
    candidate=w[idx].astype('f4')
    a=np.linalg.norm(g.triangle_normals(v,faces),axis=1)
    b=np.linalg.norm(g.triangle_normals(candidate,faces),axis=1)
    ratio=b/a
    posed=np.isfinite(g.zbuffer(w,f,camera,384))
    stats={'type':'forward-bent-arm hypothesis, not a measured pose','sideInImage':int(side),
           'sourceGlbSha256':prev['glbSha256'],'elbowIndex':int(k),
           'handBefore':verts[hand].mean(0).tolist(),'handAfter':w[hand].mean(0).tolist(),
           'areaLimits':[float(ratio.min()),float(ratio.max())],'maskIoUToFitted':g.iou(shape,posed)}
    delta=w[hand].mean(0)-verts[hand].mean(0)
    h=np.ptp(verts[:,1])
    if (not np.isfinite(ratio).all() or ratio.min()<.3 or ratio.max()>2 or
            stats['maskIoUToFitted']<.95 or np.linalg.norm(delta[:2])>.02*h
            or not .05*h<delta[2]<.45*h):
        raise ValueError('Excess strain or loss of silhouette; keep original')
    stats['limits']='Not a collision or anatomy certification. Hidden forearm texture is inferred.'
    print(stats,flush=True)
    norm=g.weld_normals(v,candidate,faces)
    data=g.serialize(doc,chunk,candidate,norm)
    _,_,f1,v1,uv1,n1,tex1=g.parse_raw(data)
    if not all(np.array_equal(a,b) for a,b in zip((f1,v1,uv1,n1,tex1),(faces,candidate,uv,norm,tex))):
        raise RuntimeError('Unexpected re-import change')
    with output.open('xb') as file:
        file.write(data)
    rec={**prev,'poseHypothesis':stats,'glbSha256':g.provider.digest(output),'bytes':len(data),
         'bounds':[w.min(0).tolist(),w.max(0).tolist()],'area':float(b.sum()*.5)}
    with output.with_suffix('.json').open('x') as receipt:
        json.dump(rec,receipt,indent=2)


if __name__=='__main__':
    os.umask(0o077)
    parser=argparse.ArgumentParser()
    parser.add_argument('--forward-bend-in-image',required=True,choices=['left','right'])
    parser.add_argument('--raw',type=Path,required=True)
    parser.add_argument('--output',type=Path,required=True)
    parser.add_argument('--width',type=float,default=.096)
    args=parser.parse_args()
    apply(args.raw,args.output,1 if args.forward_bend_in_image=='right' else -1,args.width)
