#!/usr/bin/env python3
"""Experimental visible-only source-color correction for this provider's static GLB.

No neural inference, geometry change, or face identification is performed here.
The original mesh/texture must be retained alongside this derivative.
"""
import argparse
import hashlib
import io
import json
import struct
from pathlib import Path
from time import perf_counter

import numpy as np
from PIL import Image, ImageOps
from scipy import ndimage as ndi
import triposr_cpu as provider

provider.Image=Image
provider.ImageOps=ImageOps
provider.np=np
provider.ndi=ndi


def parse_raw(data):
    if data[:4]!=b"glTF" or struct.unpack_from("<II", data, 4)!=(2,len(data)):
        raise ValueError("Not a complete GLB")
    n,k=struct.unpack_from("<I4s",data,12)
    if k!=b"JSON": raise ValueError("No metadata")
    doc=json.loads(data[20:20+n])
    chunk=data[28+n:]
    if data[24+n:28+n]!=b"BIN\0" or len(doc["buffers"])!=1:
        raise ValueError("Expected one embedded BIN")
    views=doc["bufferViews"]
    if len(doc["meshes"])!=1 or len(doc["images"])!=1 or doc.get("skins") or doc.get("animations"):
        raise ValueError("Expected one raw unrigged TripoSR mesh and one PNG")
    mesh=doc["meshes"][0]["primitives"][0]
    def accessor(i,n,dt):
        a=doc["accessors"][i]
        v=views[a["bufferView"]]
        b=np.frombuffer(chunk,dtype=dt,offset=v["byteOffset"]+a.get("byteOffset",0),count=a["count"]*n)
        return b.reshape(-1,n)
    attrs=mesh["attributes"]
    indices=accessor(mesh["indices"],1,"<u4").reshape(-1,3)
    coords=accessor(attrs["POSITION"],3,"<f4")
    uv=accessor(attrs["TEXCOORD_0"],2,"<f4")
    normals=accessor(attrs["NORMAL"],3,"<f4")
    img=views[doc["images"][0]["bufferView"]]
    texture=Image.open(io.BytesIO(chunk[img["byteOffset"]:img["byteOffset"]+img["byteLength"]])).convert("RGB")
    return doc,chunk,indices,coords,uv,normals,texture


def replace_png(doc,chunk,texture):
    png=io.BytesIO()
    texture.save(png,format="PNG")
    replacement=png.getvalue()
    raw_len=len(replacement)
    replacement+=b"\0"*(-len(replacement)%4)
    img=doc["bufferViews"][doc["images"][0]["bufferView"]]
    start=img["byteOffset"]
    stop=start+img["byteLength"]
    stop+=-stop%4
    for v in doc["bufferViews"]:
        if v["byteOffset"]>=stop: v["byteOffset"]+=len(replacement)-(stop-start)
    img["byteLength"]=raw_len
    result=chunk[:start]+replacement+chunk[stop:]
    doc["buffers"][0]["byteLength"]=len(result)
    doc["materials"][0]["name"]="TripoSR_visible_reprojection_experimental"
    metadata=json.dumps(doc,separators=(",",":")).encode("utf-8")
    metadata+=b" "*(-len(metadata)%4)
    return (struct.pack("<4sIII4s",b"glTF",2,28+len(metadata)+len(result),len(metadata),b"JSON")+metadata+
            struct.pack("<I4s",len(result),b"BIN\0")+result)


def project(v,camera):
    sx,sy,cx,cy=camera
    return np.column_stack((v[:,0]*sx+cx,cy-v[:,1]*sy))


def zbuffer(v,faces,camera,n):
    # Orthographic projection, camera at +Z. Resolve collisions by nearest surface.
    px=project(v,camera)*n-.5
    screen=px[faces]
    low=np.maximum(np.ceil(screen.min(axis=1)).astype(int),0)
    high=np.minimum(np.floor(screen.max(axis=1)).astype(int),n-1)
    extent=np.maximum(high-low+1,0)
    pixels=extent[:,0]*extent[:,1]
    end=np.cumsum(pixels)
    out=np.full((n,n),-np.inf,dtype=np.float32)
    i=0
    while i<len(faces):
        offset=int(end[i-1]) if i else 0
        j=max(i+1,np.searchsorted(end,offset+150000,side="right"))
        ids=np.repeat(np.arange(i,j),pixels[i:j])
        i=j
        if len(ids)==0: continue
        q=np.arange(len(ids))-(end[ids]-pixels[ids]-offset)
        x=low[ids,0]+q%extent[ids,0]
        y=low[ids,1]+q//extent[ids,0]
        a,b,c=screen[ids].transpose(1,0,2)
        b,c,p=b-a,c-a,np.column_stack((x,y))-a
        cross=lambda s,t:s[:,0]*t[:,1]-s[:,1]*t[:,0]
        d=cross(b,c)
        with np.errstate(divide="ignore",invalid="ignore"):
            u,w=cross(p,c)/d,cross(b,p)/d
            l=1.-u-w
            ok=(u>=-1.e-6)&(w>=-1.e-6)&(l>=-1.e-6)
        z=(v[faces[ids[ok]],2]*np.column_stack((l[ok],u[ok],w[ok]))).sum(axis=1)
        np.maximum.at(out,(y[ok],x[ok]),z)
    return out


