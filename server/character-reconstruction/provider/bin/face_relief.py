#!/usr/bin/env python3
"""Opt-in static regional facial relief for trusted V3.1 fidelity_bake receipts.

Only frontal illustrated faces with a supported eye pair and mouth line are
automatic. Depth is an explicit prior, not measured anatomy, a neural face fit,
an ARKit rig or a quality score. Never replaces the source asset.
"""
import argparse
import json
import os
from pathlib import Path
import resource
import struct
import time

import numpy as np
from scipy import ndimage as ndi
from scipy.spatial import cKDTree

import visible_bake as vb
import fit_visible_geometry as geom
import eyewear_candidate as rims


def ease(x, a, b):
    t = np.clip((x-a)/(b-a), 0, 1)
    return t*t*(3-2*t)


def pair(source, matte):
    """Two dark iris hypotheses bracketed by bright sclera; reject weak evidence."""
    # For glasses the enclosed region is better evidence than a dark frame edge.
    boxes = rims.detect(source, matte)
    if boxes is not None:
        a, b, c, d, t, bot, _ = boxes
        return np.array([[(a+b)/2, (t+bot)/2], [(c+d)/2, (t+bot)/2]]), 'paired spectacle interiors'
    size = min(720, source.width)
    im = np.asarray(source.convert('L').resize((size, size)), dtype=float)
    fg = np.asarray(matte.resize((size, size))) > 160
    yy = np.nonzero(fg)[0]
    if len(yy) < 256:
        raise ValueError('No foreground for locating eyes')
    h = int(np.ptp(yy))
    y0, y1 = round(yy.min()+h*.045), round(yy.min()+h*.38)
    dark = (im < 110) & fg
    dark[:y0], dark[y1:] = False, False
    candidates = []
    for sy, sx in ndi.find_objects(ndi.label(dark)[0]):
        w, ht = sx.stop-sx.start, sy.stop-sy.start
        if not (.006*h <= w <= .095*h and .41*w < ht < 2.1*w):
            continue
        x, y = (sx.start+sx.stop)/2, (sy.start+sy.stop)/2
        if len(candidates) >= 160:
            raise ValueError('Too many possible eye centres; provide landmarks')
        candidates.append((x, y, w, ht))
    hits = []
    for x, y, w, hh in candidates:
        for r, s, b, bh in candidates:
            d = r-x
            if not (.032*h < d < .24*h and abs(s-y)<.15*d and
                    .08*d < w < .54*d and .63 < w/b < 1.59 and .58 < hh/bh < 1.72):
                continue
            span = np.flatnonzero(fg[int((s+y)/2)])
            if not len(span) or not .20 < d/max(1., np.ptp(span)) < .57:
                continue
            if abs((r+x)-(span.min()+span.max()+1)) > .72*d:
                continue
            # Using relative coordinates makes the iris and glint test scale-independent.
            gy, gx = np.mgrid[-.09:.091:.03, -.27:.271:.03]
            samples = []
            for u, v in [(x, y), (r, s)]:
                zone = ndi.map_coordinates(im, [v-.5+d*gy, u-.5+d*gx], order=1)
                if max(zone.mean(), zone.max()) < 168:
                    break
                inner = np.median(zone[:, 8:11])
                outer = min(np.percentile(zone[:, :7], 84), np.percentile(zone[:, 12:], 84))
                if inner > 128 or outer-inner < 52:
                    break
                samples.append(outer-inner)
            if len(samples)==2:
                hits.append((min(samples), np.array([[x, y], [r, s]])/size))
    hits.sort(key=lambda entry: -entry[0])
    if not hits or len(hits)>1 and hits[1][0]>.82*hits[0][0]:
        raise ValueError('Unresolved eye pair; provide landmarks or keep reference')
    return hits[0][1], 'paired iris contrast'


def frame(eyes):
    delta = eyes[1]-eyes[0]
    d = np.linalg.norm(delta)
    if not np.isfinite(eyes).all() or not .022<d<.36 or delta[0]<.96*d:
        raise ValueError('Need two near-level, screen-ordered eyes')
    return np.array([delta, [-delta[1],delta[0]]])/d, d


