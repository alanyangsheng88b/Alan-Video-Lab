#!/usr/bin/env python3
"""Conservative image-guided refinement of a trusted TripoSR asset.

Scale-space silhouette registration under a fixed frontal camera. A smooth,
bounded XY displacement field applies to all depths identically, hence parted
UV seams cannot open and no artificial front/back corrugation is introduced.
No claims of pose/depth inference. The matched control must be kept.
"""
import argparse
import hashlib
import json
import os
from pathlib import Path
import struct
import time
import numpy as np
from PIL import Image
from scipy import ndimage as ndi
from visible_bake import fit, parse_raw, project, zbuffer
import triposr_cpu as provider


def iou(a,b):
    return float(np.count_nonzero(a&b)/max(1,np.count_nonzero(a|b)))


def displacement(src,dst,sigma):
    """Contour-normal offsets, not a pixel-wise warp or a vertex template."""
    n=src.shape[0]
    edge=src&~ndi.binary_erosion(src)
    def sdf(mask):
        return ndi.distance_transform_edt(~mask)-ndi.distance_transform_edt(mask)
    sd=sdf(src)
    td=sdf(dst)
    dy,dx=np.gradient(ndi.gaussian_filter(sd,1.65))
    ty,tx=np.gradient(ndi.gaussian_filter(td,1.65))
    # Do not pull unrelated silhouette edges towards opposite-facing contours.
    agree=np.clip((dx*tx+dy*ty)*1.5,0.,1.)
    band=edge*agree
    weights=ndi.gaussian_filter(band,sigma)
    offset=np.clip((sd-td)*.74,-.014*n,.014*n)
    out=np.stack([ndi.gaussian_filter(band*offset*axis,sigma)/
                  (weights+.045/sigma) for axis in [dx,dy]])
    # Restrict strain within each update by bounding the Frobenius norm
    # of the Jacobian at every pixel; check actual 3D triangles afterwards.
    jac=np.sqrt(sum(d*d for plane in out for d in np.gradient(plane))).max()
    return out*min(1.,.26/max(float(jac),1e-8))


def triangle_normals(v,faces):
    p=v[faces].astype(np.float64)
    return np.cross(p[:,1]-p[:,0],p[:,2]-p[:,0])


def valid_step(v0,v1,faces):
    if not np.isfinite(v1).all(): return False
    a,b=triangle_normals(v0,faces),triangle_normals(v1,faces)
    area=np.sum(a*a,axis=1)
    if np.any(area==0): return False
    projected=np.sum(a*b,axis=1)/area
    ratio=np.sum(b*b,axis=1)/area
    return bool((projected>.53).all() and (ratio<1.75**2).all())


def fit_shape(v,faces,camera,mask,res=384):
    truth=np.asarray(Image.fromarray(mask).resize((res,res),Image.Resampling.NEAREST))
    current=v.copy()
    seen=np.isfinite(zbuffer(v,faces,camera,res))
    scores=[iou(seen,truth)]
    if scores[0]<.57: raise ValueError("Poor initial silhouette; preserve original")
    h=float(np.ptp(v[:,1]))
    for sigma in [res*.041,res*.029,res*.020,res*.014]:
        velocity=displacement(seen,truth,sigma)
        coords=(project(current,camera)*res-.5).T[::-1]
        d=np.column_stack([ndi.map_coordinates(u,coords,order=1) for u in velocity])
        d/=np.array([camera[0]*res,-camera[1]*res])
        for scale in [1.,.5,.25,.125]:
            nxt=current.copy()
            nxt[:,:2]+=d*scale
            if np.linalg.norm(nxt-v,axis=1).max()>.03*h or not valid_step(v,nxt,faces):
                continue
            candidate=np.isfinite(zbuffer(nxt,faces,camera,res))
            score=iou(candidate,truth)
            if score>scores[-1]+.00005:
                current=nxt
                seen=candidate
                scores.append(score)
                break
    return current,scores


def weld_normals(raw,v,faces):
    # Smooth across UV cuts only. Raw TripoSR is a single smooth-surface primitive.
    _,index=np.unique(raw,axis=0,return_inverse=True)
    normals=np.zeros((index.max()+1,3),np.float64)
    ns=triangle_normals(v,faces)
    for i in range(3): np.add.at(normals,index[faces[:,i]],ns)
    lengths=np.linalg.norm(normals,axis=1)
    if lengths.min()<=1.e-12: raise ValueError("Degenerate vertex normal")
    return (normals/lengths[:,None])[index].astype('<f4')