def fit(v,faces,foreground):
    h=foreground.shape[0]
    y,x=np.nonzero(foreground)
    xmin,ymin=v[:,:2].min(axis=0)
    xmax,ymax=v[:,:2].max(axis=0)
    scale=(y.max()-y.min()+1)/(h*(ymax-ymin))
    camera=np.array([scale,scale,(x.max()+x.min()+1)/(2*h)-scale*(xmax+xmin)/2,
                     (y.max()+y.min()+1)/(2*h)+scale*(ymax+ymin)/2])
    truth=np.asarray(Image.fromarray(foreground).resize((128,128),Image.Resampling.NEAREST))
    def iou(c):
        silhouette=np.isfinite(zbuffer(v,faces,c,128))
        return float(np.count_nonzero(truth & silhouette)/np.count_nonzero(truth | silhouette))
    baseline=best=iou(camera)
    for step in (.025,.012,.006,.003):
        for axis in [2,3,0,1]:
            start=camera.copy()
            for sign in [-1,1]:
                candidate=start.copy()
                candidate[axis]+=sign*step
                if abs(candidate[0]/candidate[1]-1.)>.10: continue
                score=iou(candidate)
                if score>best: best,camera=score,candidate
    return camera,baseline,best


def bake(inp,raw,receipt,output):
    start=perf_counter()
    prev=json.loads(receipt.read_text())
    if (prev["provider"]!="TripoSR-CPU" or prev["glbSha256"]!=provider.digest(raw)
        or prev["inputSha256"]!=provider.digest(inp)):
        raise ValueError("Input or mesh provenance mismatch")
    im,method=provider.prepare(inp)
    if method!=prev["imageConditioning"]: raise ValueError("Conditioning mismatch")
    src=np.asarray(im,dtype=np.float32)
    mask=ndi.binary_closing(np.max(np.abs(src-127),axis=2)>8,iterations=2)
    mask=ndi.binary_opening(mask,iterations=1)
    doc,chunk,faces,v,uv,normals,texture=parse_raw(raw.read_bytes())
    c,initial,best=fit(v,faces,mask)
    if best < .55: raise ValueError("Insufficient image-to-mesh overlap; raw retained")
    h=src.shape[0]
    depth_size=768
    depth=zbuffer(v,faces,c,depth_size)
    size=1024
    rawrgb=np.array(texture.resize((size,size),Image.Resampling.BILINEAR),dtype=np.float32)
    coords=provider.rasterize(v,faces,uv,size)
    valid=np.isfinite(coords).all(axis=2)
    pts=coords[valid]
    xy=project(pts,c)
    pixel=np.floor(xy*depth_size).astype(int).clip(0,depth_size-1)
    d=depth[pixel[:,1],pixel[:,0]]-pts[:,2]
    weights=provider.rasterize(normals,faces,uv,size)[valid,2]
    # Never project through the first visible surface. Fade to raw field on silhouettes.
    confidence=np.clip((weights-.08)/.45,0.,1.)*np.clip(1.-np.abs(d)/.006,0.,1.)
    xy=(xy*h-.5).T[::-1]
    confidence*=np.clip(ndi.map_coordinates(ndi.distance_transform_edt(mask),xy,order=1)/4.,0.,1.)
    color=np.column_stack([ndi.map_coordinates(src[:,:,k],xy,order=1) for k in range(3)])
    alpha=np.minimum(1.,confidence*1.40)[:,None]
    rawrgb[valid]=rawrgb[valid]*(1.-alpha)+color*alpha
    nearest=ndi.distance_transform_edt(~valid,return_distances=False,return_indices=True)
    derivative=Image.fromarray(np.uint8(np.rint(rawrgb[tuple(nearest)]).clip(0,255)))
    rendered=replace_png(doc,chunk,derivative)
    check=parse_raw(rendered)
    if not all(np.array_equal(a,b) for a,b in zip((faces,v,uv,normals),check[2:6])):
        raise RuntimeError("Unexpected geometric change")
    output.write_bytes(rendered)
    return {"provider":"TripoSR-CPU + visible reference texture projection","rawGLB":prev["glbSha256"],
            "inputSha256":prev["inputSha256"],"glbSha256":provider.digest(output),
            "cameraFit":"orthographic silhouette, fixed +Z view","camera":c.tolist(),
            "silhouetteFitIoU128":{"initial":initial,"fitted":best},
            "inputConditioning":method,"textureSize":size,"visibleTexels":int(np.sum(alpha>.05)),
            "validTexels":int(valid.sum()),"seconds":perf_counter()-start,
            "faces":len(faces),"rigged":False,"geometryAndUVUnchanged":True,
            "limitations":"Front reference baked on visible texels only; no learned geometry improvement. Back, depth and occlusions remain inferred. Silhouette fitting IoU is NOT identity or a held-out quality score."}

if __name__=="__main__":
    p=argparse.ArgumentParser()
    for arg in ("input","raw","receipt","output"): p.add_argument("--"+arg,type=Path,required=True)
    args=p.parse_args()
    if args.output.exists() or args.output.with_suffix(".json").exists(): raise FileExistsError("Select a new output")
    result=bake(args.input,args.raw,args.receipt,args.output)
    args.output.with_suffix(".json").write_text(json.dumps(result,indent=2)+"\n")
    print(json.dumps(result))

