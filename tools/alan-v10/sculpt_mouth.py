"""Alan V10 oral reconstruction. Supply a licensed V9 (optionally eye-refined).
Unit-scale rest space. No textures, native rigs or source vertex arrays included.
"""
import argparse
import hashlib
import json
from pathlib import Path
import sys

import numpy as np
from scipy.spatial import cKDTree
from scipy.sparse import coo_matrix, diags
from scipy.sparse.linalg import factorized

sys.path.insert(0, str(Path(__file__).resolve().parents[1]/'alan-v9'))
from sculpt_oral import Model, GRIN, ROUND, SPEECH, normals, smooth, unit, rim_indices
from sculpt_contours import classify, boundaries, require, crosses

# The original prim carries UV copies. Collapse these for the surface solve
# only. The viseme key protects coincident lip banks that separate in speech.
def surface_chart(points, faces, mask, aa, top, bottom):
    x,y,z=points.T
    region=mask&(abs(x)<.085)&(y>.625)&(y<.731)&(z>.040)
    selected=np.flatnonzero(region[faces].all(1))
    rows=np.unique(faces[selected])
    _,vi,inv=np.unique(np.c_[points[rows],aa[rows]].round(7),axis=0,
                       return_index=True,return_inverse=True)
    nodes=rows[vi]
    inv=inv.reshape(-1)
    ids=np.full(len(points),-1,int)
    ids[rows]=inv
    tri=ids[faces[selected]]
    # Preserve hard interface between chart and untouched facial surfaces.
    border=np.setdiff1d(np.arange(len(faces)),selected)
    boundary=np.unique(ids[faces[border]])
    boundary=boundary[boundary>=0]
    seam=np.unique(ids[np.r_[top,bottom]])
    require(not set(boundary)&set(seam) and -1 not in seam,'Bad oral limits')
    # Linear FEM membrane energy in rest projected coordinates: use actual
    # area, not vertex counts, even on the dense legacy commissure patches.
    P=points[nodes,:2]*1e3
    a,b,c=P[tri].transpose(1,0,2)
    e=b-a; f=c-a
    area=e[:,0]*f[:,1]-e[:,1]*f[:,0]
    require(area.min()>1e-6,'Nonpositive oral chart')
    d=P[tri[:,[1,2,0]]]-P[tri[:,[2,0,1]]]
    grad=np.stack([-d[:,:,1],d[:,:,0]],axis=2)/area[:,None,None]
    val=(grad@grad.transpose(0,2,1))*(.5*area[:,None,None])
    row=np.broadcast_to(tri[:,:,None],val.shape)
    col=np.broadcast_to(tri[:,None,:],val.shape)
    K=coo_matrix((val.ravel(),(row.ravel(),col.ravel())),shape=(len(nodes),)*2).tocsc()
    mass=np.bincount(tri.ravel(),np.repeat(area/6,3))
    def solver(radius,lock=seam):
        border=np.unique(np.r_[boundary,lock])
        free=np.setdiff1d(np.arange(len(nodes)),border)
        A=(diags(mass) + .22*radius**2*K + .35*radius**4*K@diags(1./mass)@K).tocsc()
        B=A[free][:,border]
        solve=factorized(A[free][:,free])
        def solve_surface(original):
            v=original[nodes].copy()
            v[free]=solve(mass[free,None]*v[free]-B@v[border])
            res=original.copy()
            res[rows]=v[inv]
            return res
        return solve_surface
    return rows,selected,solver

def jaw_slide(p,side,interior=False):
    """Rotation about the working-side condyle and a small lateral glide.
    A nearly closed jaw still slides beneath the same upper lip contact edge.
    """
    s=1 if side=='Left' else -1
    x,y,z=p.T
    # Approximately 1.5 degrees of mandibular yaw, slight forward travel.
    a=.024*s
    xx=x-s*.039; zz=z-.021
    return np.c_[(np.cos(a)-1.)*xx+np.sin(a)*zz,
                 -.00024*(1.-smooth(.024,.059,abs(x))),
                 -np.sin(a)*xx+(np.cos(a)-1.)*zz]

