#!/usr/bin/env python3
"""Offline CPU TripoSR adapter. Coordinates: glTF Y-up, +Z camera, image-right +X."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import resource
import sys
from time import perf_counter

START = perf_counter()
BASE = Path(__file__).resolve().parents[1]
WEIGHTS = Path(os.environ.get("ALAN_TRIPOSR_WEIGHTS", BASE/"model.ckpt"))
WEIGHT_SHA = "429e2c6b22a0923967459de24d67f05962b235f79cde6b032aa7ed2ffcd970ee"
SOURCE = "107cefdc244c39106fa830359024f6a2f1c78871"
REVISION = "5b521936b01fbe1890f6f9baed0254ab6351c04a"
QUALITY = {"standard": (96, 512), "high": (144, 1024), "ultra": (192, 1536)}
THREADS = min(4, max(1, int(os.environ.get("OMP_NUM_THREADS", "4"))))
os.environ.update(OMP_NUM_THREADS=str(THREADS), OPENBLAS_NUM_THREADS="1",
                  MKL_NUM_THREADS=str(THREADS), HF_HUB_OFFLINE="1",
                  TRANSFORMERS_OFFLINE="1", HF_HUB_DISABLE_TELEMETRY="1")
sys.dont_write_bytecode = True
sys.path.insert(0, str(BASE/"runtime"))
from prepare_source import tree_sha

def digest(path):
    with path.open("rb") as f:
        return hashlib.file_digest(f, "sha256").hexdigest()

def verify():
    for p, expected in [
        (BASE/"config.yaml", "74ca708ce086bf68e97709ea6b3d91f14717921c04691e84043f0eb8fcc68e62"),
        (BASE/"dino.json", "b87c0270b97db085fd82cf114a761fd0f62ae7914fbd407c752a2260646b689c"),
        (WEIGHTS, WEIGHT_SHA),
    ]:
        if not p.is_file() or digest(p) != expected:
            raise RuntimeError("Missing or unverified model component: "+p.name)
    if tree_sha(BASE/"runtime") != "5b079b40fc1c398977a007d928d1951944f69fdda1a4678e5585d31324ee89d5":
        raise RuntimeError("TripoSR runtime integrity failure")

def load():
    verify()
    import onnxruntime
    if digest(BASE/"u2netp.onnx")!="309c8469258dda742793dce0ebea8e6dd393174f89934733ecc8b14c76f4ddd8":
        raise ValueError("Invalid foreground segmentation model")
    global np, torch, Image, ImageOps, ndi, trimesh, xatlas, marching_cubes
    import numpy as np
    import torch
    import trimesh
    import xatlas
    from PIL import Image, ImageOps
    from scipy import ndimage as ndi
    from skimage.measure import marching_cubes
    from omegaconf import OmegaConf
    from tsr.system import TSR
    torch.set_num_threads(THREADS)
    torch.set_num_interop_threads(1)
    cfg=OmegaConf.load(BASE/"config.yaml")
    OmegaConf.resolve(cfg)
    cfg.image_tokenizer.pretrained_model_name_or_path=str(BASE/"dino.json")
    # Keep the 419M parameters memory-mapped; never load unverified pickle globals.
    state=torch.load(WEIGHTS,map_location="cpu",weights_only=True,mmap=True)
    with torch.device("meta"):
        model=TSR(cfg)
    model.load_state_dict(state,strict=True,assign=True)
    # Upstream's two non-persistent image normalization buffers are not in the checkpoint.
    model.image_tokenizer.image_mean = torch.tensor([.485,.456,.406]).reshape(1,1,3,1,1)
    model.image_tokenizer.image_std = torch.tensor([.229,.224,.225]).reshape(1,1,3,1,1)
    if any(x.is_meta for x in (*model.parameters(),*model.buffers())):
        raise RuntimeError("Unmaterialized model parameters")
    model.renderer.set_chunk_size(16384)
    return model.eval()

def prepare(p, *, with_alpha=False, occupancy=.85):
    """Preserve the inferred foreground matte for depth-aware source re-projection."""
    if not .65 <= occupancy <= .95:
        raise ValueError("Foreground ratio must be between .65 and .95")
    with Image.open(p) as im:
        if im.width*im.height>20_000_000:
            raise ValueError("Image exceeds 20 megapixels")
        im=ImageOps.exif_transpose(im).convert("RGBA")
    im.thumbnail((2048,2048), Image.Resampling.LANCZOS)
    alpha=np.asarray(im.getchannel("A"))
    if alpha.min() < 128:
        method="input-alpha"
    else:
        rgb=np.asarray(im)[:,:,:3].astype(np.float32)
        border=np.vstack([rgb[0,:],rgb[-1,:],rgb[:,0],rgb[:,-1]])
        bg=np.median(border,axis=0)
        bg_distance=np.linalg.norm(border-bg,axis=1)
        if np.mean(bg_distance<28)<.85:
            import onnxruntime as ort
            model_path=BASE/"u2netp.onnx"
            if digest(model_path)!="309c8469258dda742793dce0ebea8e6dd393174f89934733ecc8b14c76f4ddd8":
                raise ValueError("Invalid foreground segmentation model")
            so=ort.SessionOptions()
            so.intra_op_num_threads=THREADS
            so.inter_op_num_threads=1
            session=ort.InferenceSession(str(model_path),sess_options=so,providers=["CPUExecutionProvider"])
            small=np.asarray(im.convert("RGB").resize((320,320),Image.Resampling.LANCZOS),dtype=np.float32)
            small=small/max(float(small.max()),1.)
            normal=(small-np.array([.485,.456,.406],np.float32))/np.array([.229,.224,.225],np.float32)
            score=session.run(None,{session.get_inputs()[0].name:normal.transpose(2,0,1)[None]})[0][0,0]
            scale=float(np.ptp(score))
            if scale < .15: raise ValueError("No reliable subject; supply an alpha cutout")
            alpha=Image.fromarray(np.uint8(np.clip((score-score.min())/scale,0,1)*255))
            alpha=np.asarray(alpha.resize(im.size,Image.Resampling.LANCZOS))
            method="u2netp-onnx-cpu"
        else:
            mask=np.linalg.norm(rgb-bg,axis=2) < 31
            seeds=np.zeros_like(mask)
            seeds[[0,-1],:]=True
            seeds[:,[0,-1]]=True
            alpha=np.uint8(~ndi.binary_propagation(seeds & mask,mask=mask))*255
            method="border-connected-flat-background"
        im.putalpha(Image.fromarray(alpha))
    yy,xx=np.nonzero(alpha>=64)
    if len(xx)<100 or len(xx)<alpha.size*.002:
        raise ValueError("No usable foreground")
    crop=im.crop((int(xx.min()),int(yy.min()),int(xx.max())+1,int(yy.max())+1))
    size=round(max(crop.size)/occupancy)
    canvas=Image.new("RGB",(size,size),(127,127,127))
    offset=((size-crop.width)//2,(size-crop.height)//2)
    canvas.paste(crop,offset,crop)
    if with_alpha:
        mask=Image.new("L",canvas.size,0)
        mask.paste(crop.getchannel("A"),offset)
        return canvas,method,mask
    return canvas,method

def extract(model,code,res,threshold=25.):
    if not 10. <= threshold <= 60.:
        raise ValueError("Unsupported density threshold")
    # Evaluate the actual learned density field, bounded temporaries in contiguous slabs.
    radius=float(model.renderer.cfg.radius)
    axis=torch.linspace(-radius,radius,res)
    field=np.empty((res,res,res),dtype=np.float32)
    for lo in range(0,res,4):
        points=torch.stack(torch.meshgrid(axis[lo:lo+4],axis,axis,indexing="ij"),dim=-1)
        density=model.renderer.query_triplane(model.decoder,points,code)["density_act"]
        field[lo:lo+4]=density[...,0].numpy()
    if not np.isfinite(field).all() or not field.min()<threshold<field.max():
        raise ValueError("Model has no finite extractable isosurface")
    xyz,faces,_,_=marching_cubes(field,level=threshold,allow_degenerate=False)
    mesh=trimesh.Trimesh(vertices=xyz*(2*radius/(res-1))-radius,faces=faces,process=False)
    if mesh.volume<0:
        mesh.invert()
    return mesh

def rasterize(vertices,indices,uv,size):
    # Headless barycentric position bake at UV pixel centers. No OpenGL or vertex-color proxy.
    pixel=uv[indices]*size-.5
    left=np.maximum(np.ceil(pixel.min(axis=1)).astype(int),0)
    right=np.minimum(np.floor(pixel.max(axis=1)).astype(int),size-1)
    width=np.maximum(0,right-left+1)
    counts=width[:,0]*width[:,1]
    raster=np.full((size,size,3),np.nan,dtype=np.float32)
    ends=np.cumsum(counts)
    lo=0
    while lo<len(indices):
        hi=max(lo+1,np.searchsorted(ends,(int(ends[lo-1]) if lo else 0)+100000,side="right"))
        fi=np.repeat(np.arange(lo,hi),counts[lo:hi])
        lo=hi
        if not len(fi): continue
        local=np.arange(len(fi))-(ends[fi]-counts[fi]-(ends[fi[0]]-counts[fi[0]]))
        x=left[fi,0]+local%width[fi,0]
        y=left[fi,1]+local//width[fi,0]
        a,b,c=pixel[fi].transpose(1,0,2)
        b,c,p=b-a,c-a,np.column_stack([x,y])-a
        cross=lambda u,v:u[:,0]*v[:,1]-u[:,1]*v[:,0]
        d=cross(b,c)
        with np.errstate(divide="ignore",invalid="ignore"):
            u,v=cross(p,c)/d,cross(b,p)/d
            w=1.-u-v
            keep=(u>=-1.e-5)&(v>=-1.e-5)&(w>=-1.e-5)
        pts=vertices[indices[fi[keep]]]
        raster[y[keep],x[keep]]=np.einsum("ij,ijk->ik",np.column_stack([w[keep],u[keep],v[keep]]),pts)
    return raster

def bake(model,code,mesh,size):
    atlas=xatlas.Atlas()
    atlas.add_mesh(mesh.vertices.astype(np.float32),mesh.faces.astype(np.uint32))
    pack=xatlas.PackOptions()
    pack.resolution=size
    pack.padding=max(2,size//256)
    pack.bilinear=True
    atlas.generate(pack_options=pack)
    mapping,faces,uv=atlas[0]
    xyz=mesh.vertices[mapping].astype(np.float32)
    raster=rasterize(xyz,faces,uv,size)
    valid=np.isfinite(raster).all(axis=2)
    if np.count_nonzero(valid)<.01*valid.size: raise ValueError("Insufficient UV coverage")
    rgb=np.zeros((size,size,3),dtype=np.uint8)
    # Avoid materializing all 4K texels as positions and retaining several
    # decoder outputs per texel until concatenation. Keep chunks aligned to
    # the original neural query implementation and do not upscale a small bake.
    block=262144
    surface=np.flatnonzero(valid)
    for start in range(0,len(surface),block):
        idx=surface[start:start+block]
        positions=torch.from_numpy(raster.reshape(-1,3)[idx])
        color=model.renderer.query_triplane(model.decoder,positions,code)["color"]
        rgb.reshape(-1,3)[idx]=np.rint(color.numpy().clip(0,1)*255).astype(np.uint8)
    del surface,raster
    nearest=ndi.distance_transform_edt(~valid,return_distances=False,return_indices=True)
    rgb=rgb[tuple(nearest)]
    texture=Image.fromarray(rgb[::-1].copy())
    pbr=trimesh.visual.material.PBRMaterial(name="TripoSR_neural_basecolor",
        baseColorTexture=texture, metallicFactor=0., roughnessFactor=.86, doubleSided=True)
    vis=trimesh.visual.TextureVisuals(uv=uv,material=pbr)
    # Camera at native +X; native world +Z up and +Y image-right.
    obj=trimesh.Trimesh(vertices=xyz[:,[1,2,0]],faces=faces,
        vertex_normals=mesh.vertex_normals[mapping][:,[1,2,0]],visual=vis,process=False)
    return obj,texture,int(valid.sum())

def emit(stage,**fields):
    print(json.dumps({"stage":stage,**fields},separators=(",",":")),flush=True)

GRIDS=(96,144,192,256,320)
TEXTURES=(512,1024,1536,2048,4096)

def run(model,inp,out,quality,*,grid=None,texture_size=None,threshold=25.,occupancy=.85,prepared=None):
    """Offline budgets. Optional prepared tuple is scoped to a single, verified image."""
    res,size=QUALITY[quality] if quality!="offline-control" else (None,None)
    res=grid if grid is not None else res
    size=texture_size if texture_size is not None else size
    if res not in GRIDS or size not in TEXTURES:
        raise ValueError("Unsupported sampling budget")
    if not 10 <= threshold <= 60 or not .65 <= occupancy <= .95:
        raise ValueError("Invalid threshold or foreground occupancy")
    if prepared is not None and (prepared["sha256"]!=digest(inp) or prepared["occupancy"]!=occupancy):
        raise ValueError("Scene code does not match this input")
    t0=perf_counter()
    emit("segmentation")
    if prepared is None:
        image,seg=prepare(inp,occupancy=occupancy)
    else:
        seg=prepared["method"]
    t1=perf_counter()
    with torch.inference_mode():
        if prepared is None:
            emit("inference")
            code=model([image],device="cpu")[0]
        else:
            code=prepared["code"]
        t2=perf_counter()
        emit("meshing")
        mesh=extract(model,code,res,threshold)
        t3=perf_counter()
        emit("texture")
        obj,texture,coverage=bake(model,code,mesh,size)
        t4=perf_counter()
        emit("export")
        glb=obj.export(file_type="glb",include_normals=True)
        out.write_bytes(glb)
    t5=perf_counter()
    receipt={"provider":"TripoSR-CPU","checkpoint":WEIGHT_SHA,"weightRevision":REVISION,
        "sourceCommit":SOURCE,"inputSha256":digest(inp),"glbSha256":digest(out),
        "imageConditioning":seg,"inputPose":"single-image (unseen surfaces inferred)",
        "quality":quality,"densityThreshold":threshold,"foregroundRatio":occupancy,
        "encoderSize":int(model.cfg.cond_image_size),"sharedLatent":prepared is not None,"grid":res,"textureSize":size,
        "coverageTexels":coverage,"textureRgbSha256":hashlib.sha256(texture.tobytes()).hexdigest(),
        "faces":len(mesh.faces),"verticesBeforeUV":len(mesh.vertices),"vertices":len(obj.vertices),
        "watertightBeforeUV":bool(mesh.is_watertight),"bounds":obj.bounds.tolist(),
        "area":float(mesh.area),"bytes":len(glb),"rigged":False,"threads":THREADS,
        "rssPeakKiB":resource.getrusage(resource.RUSAGE_SELF).ru_maxrss,
        "seconds":{"preprocess":t1-t0,"neuralForward":t2-t1,"densityAndMesh":t3-t2,
          "uvAndNeuralBake":t4-t3,"glbExport":t5-t4,"imageTotal":t5-t0}}
    return receipt

def main():
    p=argparse.ArgumentParser()
    p.add_argument("--input",type=Path)
    p.add_argument("--output",type=Path)
    p.add_argument("--probe",action="store_true")
    p.add_argument("--quality",choices=QUALITY,default="standard")
    p.add_argument("--receipt",type=Path)
    p.add_argument("--grid",type=int,choices=GRIDS,help="offline extraction override")
    p.add_argument("--texture",type=int,choices=TEXTURES,help="offline neural bake override")
    p.add_argument("--threshold",type=float,default=25.)
    p.add_argument("--occupancy",type=float,default=.85)
    a=p.parse_args()
    if not a.probe and (not a.input or not a.output): p.error("need --input and --output")
    if not 10 <= a.threshold <= 60 or not .65 <= a.occupancy <= .95:
        p.error("Invalid threshold (10 to 60) or occupancy (.65 to .95)")
    model=load()
    loaded=perf_counter()-START
    if a.probe:
        emit("ready",params=sum(p.numel() for p in model.parameters()),sha256=WEIGHT_SHA)
        return
    r=run(model,a.input,a.output,a.quality,grid=a.grid,texture_size=a.texture,
          threshold=a.threshold,occupancy=a.occupancy)
    r["seconds"]["startupAndWeights"]=loaded
    if a.receipt: a.receipt.write_text(json.dumps(r,indent=2)+"\n")
    emit("export",**r)

if __name__=="__main__":
    main()