def anchors(source, matte, manual=None):
    """All coordinates refer to the provider's normalized, cropped image, not EXIF pixels."""
    if manual is not None:
        a = np.asarray(manual, dtype=float)
        if a.shape != (4,2) or not np.isfinite(a).all() or not ((a>0)&(a<1)).all():
            raise ValueError('Need four normalized points: eyes, nasal tip, mouth centre')
        eyes, nose, mouth = a[:2], a[2], a[3]
        mode = 'manual normalized landmarks'
    else:
        eyes, mode = pair(source, matte)
    axes, d = frame(eyes)
    center = eyes.mean(0)
    if manual is None:
        # Search a local normalized strip for a dark horizontal mouth stroke.
        y, x = np.mgrid[.46:1.32:.0125, -.48:.481:.0125]
        uv = center + np.stack([x,y],axis=-1) @ axes * d
        gray = np.asarray(source.convert('L'),dtype=float)
        patch = ndi.map_coordinates(gray, (uv*source.width-.5).transpose(2,0,1)[::-1],order=1)
        valley = ndi.gaussian_filter(patch, (5,2))-ndi.gaussian_filter(patch,(1,1))
        response = np.maximum(valley, 0)*np.exp(-.5*((y-.86)/.245)**2-.5*(x/.22)**2)
        band = ndi.gaussian_filter1d(response.sum(1), 2)
        k = int(band.argmax())
        peak = response * np.exp(-.5*((y-y[k,0])/.065)**2)
        if band[k]<48 or k<5 or k>=len(y)-5 or (peak>3).sum()<10:
            raise ValueError('Weak mouth evidence; preserve original')
        mx = float((x*peak).sum()/peak.sum())
        my = float((y*peak).sum()/peak.sum())
        mouth = center + np.array([mx,my]) @ axes * d
        nose = center + np.array([.52*mx,.53*my]) @ axes * d
    pos = (np.array([nose,mouth])-center) @ axes.T/d
    (nx,ny),(mx,my) = pos
    if not (abs(nx)<.28 and abs(mx)<.32 and .60<my<1.39 and .32*my<ny<.78*my):
        raise ValueError('Unreliable frontal landmarks; preserve original')
    return eyes, pos, mode


def refine(v, uv, f, local, max_steps=3):
    """Conforming local edge bisection, not global subdivision. Preserve UV splits."""
    original = len(v)
    for _ in range(max_steps):
        # Decide splits only from 3D positions; duplicated UV seams get identical cuts.
        edges, ids = np.unique(np.sort(f[:,[0,1,1,2,2,0]].reshape(-1,2),axis=1),
                               axis=0,return_inverse=True)
        pv = local(v)
        a,b = pv[edges[:,0]],pv[edges[:,1]]
        x,y,z = ((a+b)*.5).T
        close = (((np.abs(x)-.5)**2+(y*1.32)**2<.19) |
                 (x*x+((y-.68)*.59)**2<.28))
        keep = ((x/1.27)**2+((y-.28)/1.24)**2<1) & (z>-.74)
        pick = keep & (np.linalg.norm(a-b,axis=1) > np.where(close,.030,.073))
        if not pick.any():
            break
        mids = np.full(len(edges),-1,dtype='i8')
        mids[pick] = len(v) + np.arange(pick.sum())
        if int(mids.max())>=250000:
            raise ValueError('Excessive face refinement')
        v = np.vstack((v, v[edges[pick]].mean(1)))
        uv = np.vstack((uv, uv[edges[pick]].mean(1)))
        m = mids[ids.reshape(-1,3)]
        code = (m>=0) @ np.array([1,2,4])
        blocks = [f[code==0]]
        for j in range(3):
            for key, polys in [(1,[(0,3,2),(3,1,2)]),
                               (3,[(3,1,4),(0,3,4),(0,4,2)]),
                               (7,[(0,3,5),(3,1,4),(5,4,2),(3,4,5)])]:
                if key==7 and j!=0:
                    continue
                use = code==((key<<j)%7 if key<7 else 7)
                if use.any():
                    verts=np.hstack((np.roll(f[use],-j,axis=1),np.roll(m[use],-j,axis=1)))
                    blocks.extend(verts[:,tri] for tri in polys)
        f=np.vstack(blocks).astype('<u4')
    if len(v)>original+70000:
        raise ValueError('Facial detail exceeds candidate budget')
    return v,uv,f


