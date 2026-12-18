"""Same-capture surface agreement audit. Spatial registration, not identity comparison."""
import argparse, gzip, hashlib, json, os, re
from pathlib import Path
from zipfile import ZipFile
import numpy as np
from scipy.spatial import cKDTree
from scipy.spatial.transform import Rotation

POSITION_BOUNDARY=1e3
POSE="HSR0015-Body-009"
def sha(path): return hashlib.file_digest(open(path,'rb'),'sha256').hexdigest()
def read_ply(path):
    opener=gzip.open if str(path).endswith('.gz') else open
    with opener(path,'rb') as f:
        m=hashlib.sha256()
        header=[]
        for _ in range(100):
            line=f.readline(2048)
            if not line.endswith(b'\n'):raise ValueError('invalid PLY header')
            m.update(line);header.append(line.decode('ascii').strip())
            if line==b'end_header\n':break
        assert header[:2]==['ply','format binary_little_endian 1.0'] and header[-1]=='end_header'
        only=[l for l in header if l.startswith('element ')]
        assert len(only)==1
        count=int(re.fullmatch(r'element vertex (\d+)',only[0])[1]);assert 1<=count<=500000
        names=[re.fullmatch(r'property float ([a-z0-9_]+)',l)[1] for l in header if l.startswith('property ')]
        assert len(set(names))==len(names) and len(names)<=80
        payload=f.read(count*4*len(names)+1);m.update(payload)
        assert len(payload)==count*4*len(names)
        a=np.frombuffer(payload,dtype=np.dtype([(s,'<f4') for s in names]))
    wanted=['x','y','z','opacity','scale_0','scale_1','scale_2','rot_0','rot_1','rot_2','rot_3','f_dc_0','f_dc_1','f_dc_2']
    assert set(wanted)<=set(a.dtype.names)
    assert all(np.isfinite(a[n]).all() for n in wanted)
    return a,m.hexdigest()
def read_obj(path):
    with ZipFile(path) as z:
        member=z.getinfo(f'{POSE}_LOD2.obj')
        assert member.file_size < 2_000_000
        obj=z.read(member).decode('utf-8')
    vs,fs=[],[]
    for line in obj.splitlines():
        if line.startswith('v '):vs.append([float(v) for v in line.split()[1:4]])
        elif line.startswith('f '):fs.append([int(v.split('/')[0])-1 for v in line.split()[1:]])
    v=np.asarray(vs);f=np.asarray(fs);assert f.shape[1]==3 and f.max()<len(v) and f.min()>=0
    assert len(v)<20000 and len(f)<40000 and np.isfinite(v).all() and np.abs(v).max()<POSITION_BOUNDARY
    return v,f
def build_tree(v,f, samples_per=24):
    # Fixed seeded UV stratification per reference triangle. Exact
    # projection is then computed on nearest sampled candidate triangles.
    rng=np.random.default_rng(178)
    rs=np.sqrt(rng.random(samples_per));phi=rng.random(samples_per)
    q=np.stack([1-rs,rs*phi,rs*(1-phi)],axis=1)
    tf=v[f]
    pts=np.einsum('kj,fjc->fkc',q,tf).reshape(-1,3)
    tri_ids=np.repeat(np.arange(len(f)),samples_per)
    return cKDTree(pts),tri_ids
