"""Convert bounded fixed-width Gaussian PLY to vertex-only PLY for local viewing.
No inference, calibration, mesh, training or weight creation. Requires NumPy.
"""
from __future__ import annotations
import argparse, hashlib, json, re
from pathlib import Path
import numpy as np

LIMIT = 256*1024**2
FLOAT = {'float','float32'}
TYPES = dict(float=4,float32=4,uint=4,uint32=4,int=4,int32=4,uchar=1,uint8=1)
META = {'extrinsic':16,'intrinsic':9,'image_size':2,'frame':2,'disparity':2,'color_space':1,'version':3}
REQUIRED = ('x','y','z','f_dc_0','f_dc_1','f_dc_2','opacity','scale_0','scale_1','scale_2','rot_0','rot_1','rot_2','rot_3')
FIELD = re.compile(r'^(?:[xyz]|n[xyz]|opacity|f_dc_[0-2]|f_rest_(?:[0-9]|[1-3][0-9]|4[0-4])|scale_[0-2]|rot_[0-3])$')

def _read_header(f):
    rows, seen, offset = [], set(), 0
    if f.readline(32).rstrip() != b'ply' or f.readline(64).rstrip() != b'format binary_little_endian 1.0':
        raise ValueError('expected binary little-endian PLY')
    for i in range(150):
        line = f.readline(1060)
        if not line.endswith(b'\n') or f.tell()>16384: raise ValueError('invalid/large header')
        text = line.decode('ascii').strip()
        if text=='end_header':
            offset = f.tell()
            break
        parts=text.split()
        if not parts or parts[0] in {'comment','obj_info'}: continue
        if parts[0]=='element' and len(parts)==3:
            _,name,n=parts
            if name in seen or not re.fullmatch(r'[1-9][0-9]{0,7}',n): raise ValueError('invalid element')
            count=int(n)
            if not rows and name=='vertex' and count<=3_000_000 or rows and META.get(name)==count:
                rows.append((name,count,[]));seen.add(name);continue
        if parts[0]=='property' and len(parts)==3 and rows:
            _,kind,name=parts
            en,_,fields=rows[-1]
            if en=='vertex' and kind in FLOAT and FIELD.fullmatch(name) and name not in fields:
                fields.append(name);continue
            if en in META and not fields and name==en and kind in TYPES:
                fields.append(TYPES[kind]);continue
        raise ValueError('unsupported element or property')
    if not offset or not rows or not set(REQUIRED).issubset(rows[0][2]) or any(not p for _,_,p in rows):
        raise ValueError('missing Gaussian vertex data')
    return rows,offset

def convert(source,destination,max_points=700000,subsample=False,opencv=False):
    source,destination=Path(source),Path(destination)
    n=source.stat().st_size
    if not 100<=n<=LIMIT or not 1<=max_points<=700000:
        raise ValueError('input size or display budget outside bounds')
    with source.open('rb') as f:
        rows,offset=_read_header(f)
    _,count,fields=rows[0]
    stride=4*len(fields); end=offset+count*stride
    if n!=end+sum(k*p[0] for _,k,p in rows[1:]):
        raise ValueError('binary section does not match declared size')
    sizes={k:p[0] for k,_,p in rows[1:]}
    camera={}
    with source.open('rb') as f:
        f.seek(end)
        for name,k,p in rows[1:]:
            block=f.read(k*p[0])
            if name=='image_size' and sizes[name]==4:
                w,h=np.frombuffer(block,'<u4').tolist()
                if 0<w<=20000 and 0<h<=20000:camera['sourceImagePixels']=[w,h]
            if name=='intrinsic' and sizes[name]==4:
                mat=np.frombuffer(block,'<f4').reshape(3,3)
                if np.isfinite(mat).all() and 0<mat[0,0]<=1e6 and 0<mat[1,1]<=1e6:
                    camera['sourceIntrinsicApproximation']=mat.tolist()
    if opencv and any(p.startswith('f_rest_') for p in fields):
        raise ValueError('OpenCV export supports only DC color (no higher-order SH rotation)')
    if count>max_points and not subsample:
        raise ValueError('too many Gaussians; explicit --subsample needed')
    start=np.memmap(source,dtype='<f4',mode='r',offset=offset,shape=(count,len(fields)))
    idx={f:i for i,f in enumerate(fields)}
    clamped=0
    for i in range(0,count,100000):
        a=start[i:i+100000]
        if np.isnan(a).any() or any(np.isinf(a[:,j]).any() for j in range(a.shape[1]) if j!=idx['opacity']):
            raise ValueError('invalid nonfinite Gaussian attributes')
        if np.max(np.abs(a[: , [idx[k] for k in ('x','y','z')]]))>1e5:
            raise ValueError('coordinate exceeds viewer bounds')
        if np.max(np.abs(a[: , [idx[k] for k in ('scale_0','scale_1','scale_2')]]))>25:
            raise ValueError('log scale exceeds viewer bounds')
        q=(a[:,[idx['rot_'+str(j)] for j in range(4)]]**2).sum(1)
        if np.any((q<=.01)|(q>=5)):
            raise ValueError('invalid quaternion norm')
    # Uniform deterministic selection; records remain in original order.
    rng=np.random.default_rng(5202)
    selection=np.sort(rng.choice(count,max_points,replace=False)) if count>max_points else None
    final=min(max_points,count)
    header=('ply\nformat binary_little_endian 1.0\nelement vertex '+str(final)+'\n'+
            ''.join('property float '+name+'\n' for name in fields)+'end_header\n').encode()
    with destination.open('xb') as w:
        w.write(header)
        for i in range(0,final,100000):
            j=min(i+100000,final)
            a=np.array(start[selection[i:j]] if selection is not None else start[i:j],copy=True,dtype='<f4')
            opacity=a[:,idx['opacity']]
            modify=np.abs(opacity)>16;clamped+=int(modify.sum())
            np.clip(opacity,-16,16,out=opacity)
            if opencv:
                # Active 180 degree rotation about x; same rigid transform for mean and quaternion.
                for k in ('y','z','ny','nz'):
                    if k in idx:a[:,idx[k]]*=-1
                ri=[idx['rot_'+str(k)] for k in range(4)]
                rw,rx,ry,rz=a[:,ri].T.copy()
                a[:,ri]=np.stack([-rx,rw,-rz,ry],axis=1)
            a.tofile(w)
    def sha(p):
        with p.open('rb') as f:return hashlib.file_digest(f,'sha256').hexdigest()
    return dict(inputGaussians=count,outputGaussians=final,coordinateConversion='180-degree X' if opencv else 'none',
                fixedWidthMetadataRemoved=[k for k,_,_ in rows[1:]],subsample='uniform-seed-5202' if selection is not None else None,
                opacityLogitsClamped=clamped,inputSHA256=sha(source),outputSHA256=sha(destination),
                outputBytes=destination.stat().st_size,nonCalibratedCameraMetadata=camera,scope='asset-format conversion only, no inference or training')

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('source',type=Path);p.add_argument('destination',type=Path)
    p.add_argument('--max-points',type=int,default=700000);p.add_argument('--subsample',action='store_true')
    p.add_argument('--opencv',action='store_true',help='rotate OpenCV z-forward, y-down DC-only assets into a Y-up viewer')
    a=p.parse_args()
    print(json.dumps(convert(a.source,a.destination,a.max_points,a.subsample,a.opencv),indent=2))
if __name__=='__main__':main()