def sculpt(v, f, uv, view, eyes, locs, style='illustrated', strength=1.):
    axes, d = frame(eyes)
    centre = eyes.mean(0)
    camera = np.asarray(view['camera'],float)
    R = np.asarray(view['worldToCamera'],float)
    if not (0<camera[0]<8 and abs(camera[0]-camera[1])<1e-6 and
            np.allclose(R@R.T,np.eye(3),atol=1e-6) and np.linalg.det(R)>.999 and R[2,2]>.97):
        raise ValueError('Expected an isotropic frontal view')
    if not .1 <= strength <= 1.:
        raise ValueError('Relief strength must be from 0.1 to 1')
    unit = d/camera[0]
    def coords(points):
        q=points @ R.T
        xy=(vb.project(q, camera)-centre) @ axes.T / d
        return np.column_stack([xy,q[:,2]/unit])
    # Local z-buffer in interocular units. Deposits outside the foremost layer
    # receive no displacement, except for shallow foreground overlaps. Reject strong occlusions.
    pp=coords(v)
    n=512
    zbuf=vb.zbuffer(pp,f,[.25,-.25,.5,.425],n).astype(float)
    finite=np.isfinite(zbuf)
    if finite[190:348,160:352].mean()<.98:
        raise ValueError('Incomplete facial foreground')
    zref=float(np.median(zbuf[214:270,188:324]))
    def local(points):
        out=coords(points)
        out[:,2]-=zref
        return out
    v,uv,f=refine(v,uv,f,local)
    p=local(v)
    x,y,z=p.T
    def read(grid):
        return ndi.map_coordinates(grid,[(.425+.25*y)*n-.5,(.5+.25*x)*n-.5],
                                   order=1,cval=-50)
    top=read(np.where(finite,zbuf-zref,-50.))
    # Low-frequency neural depth only inside the face. Explicitly soften
    # off-centre lumps rather than adding a second nose over a bad first one.
    def smooth(std):
        w=ndi.gaussian_filter(finite.astype(float),std*n/4)
        return read(ndi.gaussian_filter(np.where(finite,zbuf-zref,0.),std*n/4)/np.maximum(w,1e-6))
    shell=smooth(.225)
    (nx,ny),(mx,my)=locs
    sy=my/.92
    y0=y/sy
    # Frontal facial envelope. All shape priors are expressed in eye spacing.
    r=np.hypot(x/1.22,(y0-.26)/1.23)
    gain=(1-ease(r,.66,1.))*ease(z,-.76,-.28)*(1-ease(np.abs(shell-z),.15,.35))*(1-ease(np.abs(x),.73,1.06))
    gain*=ease(y0,-.93,-.42)
    if np.sum(gain>.5)<160 or np.mean(np.abs(top[gain>.7]-z[gain>.7])>.10)>.05:
        raise ValueError('Insufficient frontal mesh support')
    if np.percentile(np.abs(shell[gain>.8]-z[gain>.8]),95)>.28:
        raise ValueError('Strong self-occlusion; retain unmodified mesh')

    def bell(x,y,sx,sy):
        return np.exp(-.5*((x/sx)**2+(y/sy)**2))
    nose, lid, jaw = {'illustrated':(.216,.092,.061),'chibi':(.115,.129,.046),
                      'natural':(.291,.061,.073)}[style]
    # Nasion, alar lobes and nose tip, sculpted jointly with philtrum and cheeks.
    dx=x-nx*np.clip(y/ny,0,1)
    dy=(y-ny)/sy
    relief=nose*(.58*bell(dx,dy+.221,.128,.254)+.65*bell(dx,dy,.145,.112)
                 +.20*bell(np.abs(dx)-.16,dy-.035,.072,.068)
                 -.13*bell(dx,dy-.155,.124,.047))
    relief+=.067*bell(np.abs(x)-.626,y0-.435,.280,.239)
    relief+=jaw*bell(x-mx,y0-1.25,.34,.145)
    # Recessed eye sockets around convex eye caps with lid folds, then brows.
    ex=np.abs(x)-.5
    ey=y0+ex*.042
    rho=np.hypot(ex/.285,ey/.194)
    relief+=(-.098*bell(ex,ey,.300,.212)+lid*1.38*bell(ex,ey,.19,.153)
             +.035*np.exp(-.5*((rho-1.04)/.163)**2)
             +.061*bell(ex,ey+.377-.69*ex*ex,.24,.085))
    # Continuous vermilion ridges and crease; not an open oral cavity.
    u=x-mx
    lip=(y-my)/sy+.43*u*u
    relief+=.050*bell(u,lip,.31,.175)
    relief+=.051*bell(u,lip-.065,.195,.047)
    relief+=.043*bell(np.abs(u)-.081,lip+.047,.113,.032)
    relief-=.033*bell(u,lip,.217,.019)
    relief-=.022*bell(np.abs(u)-.31,lip,.065,.053)

    normal=R[2]
    delta=gain*(.74*(shell-z)+relief)
    if not np.isfinite(delta).all() or np.max(np.abs(delta))>.46:
        raise ValueError('Unstable facial depth')
    active=f[np.any(delta[f]!=0,axis=1)]
    # Suppress only the unsafe neighborhood. UV duplicates have the same
    # position and therefore undergo exactly the same attenuation.
    attenuation=np.ones(len(v))
    for attempt in range(3):
        trial=(v+np.outer(delta*strength*unit,normal)).astype('<f4')
        A=geom.triangle_normals(v,active)
        B=geom.triangle_normals(trial,active)
        aa=np.linalg.norm(A,axis=1)
        bb=np.linalg.norm(B,axis=1)
        bad=(bb<.39*aa)|(bb>2.18*aa)|(np.einsum('ij,ij->i',A,B)<.22*aa*bb)
        if not bad.any():
            break
        dist=cKDTree(p[active[bad]].reshape(-1,3)).query(p)[0]
        damp=.59+.41*ease(dist,.03,.4)
        delta*=damp
        attenuation*=damp
    for factor in (1.,.85,.7,.55,.4,.3):
        out=(v+np.outer(delta*strength*factor*unit,normal)).astype('<f4')
        A=geom.triangle_normals(v,active)
        B=geom.triangle_normals(out,active)
        aa=np.einsum('ij,ij->i',A,A)
        if np.min(aa)<=0:
            raise ValueError('Degenerate input triangle')
        ratio=np.linalg.norm(B,axis=1)/np.sqrt(aa)
        cosine=np.einsum('ij,ij->i',A,B)/aa/np.maximum(ratio,1e-12)
        if ratio.min()>.38 and ratio.max()<2.20 and cosine.min()>.20:
            break
    else:
        raise ValueError('Would fold or overstretch a face; retain original')
    uv_error=float(np.max(np.abs(coords(out)[:,:2]-p[:,:2]))*d)
    if uv_error>1.e-6:
        raise ValueError('Camera projection changed')
    meta=dict(style=style, requestedStrength=strength, appliedStrength=factor*strength,
              minLocalStrength=float(attenuation.min()*factor*strength),
              deformedVertices=int(np.any(v!=out,axis=1).sum()),
              maxDepthDeltaEyeSpacings=float(np.max(np.abs(delta))*factor*strength),
              maxProjectionShiftNormalized=uv_error, minTriangleCosine=float(cosine.min()),
              affectedTriangleAreaRatio=[float(ratio.min()),float(ratio.max())],
              depthInferred=True, derivedControlsEyeUnits=locs.tolist(),
              eyeCentersCrop=eyes.tolist(), interocularModelUnits=float(unit))
    return out,f,uv,geom.weld_normals(v,out,f),meta