def refine(p,faces,selected):
    """Split longest interior edges of mobile tissue and green neighbors.
    No split of the cavity seam, surface border or UV island seams.
    """
    tri=faces[selected]
    seg=np.sort(np.stack([tri,np.roll(tri,-1,axis=1)],axis=-1),axis=2)
    edges,count=np.unique(seg.reshape(-1,2),axis=0,return_counts=True)
    i,j=edges.T
    length=np.linalg.norm(p[i]-p[j],axis=1)
    x,y,z=((p[i]+p[j])*.5).T
    dist=np.hypot(np.maximum(0.,abs(x)-.031), y-.687)
    limit=.00185+.004*smooth(.009,.036,dist)
    edges=edges[(count==2)&(length>limit)]
    table={tuple(e):k+len(p) for k,e in enumerate(edges)}
    out=faces.copy()
    added=[]
    target=[]
    for idx,t,e in zip(selected,tri,seg,strict=True):
        mid=[table.get(tuple(edge),-1) for edge in e]
        hits=sum(q>=0 for q in mid)
        if not hits:
            continue
        if hits==3:
            a,b,c=t; i,j,k=mid
            parts=[(a,i,k),(i,b,j),(k,j,c),(i,j,k)]
        elif hits==1:
            d=next(k for k,q in enumerate(mid) if q>=0)
            a,b,c=np.roll(t,-d); i=mid[d]
            parts=[(a,i,c),(i,b,c)]
        else:
            d=(mid.index(-1)+1)%3
            a,b,c=np.roll(t,-d)
            i,j,_=np.roll(mid,-d)
            parts=[(i,b,j)]
            if np.linalg.norm((p[a]+p[b])*.5-p[c])<np.linalg.norm((p[c]+p[b])*.5-p[a]):
                parts.extend([(a,i,c),(i,j,c)])
            else:
                parts.extend([(a,i,j),(a,j,c)])
        out[idx]=parts[0]
        added.extend(parts[1:])
        target.extend([idx]*(len(parts)-1))
    def extend(data):
        return np.concatenate([data, data[edges].mean(1)])
    return np.vstack([out,added]),edges,extend,np.r_[np.arange(len(faces)),target]

def add_slide(m,mesh,deltas):
    for name in ['jawLeft','jawRight']:
        for part,fields in zip(mesh['primitives'],deltas,strict=True):
            part['targets'].append({'POSITION':m.add(fields[name],sparse=True)})
        mesh['extras']['targetNames'].append(name)
        mesh['weights'].append(0.)