def serialize(doc,chunk,v,normals):
    b=bytearray(chunk)
    attr=doc['meshes'][0]['primitives'][0]['attributes']
    for key,data in [('POSITION',v),('NORMAL',normals)]:
        a=doc['accessors'][attr[key]]
        view=doc['bufferViews'][a['bufferView']]
        if (a['type']!='VEC3' or a['componentType']!=5126 or view.get('byteStride',12)!=12 or
            a['count']!=len(v) or a.get('byteOffset',0)+data.size*4>view['byteLength']):
            raise ValueError("Unexpected raw attribute layout")
        start=view.get('byteOffset',0)+a.get('byteOffset',0)
        b[start:start+data.size*4]=data.astype('<f4').tobytes()
        if key=='POSITION' or 'min' in a: a['min']=data.min(0).tolist()
        if key=='POSITION' or 'max' in a: a['max']=data.max(0).tolist()
    j=json.dumps(doc,separators=(',',':')).encode()
    j+=b' '*(-len(j)%4)
    return struct.pack('<4sIII4s',b'glTF',2,28+len(j)+len(b),len(j),b'JSON')+j+struct.pack('<I4s',len(b),b'BIN\0')+b


def correct(inp,raw,receipt,output):
    start=time.perf_counter()
    prev=json.loads(receipt.read_bytes())
    if (prev['provider']!='TripoSR-CPU' or prev['glbSha256']!=provider.digest(raw)
        or prev['inputSha256']!=provider.digest(inp) or prev.get("geometryCorrection")):
        raise ValueError("Need matching untouched input and raw receipt")
    _,method,alpha=provider.prepare(inp,with_alpha=True,occupancy=prev.get('foregroundRatio',.85))
    if method!=prev['imageConditioning']: raise ValueError("Different foreground conditioning")
    mask=np.asarray(alpha)>127
    doc,chunk,faces,v,uv,n,tex=parse_raw(raw.read_bytes())
    camera,_,_=fit(v,faces,mask)
    candidate,scores=fit_shape(v,faces,camera,mask)
    if len(scores)<2: raise ValueError("No safe improvement; keep raw")
    normals=weld_normals(v,candidate,faces)
    data=serialize(doc,chunk,candidate,normals)
    _,_,f1,v1,uv1,n1,t1=parse_raw(data)
    if not all(np.array_equal(a,b) for a,b in zip((f1,v1,uv1,n1,t1),(faces,candidate,uv,normals,tex))):
        raise RuntimeError("Unexpected re-import change")
    if not np.array_equal(v1[:,2],v[:,2]): raise RuntimeError("Depth changed")
    meta={'method':'bounded frontal XY silhouette flow; inference depth and UV unchanged',
          'sourceGlbSha256':prev['glbSha256'],'camera':camera.tolist(),
          'silhouetteIoU384':scores,'identityClaim':False,'poseOrDepthRecovered':False,
          'maxDisplacementFractionOfHeight':float(np.linalg.norm(v1-v,axis=1).max()/np.ptp(v[:,1])),
          'seconds':time.perf_counter()-start,'rawBounds':prev['bounds'],'rawArea':prev['area']}
    out={**prev,'geometryCorrection':meta,'glbSha256':hashlib.sha256(data).hexdigest(),
         'bytes':len(data),'bounds':[v1.min(0).tolist(),v1.max(0).tolist()],
         'area':float(np.linalg.norm(triangle_normals(v1,faces),axis=1).sum()*.5)}
    if output.suffix!='.glb' or output.exists() or output.with_suffix('.json').exists():
        raise ValueError("Choose an unused .glb output and JSON receipt")
    with output.open('xb') as f: f.write(data)
    with output.with_suffix('.json').open('x') as f: json.dump(out,f,indent=2)
    return meta


if __name__=='__main__':
    os.umask(0o077)
    parser=argparse.ArgumentParser()
    for name in ['input','raw','receipt','output']: parser.add_argument('--'+name,required=True,type=Path)
    args=parser.parse_args()
    print(json.dumps(correct(args.input,args.raw,args.receipt,args.output)))