def serialize(doc,chunk,v,f,uv,n):
    """Repack the provider's one-primitive GLB without recompressing its embedded texture."""
    primitive=doc['meshes'][0]['primitives'][0]
    attrs=primitive['attributes']
    parts={}
    for index,arr in [(primitive['indices'],f.reshape(-1,1)),(attrs['POSITION'],v),
                      (attrs['NORMAL'],n),(attrs['TEXCOORD_0'],uv)]:
        a=doc['accessors'][index]
        if a.get('byteOffset',0) or a['bufferView'] in parts:
            raise ValueError('Only separate tightly packed provider attributes are supported')
        a.update(count=len(arr), min=arr.min(0).tolist(), max=arr.max(0).tolist())
        parts[a['bufferView']]=arr.tobytes()
    buf=bytearray()
    for i,b in enumerate(doc['bufferViews']):
        start=b.get('byteOffset',0)
        data=parts.get(i,chunk[start:start+b['byteLength']])
        b.update(byteOffset=len(buf),byteLength=len(data))
        buf.extend(data)
        buf.extend(b'\0'*(-len(data)%4))
    doc['buffers'][0]['byteLength']=len(buf)
    data=json.dumps(doc,separators=(',',':')).encode()
    data+=b' '*(-len(data)%4)
    return (struct.pack('<4sIII4s',b'glTF',2,28+len(data)+len(buf),len(data),b'JSON')+
            data+struct.pack('<I4s',len(buf),b'BIN\0')+buf)