def author(src,dst):
    require(not dst.exists() and src.stat().st_size<20*1024*1024,'New path and valid source required')
    m=Model(src)
    head=m.g['meshes'][0]
    require(len(m.g['skins'][0]['joints'])==65 and head['extras'].get('alanReconstruction')==9 and
            'alanOralRevision' not in head['extras'],'Expected original Alan V9 topology')
    skin,inside=head['primitives']
    a,b=skin['attributes'],inside['attributes']
    p=m.array(a['POSITION']); c=m.array(b['POSITION'])
    faces=m.array(skin['indices']).reshape(-1,3)
    wall=m.array(inside['indices']).reshape(-1,3)
    original=m.fields(head); lining=m.fields(head,1)
    require('jawLeft' not in original and 'jawRight' not in original and GRIN in original,'Unsupported jaw rig')
    grid,top,bot=rim_indices(p,c,original[SPEECH[0]],lining[SPEECH[0]])
    mask,nose=classify(p,faces,original)
    rows,selected,construct=surface_chart(p,faces,mask,original[SPEECH[0]],top,bot)
    smooth_motion=construct(9.5)
    smooth_small=construct(3.7)
    x,y,z=p.T
    seam=p[top]
    center=(seam[0,0]+seam[-1,0])/2
    radius=(seam[-1,0]-seam[0,0])/2
    u=(x-center)/radius; t=np.minimum(1.,abs(u))
    d=y-np.interp(x,seam[:,0],seam[:,1])
    active=np.zeros(len(p));active[rows]=1
    front=smooth(.046,.096,z)*active
    edge=smooth(.015,.036,abs(x))*(1.-smooth(.043,.075,abs(x)))
    cheek=front*edge*np.exp(-((y-.699)/.021)**2)
    lower=smooth(.001,.022,-d)*(1.-smooth(.038,.072,abs(x)))
    oral=front*(1.-smooth(.031,.073,abs(x)))*(1.-smooth(.008,.040,abs(d)))
    # Keep V9 vowels on every pre-existing vertex. Silhouette and curvature
    # changes below are folded into the existing expression morphs only.
    motion={k:v.copy() for k,v in original.items()}
    for side,sign in [('Left',1.),('Right',-1.)]:
        bank=smooth(-.001,.030,sign*(x-center))
        smile=motion['mouthSmile'+side]
        q=bank*oral
        smile[:,0]+=sign*.00255*q
        smile[:,1]+=.00365*q-.00105*oral*(1.-t*t)*smooth(-.015,.015,sign*(x-center))
        smile[:,2]+=.0026*bank*cheek-.00145*q
        frown=motion['mouthFrown'+side]
        frown[:,1]-=.00175*bank*oral
        frown[:,2]+=.0007*bank*cheek
        motion['mouthSmile'+side]=smooth_motion(smile)
        motion['mouthFrown'+side]=smooth_small(frown)
        motion['mouthDimple'+side]=smooth_small(motion['mouthDimple'+side])
        # Use the same physical displacement at both banks (including mbp).
        slider=jaw_slide(p,side)*(front*(.28*oral+.72*lower))[:,None]
        motion['jaw'+side]=smooth_motion(slider)
    for key in (GRIN,ROUND):
        v=motion[key]
        # Share the mandibular travel across the whole chin instead of
        # allowing the former angular upward kink just below the lower lip.
        q=lower*front
        v[:,1]+=.0045*q-.0058*active*smooth(.042,.076,z)*smooth(.009,.028,-d)*(1.-smooth(.021,.060,abs(x)))
        v[:,2]+=.0021*q
        if key==GRIN:
            v[:,0]+=.0026*oral*np.clip(u,-1.,1.)
            v[:,1]+=.0009*oral*t**2+.00105*oral*(1.-t**2)
            v[:,2]+=.0025*cheek
            # Ease the last four millimetres of the inner lower lip arc.
            v[bot[-2],1]-=.002
        else:
            v[:,1]-=.00175*oral*t
            v[:,2]-=.0025*oral*(1.-t*t)
            v[bot[-2],1]-=.002
        motion[key]=smooth_motion(v)
        if key==GRIN:
            # The stretched chin used to accordion below the lower lip.
            motion[key][:,1]+=.0022*front*np.exp(-(x/.009)**2-((y-.676)/.003)**2)*(1.-smooth(.681,.685,y))
    for key in ('mouthUpperUpLeft','mouthUpperUpRight','mouthLowerDownLeft','mouthLowerDownRight','mouthFunnel'):
        motion[key]=smooth_small(motion[key])
    # Transport the edited surface into the buccal lining. Keep the deep
    # palate relatively fixed; the lower vault follows the mandible.
    for k,v in motion.items():
        if k in ('jawLeft','jawRight'):
            curve=np.array([.0,.04,.10,.04,0.,0.,0.,.10,.5,.84,.90,.88,.67,.32,.0])
            travel=jaw_slide(c,k[3:]); path=np.zeros_like(c)
            path[grid[1:-1]]=travel[grid[1:-1]]*curve[None,:,None]
            baseline=np.zeros_like(v)
        else:
            path=lining[k]
            baseline=original[k]
        dv=v-baseline
        blend=np.array([1.,.9,.64,.3,.1,.0,.0,.0,.0,.0,.015,.19,.52,.85,1.])
        interp=np.linspace(0.,1.,15)[None,:,None]
        path[grid[1:-1]]+=blend[None,:,None]*((1-interp)*dv[top[1:-1],None]+interp*dv[bot[1:-1],None])
        path[grid[:,0]]=v[top]; path[grid[:,-1]]=v[bot]
        lining[k]=path
    refined,edges,grow,parents=refine(p,faces,selected)
    rp=grow(p)
    aa=grow(original[SPEECH[0]])
    coverage=np.r_[np.isin(np.arange(len(p)),rows),np.ones(len(edges),bool)]
    rr,rf,solve=surface_chart(rp,refined,coverage,aa,top,bot)
    # A fair, rounded lip pad and soft labiomental fold. Welded seal stays put.
    x,y,z=rp.T
    d=y-np.interp(x,seam[:,0],seam[:,1])
    roll=(1.-smooth(.019,.033,abs(x-center)))*smooth(.090,.100,z)
    hue=np.exp(-((d+.003)/.0029)**2)*.00107+np.exp(-((d-.0026)/.0024)**2)*.00074
    twin=np.exp(-((abs(x-center)-.0063)/.0039)**2)
    height=roll*(hue+.00046*twin*np.exp(-((d-.0042)/.004)**2))
    height*=smooth(.00001,.0018,abs(d))
    # Correct only the active chart with a fair projected depth, not an
    # arbitrary uniform head scale. Soft interior curvature remains localized.
    fair=solve(2.6)(rp[:,2:])
    gate=np.zeros(len(rp));gate[rr]=1.
    gate*=smooth(.051,.09,z)*(1.-smooth(.058,.078,abs(x)))
    gate*=smooth(.640,.659,y)*(1.-smooth(.711,.728,y))
    gate[np.r_[top,bot]]=0.
    rp[:,2]+=gate*(height+.77*(fair[:,0]-rp[:,2])*(1.-.72*roll*np.exp(-(d/.006)**2)))
    require(np.max(abs(rp[top]-rp[bot]))<1e-9,'Open resting seal')
    require(len(rp)<65535,'Unexpected body index limit')
    old=boundaries(p,faces);new=boundaries(rp,refined)
    require({k:v for k,v in old.items() if k!=2}=={k:v for k,v in new.items() if k!=2},'Chart boundary changed')
    # New vertices retain all bone contributions, independent of unused
    # zero-weight JOINTS slots in the former jaw.
    joints,weights=(m.array(a[k]) for k in ('JOINTS_0','WEIGHTS_0'))
    dense=np.zeros((len(p),65));np.add.at(dense,(np.arange(len(p))[:,None],joints),weights)
    extra=grow(dense)[len(p):]
    require((np.count_nonzero(extra,axis=1)<=4).all(),'Too many skin influences')
    ids=np.argsort(-extra,axis=1,kind='stable')[:,:4]
    w=np.take_along_axis(extra,ids,axis=1); w/=w.sum(axis=1,keepdims=True)
    m.write(a['JOINTS_0'],np.vstack([joints,ids]))
    m.write(a['WEIGHTS_0'],np.vstack([weights,w]))
    m.write(a['TEXCOORD_0'],grow(m.array(a['TEXCOORD_0'])))
    m.write(a['POSITION'],rp,True);m.write(skin['indices'],refined)
    n=unit(grow(m.array(a['NORMAL'])))
    # Transport smoothed normals from a weighted graph gradient of the new
    # surface. The lip banks stay separate even where their coordinates match.
    def tangent(shape):
        tri=refined[rf]
        area=crosses(shape,tri)
        accum=np.zeros_like(shape)
        for i in range(3):
            np.add.at(accum,tri[:,i],area)
        return unit(accum)
    base=tangent(rp)
    # Local moving least-squares fit gives each vertex an area-balanced
    # smooth surface, even on very thin inherited fan triangles.
    chart=rp[rr]; lookup=cKDTree(chart[:,:2])
    area=(np.bincount(refined[rf].ravel(),np.repeat(crosses(rp,refined[rf])[:,2],3),minlength=len(rp)))[rr]
    dist,ids=lookup.query(chart[:,:2],k=92)
    q=chart[ids]-chart[:,None]
    sigma=.0056-.0022*roll[rr,None]*np.exp(-(d[rr,None]/.012)**2)
    wt=area[ids]*np.exp(-.5*(dist/sigma)**2)
    wt/=wt.sum(1,keepdims=True)
    q-=np.sum(q*wt[:,:,None],axis=1,keepdims=True)
    h=np.transpose(q[:,:,:2]*wt[:,:,None],(0,2,1))
    lsq=np.linalg.solve(h@q[:,:,:2]+np.eye(2)*2e-7,h@q[:,:,2:])
    slope=np.c_[-lsq[:,:,0],np.ones(len(rr))]
    lipSide=np.where(abs(d)<1.e-6,np.sign(aa[:,1]+.003),np.sign(d))
    slope[:,1]-=.13*lipSide[rr]*roll[rr]*np.exp(-(d[rr]/.0019)**2)
    n[rr]=unit(n[rr]+.61*gate[rr,None]*(unit(slope)-n[rr]))
    m.write(a['NORMAL'],n)
    add_slide(m,head,[motion,lining])
    for k,ot,it in zip(motion,skin['targets'],inside['targets'],strict=True):
        moved=grow(motion[k])
        m.write(ot['POSITION'],moved,True)
        m.write(it['POSITION'],lining[k],True)
    for part in ['LowerTeeth','Tongue']:
        mesh=m.mesh['Alan_'+part]
        prim=mesh['primitives'][0]; attrs=prim['attributes']
        points=m.array(attrs['POSITION'])
        tri=m.array(prim['indices']).reshape(-1,3)
        if part=='Tongue':
            # A rounded lower bowl with a relaxed back, not a detached bar.
            for k in (GRIN,ROUND):
                target=prim['targets'][mesh['extras']['targetNames'].index(k)]
                displacement=m.array(target['POSITION'])
                displacement[:,0]+=.21*points[:,0]
                displacement[:,1]-=.00463+.0021*(1.-smooth(.680,.686,points[:,1]))
                displacement[:,2]-=.00165
                m.write(target['POSITION'],displacement,True)
                m.write(target['NORMAL'],normals(points+displacement,tri)-normals(points,tri))
        higher={k:jaw_slide(points,k[3:])*(.85 if part=='Tongue' else 1.) for k in ('jawLeft','jawRight')}
        add_slide(m,mesh,[higher])
        for k,target in zip(higher,prim['targets'][-2:],strict=True):
            target['NORMAL']=m.add(normals(points+higher[k],tri)-normals(points,tri))
    head['extras']['alanOralRevision']=10
    m.g['asset'].setdefault('extras',{})['alanOralRevision']=10
    digest=m.dump(dst)
    return dict(sha256=digest,bodyVertices=len(rp),bodyFaces=len(refined),addedEdges=len(edges),
                solvedNodes=len(rows),mandibular=['jawLeft','jawRight'])

if __name__=='__main__':
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument('source',type=Path);ap.add_argument('output',type=Path)
    args=ap.parse_args()
    print(json.dumps(author(args.source,args.output)))
