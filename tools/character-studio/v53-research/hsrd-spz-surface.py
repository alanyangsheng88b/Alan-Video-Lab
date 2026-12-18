"""Research-only, coordinate/opacity audit of the quantized 5k copy, not raw PLY.
The publisher's licensed reference mesh is not included. No images are read.
"""
import argparse, gzip, importlib.util, json, struct
from pathlib import Path
import numpy as np
s=importlib.util.spec_from_file_location('hsrd_surface',Path(__file__).with_name('hsrd-surface-audit.py'))
a=importlib.util.module_from_spec(s);s.loader.exec_module(a)
def positions(path):
    assert path.stat().st_size<8_000_000
    with gzip.open(path,'rb') as f:
        magic,version,rows,sh_degree,frac,flags,reserved=struct.unpack('<4sIIBBBB',f.read(16))
        assert magic==b'NGSP' and version==3 and 1<=rows<=500000 and sh_degree<=3
        assert frac<=23 and (flags&~1)==0 and reserved==0
        count=rows*(20+3*((sh_degree+1)**2-1))
        assert count<34_000_000
        raw=f.read(count+1);assert len(raw)==count
    u=np.frombuffer(raw,dtype=np.uint8,count=rows*9).reshape(rows,3,3).astype(np.int32)
    v=((u[:,:,0]|(u[:,:,1]<<8)|(u[:,:,2]<<16))<<8)>>8
    xyz=v.astype(np.float64)*2.0**-frac
    alpha=np.frombuffer(raw,dtype=np.uint8,count=rows,offset=rows*9).astype(np.float64)/255
    assert np.abs(xyz).max()<a.POSITION_BOUNDARY
    return xyz,alpha,dict(rows=rows,version=version,fractional_bits=frac,decoded_component_grid_units=2.0**-frac,
        decoded_opacity_grid=1/255,sh_degree=sh_degree,sha256=a.sha(path))
def main():
    p=argparse.ArgumentParser()
    p.add_argument('mesh',type=Path);p.add_argument('one_k_raw',type=Path);p.add_argument('one_k_spz',type=Path)
    p.add_argument('five_k_spz',type=Path);p.add_argument('out',type=Path)
    args=p.parse_args();m,f=a.read_obj(args.mesh)
    cache=a.build_tree(m,f);threshold=m[:,2].min()+.87*np.ptp(m[:,2])
    P,A,one_spz=positions(args.one_k_spz);Q,B,five=positions(args.five_k_spz)
    raw,raw_sha=a.read_ply(args.one_k_raw);X=np.column_stack([raw[k] for k in 'xyz']).astype(np.float64)
    U=1/(1+np.exp(-np.clip(raw['opacity'],-40.,40.)))
    assert X.shape==P.shape
    diff=np.linalg.norm(P-X,axis=1);alpha_error=np.abs(U-A)
    assert float(diff.max()) <= np.sqrt(3)*one_spz['decoded_component_grid_units']*.51
    assert float(alpha_error.max()) <= one_spz['decoded_opacity_grid']
    def audit(x,opac):
        D,_,_,_=a.nearest(x,m,f,*cache)
        high=np.round(opac,10)>=.2;roi=x[:,2]>threshold
        stats={'all':a.summarize(D,np.ones(len(D),dtype=bool)),'alpha_ge_0_2':a.summarize(D,high),
               'upper_and_alpha_ge_0_2':a.summarize(D,high&roi)}
        return D,high,stats
    R,Rmask,rstats=audit(X,U);S,Smask,sstats=audit(P,A);J,Jmask,jstats=audit(Q,B)
    mid=(m.min(0)+m.max(0))/2
    rot=np.array([[0.,-1.,0.],[1.,0.,0.],[0.,0.,1.]])
    controls={}
    for key,data in [('wrong_z_rotation_90_deg',(Q-mid)@rot.T+mid),('wrong_x_shift_0_15_unit',Q+np.array([.15,0.,0.]))]:
        D,*_=a.nearest(data,m,f,*cache);controls[key]=a.summarize(D,Jmask)
    report={
      'scope':'Reported 5k sample is quantized (SPZ), with direct original coordinates; no fit, images, dynamic model or raw-master equality.',
      'mesh_zip_sha':a.sha(args.mesh),'roi_min_z':float(threshold),'5k_aabb':np.stack([Q.min(0),Q.max(0)]).tolist(),
      'source_axis':'Z up; confirmed raw XYZ retained by codec on byte-bound 1k reference; no orientation compensation.',
      'one_k_raw_sha':raw_sha,'one_k_spz':one_spz,'five_k_spz':five,
      'one_k_codec_calibration':{'center_max_l2_source_units':float(diff.max()),'alpha_error_max':float(alpha_error.max()),
          'changed_alpha_threshold_memberships':int(np.count_nonzero(Rmask!=Smask)),
          'source_surface_distance_abs_delta_max':float(np.max(np.abs(R-S)))},
      'one_k_raw_surface':rstats,'one_k_spz_surface':sstats,'five_k_quantized_surface':jstats,'five_k_quantized_negative_controls':controls}
    args.out.write_text(json.dumps(report,indent=2)+'\n')
    print(json.dumps(report,indent=2))
if __name__=='__main__':main()
