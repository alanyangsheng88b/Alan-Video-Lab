"""Direct binary writer for pinned TRELLIS MLX output. No network or inference.

Use original TRELLIS exporter coordinate convention: +90deg around X for
positions AND orientations. W format and channels are preserved. No opacity
pruning, scaling normalization, color quantization or precision round-trip.
"""
from pathlib import Path
import hashlib
import math
import os
import tempfile
import time
import numpy as np
from trellis_ascii_to_binary import FIELDS, FORMAT, CAPS, LIMITS

def save_gaussians(gauss, dst, *, profile="desktop", max_output_bytes=64*1024**2, transform=True):
    started=time.monotonic()
    dst=Path(dst)
    if dst.exists() or dst.is_symlink():
        raise FileExistsError(dst)
    count=int(gauss.xyz_normalized.shape[0])
    count_cap, view_bytes=LIMITS[profile]
    if not 0<count<=count_cap:
        raise ValueError("model count exceeds target device budget, no records dropped")
    head="\n".join(("ply","format binary_little_endian 1.0",f"element vertex {count}",
                   *(f"property float {field}" for field in FIELDS),"end_header","")).encode("ascii")
    output_bytes=len(head)+count*FORMAT.size
    if output_bytes>min(view_bytes,max_output_bytes):
        raise ValueError("complete PLY exceeds output cap, no records dropped")
    xyz, feat=gauss.xyz,gauss.features_dc
    scale, quat=gauss.scaling,gauss.rotation
    opacity=gauss.opacity_raw; bias=float(gauss.opacity_bias)
    if tuple(xyz.shape)!=(count,3) or tuple(feat.shape)!=(count,1,3) or tuple(scale.shape)!=(count,3) or tuple(quat.shape)!=(count,4) or tuple(opacity.shape)!=(count,1) or not (0<bias<1):
        raise ValueError("invalid pinned TRELLIS tensor shapes/bias")
    bias_ln=np.float32(math.log(bias/(1-bias)))
    sha=hashlib.sha256(); lo=np.full(3,np.inf); hi=-lo.copy()
    tmp=None
    try:
        with tempfile.NamedTemporaryFile(dir=dst.parent,prefix=".alan-native-trellis-",delete=False) as f:
            tmp=Path(f.name)
            f.write(head); sha.update(head)
            for b in range(0,count,8192):
                e=min(b+8192,count)
                data=np.zeros((e-b,len(FIELDS)),dtype="<f4")
                xyz_b=np.asarray(xyz[b:e],dtype="f4")
                quat_b=np.asarray(quat[b:e],dtype="f4")
                if transform:
                    data[:,0]=xyz_b[:,0];data[:,1]=-xyz_b[:,2];data[:,2]=xyz_b[:,1]
                    w,x,y,z=quat_b.T
                    c=np.float32(math.sqrt(0.5))
                    data[:,13]=c*(w-x);data[:,14]=c*(w+x);data[:,15]=c*(y-z);data[:,16]=c*(y+z)
                else:
                    data[:,:3]=xyz_b;data[:,13:]=quat_b
                data[:,6:9]=np.asarray(feat[b:e,0,:],dtype="f4")
                data[:,9]=np.asarray(opacity[b:e,0],dtype="f4")+bias_ln
                lin_scale=np.asarray(scale[b:e],dtype="f4")
                if not np.all(lin_scale>0): raise ValueError("nonpositive Gaussian scale")
                data[:,10:13]=np.log(lin_scale)
                qn=np.sum(data[:,13:]**2,axis=1,dtype="f8")
                if not np.all(np.isfinite(data)) or np.any(np.abs(data)>CAPS) or np.any(qn<=.01) or np.any(qn>=5):
                    raise ValueError("Gaussian values out of V5.3 bounds")
                lo=np.minimum(lo,data[:,:3].min(axis=0));hi=np.maximum(hi,data[:,:3].max(axis=0))
                encoded=data.tobytes()
                sha.update(encoded);f.write(encoded)
            f.flush();os.fsync(f.fileno())
        os.link(tmp,dst)
    finally:
        if tmp is not None: tmp.unlink(missing_ok=True)
    return {"operation":"trellis-mlx-native-tensors-to-f32-le-v1","source_records":count,"output_records":count,
            "output_bytes":output_bytes,"output_sha256":sha.hexdigest(),"profile":profile,
            "wall_seconds":time.monotonic()-started,"lo":lo.tolist(),"hi":hi.tolist(),
            "source_position_frame":"TRELLIS model z+ (from upstream camera convention)",
            "rotation": "position +X90 and left-quaternion multiplication" if transform else "none",
            "suggested_axis":"y-" if transform else "z+",
            "channels":"float32 xyz, zero normals, SH0 dc, opacity logit, natural-log scale, wxyz quaternion"}