def nearest(pts,v,f,tree,index,k=18):
    results=[]
    for start in range(0,len(pts),2048):
      P=pts[start:start+2048]
      nearby=index[tree.query(P,k=k,workers=2)[1]]
      corners=v[f[nearby]]
      a,b,c=(corners[:,:,j] for j in [0,1,2])
      e1=b-a;e2=c-a;w=P[:,None,:]-a
      d00=np.sum(e1*e1,axis=2);d11=np.sum(e2*e2,axis=2);d01=np.sum(e1*e2,axis=2)
      d20=np.sum(w*e1,axis=2);d21=np.sum(w*e2,axis=2)
      denominator=d00*d11-d01*d01
      safe=np.maximum(1.e-18,denominator)
      x=(d11*d20-d01*d21)/safe; y=(d00*d21-d01*d20)/safe
      plane=a+x[:,:,None]*e1+y[:,:,None]*e2
      bary=np.stack([1-x-y,x,y],axis=2)
      dist=np.sum((P[:,None,:]-plane)**2,axis=2)
      dist[(x<0)|(y<0)|(x+y>1)|(denominator<1.e-18)]=np.inf
      for i,j,u,q in [(0,1,a,b),(1,2,b,c),(2,0,c,a)]:
        edge=q-u
        h=np.clip(np.sum(edge*(P[:,None,:]-u),axis=2)/np.maximum(np.sum(edge*edge,axis=2),1.e-18),0,1)
        E=u+h[:,:,None]*edge
        q2=np.sum((P[:,None,:]-E)**2,axis=2)
        win=q2<dist
        dist[win]=q2[win];plane[win]=E[win];bary[win]=0
        bary[:,:,i][win]=1-h[win];bary[:,:,j][win]=h[win]
      selected=np.argmin(dist,axis=1);i=np.arange(len(P))
      results.append((np.sqrt(dist[i,selected]),nearby[i,selected],bary[i,selected],plane[i,selected]))
    return tuple(np.concatenate(x) for x in zip(*results))
def summarize(dist,mask):
    a=dist[mask]
    if not len(a):return {'count':0}
    return {'count':int(len(a)),'dist_units_percentile':dict(zip(['p10','p50','p75','p90','p95'],np.percentile(a,[10,50,75,90,95]).tolist())),
      'at_threshold':{str(t):int(np.count_nonzero(a<=t)) for t in [.003,.005,.01,.02,.05]}}