def reconstruct(inp,raw,receipt,output,*,manual=None,style='illustrated',strength=1.):
    t=time.perf_counter()
    old=json.loads(receipt.read_bytes())
    if (old.get('provider')!='TripoSR-CPU + V3.1 visible reference texture'
        or old.get('glbSha256')!=vb.provider.digest(raw)
        or old.get('inputSha256')!=vb.provider.digest(inp)
        or old['views'][0]['inputSha256']!=old['inputSha256']):
        raise ValueError('Expected matching visible-bake GLB and source')
    if output.suffix!='.glb' or output.exists() or output.with_suffix('.json').exists():
        raise ValueError('Require unused .glb output and companion JSON')
    view=old['views'][0]
    source,method,matte=vb.provider.prepare(inp,with_alpha=True)
    if method!=view['imageConditioning'] or list(source.size)!=view['size']:
        raise ValueError('Input preparation mismatch')
    eyes,pos,mode=anchors(source,matte,manual)
    doc,chunk,f,v,uv,_,texture=vb.parse_raw(raw.read_bytes())
    if len(f)>280000 or len(v)>180000 or len(doc['meshes'][0]['primitives'])!=1:
        raise ValueError('Unexpected or oversized provider geometry')
    out,tris,uv1,n,stats=sculpt(v,f,uv,view,eyes,pos,style,strength)
    payload=serialize(doc,chunk,out,tris,uv1,n)
    _,_,tf,tv,tu,tn,tt=vb.parse_raw(payload)
    for a,b in [(tf,tris),(tv,out),(tu,uv1),(tn,n),(tt,texture),(tu[:len(uv)],uv)]:
        if not np.array_equal(a,b):
            raise RuntimeError('Unexpected output geometry or texture change')
    with output.open('xb') as stream:
        stream.write(payload)
    report=dict(provider='V3.2 frontal facial relief experiment',sourceGlbSha256=old['glbSha256'],
                inputSha256=old['inputSha256'],glbSha256=vb.provider.digest(output),
                sourceReceiptSha256=vb.provider.digest(receipt), views=old["views"], textureSize=old["textureSize"], landmarkMode=mode,
                mesh=stats,faces=len(tris),sourceFaces=len(f),textureUnchanged=True,rigged=False,
                seconds=round(time.perf_counter()-t,4),rssPeakKiB=resource.getrusage(resource.RUSAGE_SELF).ru_maxrss,
                limitations='Inferred frontal bas-relief. No independent eye, mouth cavity, 52 channels or rig; reject if appearance or profile regresses.')
    with output.with_suffix('.json').open('x') as stream:
        json.dump(report,stream,indent=2)
    return report


if __name__=='__main__':
    os.umask(0o077)
    parser=argparse.ArgumentParser(description=__doc__)
    for name in ('input','raw','receipt','output'):
        parser.add_argument('--'+name,type=Path,required=True)
    parser.add_argument('--style',choices=('natural','illustrated','chibi'),default='illustrated')
    parser.add_argument('--strength',type=float,default=1.)
    parser.add_argument('--landmarks',type=Path,help='JSON: normalized prepared-crop left eye, right eye, nose tip, mouth centre')
    args=parser.parse_args()
    print(json.dumps(reconstruct(args.input,args.raw,args.receipt,args.output,
          manual=json.loads(args.landmarks.read_bytes()) if args.landmarks else None,
          style=args.style,strength=args.strength)))