def main():
    p=argparse.ArgumentParser()
    p.add_argument('mesh',type=Path);p.add_argument('ply',type=Path);p.add_argument('out',type=Path)
    p.add_argument('--exhaustive-check',action='store_true',help='Cross-check exact nearest faces for a deterministic sample')
    p.add_argument('--write-anchors-local',type=Path,help='Optional derivative geometry; keep local, do not distribute by default')
    a=p.parse_args(); splats,splat_sha=read_ply(a.ply);v,f=read_obj(a.mesh)
    P=np.column_stack([splats[i] for i in 'xyz']).astype('float64');alpha=1/(1+np.exp(-np.clip(splats['opacity'],-40,40)))
    assert np.abs(P).max()<POSITION_BOUNDARY
    tree,index=build_tree(v,f);E=P
    D,ids,bary,foot=nearest(E,v,f,tree,index)
    # Bounded same-capture coordinate-only control. Not a face or demographic matcher.
    center=(v.min(0)+v.max(0))/2;theta=np.pi/2
    xy=np.array([[np.cos(theta),-np.sin(theta),0.],[np.sin(theta),np.cos(theta),0.],[0.,0.,1.]])
    controls=np.asarray([(E-center)@xy.T+center,E+np.array([.15,0.,0.])])
    top_min=v[:,2].min()+.87*np.ptp(v[:,2]);upper=E[:,2]>top_min
    off=.03*np.ptp(v[:,2])
    report={'scope':'Same-sample spatial consistency and reference surface, not identity or animation.',
      'mesh_archive_sha256':sha(a.mesh),'splat_sha256':splat_sha,'mesh_points':len(v),'mesh_triangles':len(f),
      'assumed_input_z_up':True,'declared_shift':[0.,0.,0.],'splat_count':len(P),'distance_splits':'Closest point on nearby original triangles, from seeded 24/tri universal sampling. Results are upper bounds on the nearest surface distance.',
      'precision_unit':'as-published calibrated world units; not a metrology claim',
      'upper_height_roi_min_z':float(top_min),'splats_relative_to_mesh_xy_or_z_beyond_margin_3_percent_of_height':int(np.count_nonzero(np.any((E<v.min(0)-off)|(E>v.max(0)+off),axis=1))),
      'reference_aabb':np.stack([v.min(0),v.max(0)]).tolist(),'splats_aabb':np.stack([P.min(0),P.max(0)]).tolist(),
      'direct_all':summarize(D,alpha>=0),'direct_alpha_gt_0_2':summarize(D,alpha>=.2),
      'direct_upper_and_alpha_gt_0_2':summarize(D,upper&(alpha>=.2))}
    for name,control in zip(['wrong_z_rotation_90_deg','wrong_x_shift_0_15_unit'],controls):
        d,*_=nearest(control,v,f,tree,index)
        report[name]=summarize(d,alpha>=.2)
    keep=np.flatnonzero((D<=.005)&upper&(alpha>=.2)&(bary.min(1)>.08))
    report['research_anchor_candidates_upper_roi']=len(keep)
    if len(keep):
        # Select a compact spatially diverse subset; no source images/identity
        # fields are opened. Anchor-sidecar private until reviewed.
        order=keep[np.argsort(D[keep],kind='stable')]
        selected=[];last=set()
        for i in order:
            key=tuple(np.floor(foot[i]/.012).astype(int))
            if key in last:continue
            selected.append(i);last.add(key)
            if len(selected)>=36:break
        ii=np.array(selected)
        assert len(ii)
        quat=np.column_stack([splats['rot_'+str(j)][ii] for j in [1,2,3,0]])
        assert (np.abs(quat).max()<=2)
        sigma=np.exp(np.column_stack([splats['scale_'+str(j)][ii] for j in [0,1,2]]))
        axes=Rotation.from_quat(quat).as_matrix()*sigma[:,None,:]
        rgba=np.clip(.5+.28209479177387814*np.column_stack([splats['f_dc_'+str(j)][ii] for j in [0,1,2]]),0,1)
        face_ids=f[ids[ii]]; local_rows=[]
        for j,i in enumerate(ii):
            local_rows.append(dict(sourceRow=int(i),triangle=int(ids[i]),bary=bary[i].tolist(),distance=float(D[i]),
                center=E[i].tolist(),positions=v[face_ids[j]].tolist(),axes=axes[j].T.tolist(),color=rgba[j].tolist(),opacity=float(alpha[i])))
        report['private_debug_subset_size']=len(local_rows)
        if a.write_anchors_local:
            fd=os.open(a.write_anchors_local,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600)
            with os.fdopen(fd,'w',encoding='utf-8') as derivative:derivative.write(json.dumps(local_rows))
    if a.exhaustive_check:
        class Exhaustive:
            def query(self,points,**kwargs):
                return None,np.broadcast_to(np.arange(len(f)),(len(points),len(f)))
        rng=np.random.default_rng(873)
        count=min(48,len(P));upper_ids=np.flatnonzero(upper)
        sampled=set(rng.choice(len(P),count,replace=False))
        if len(upper_ids):sampled.update(rng.choice(upper_ids,min(count,len(upper_ids)),replace=False))
        if len(keep):sampled.update(ii.tolist())
        indices=sorted(sampled)
        brute=np.concatenate([nearest(P[ids],v,f,Exhaustive(),np.arange(len(f)),len(f))[0] for ids in np.array_split(indices,max(1,(len(indices)+15)//16))])
        observed=D[indices]
        report['exhaustive_reference_check']={'deterministic_samples':len(indices),'absolute_discrepancy_max':float(np.max(np.abs(observed-brute))),
           'cutoff_0_005_agreement_count':int(np.count_nonzero((observed<=.005)==(brute<=.005)))}
    a.out.write_text(json.dumps(report,indent=2))
    print(json.dumps(report,indent=2))
if __name__=='__main__':main()
