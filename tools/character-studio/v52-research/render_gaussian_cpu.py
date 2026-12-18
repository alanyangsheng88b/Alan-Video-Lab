"""Research-only, deterministic SH0 preview of OpenCV-coordinate binary PLY.
Project a 3-D Gaussian covariance via the perspective Jacobian. No renderer/model dependency.
Not calibrated novel-view quality and not an animation or reconstruction algorithm.
"""
import argparse,json, pathlib, subprocess, tempfile,time
import numpy as np
from PIL import Image
CPLUS=r'''
#include <algorithm>
#include <cmath>
#include <fstream>
#include <iostream>
#include <vector>
struct G {float u,v,r,s,a,b,c,opacity,red,green,blue;};
int main(int n,char** arg){
 const int W=std::stoi(arg[1]), H=std::stoi(arg[2]);
 std::vector<float> color(3*W*H,0),t(W*H,1);
 G g; while(std::cin.read(reinterpret_cast<char*>(&g),sizeof(g))){
  int x0=std::max(0,int(std::floor(g.u-g.r))),x1=std::min(W-1,int(std::ceil(g.u+g.r)));
  int y0=std::max(0,int(std::floor(g.v-g.s))),y1=std::min(H-1,int(std::ceil(g.v+g.s)));
  for(int y=y0;y<=y1;++y)for(int x=x0;x<=x1;++x){
   int i=y*W+x; if(t[i]<.002f)continue;
   float dx=x+.5f-g.u,dy=y+.5f-g.v,q=g.a*dx*dx+2*g.b*dx*dy+g.c*dy*dy;
   if(q>9.f)continue;
   float alpha=std::min(.995f,g.opacity*std::exp(-.5f*q)),w=t[i]*alpha;
   color[3*i]+=w*g.red;color[3*i+1]+=w*g.green;color[3*i+2]+=w*g.blue;t[i]*=(1-alpha);
  }
 }
 for(int i=0;i<W*H;++i)for(int c=0;c<3;++c)color[3*i+c]+=t[i]*(c==2?.11f:.075f);
 std::cout.write(reinterpret_cast<char*>(color.data()),color.size()*sizeof(float));
}
'''
def parse(path):
    tags=[]; count=0; vertex=False
    with path.open("rb") as f:
        if f.readline().strip()!=b"ply" or f.readline().strip()!=b"format binary_little_endian 1.0":
            raise ValueError("Only binary little-endian PLY")
        for _ in range(128):
            t=f.readline().decode("ascii").split()
            if t==["end_header"]:break
            if t[:1]==["element"]:
                vertex=t[1]=="vertex"
                if vertex:count=int(t[2])
            if vertex and t[:1]==["property"]:
                if t[1] not in ("float","float32"):raise ValueError("Nonfloat field")
                tags.append(t[-1])
        else:raise ValueError("Invalid or oversized header")
        need="x y z f_dc_0 f_dc_1 f_dc_2 opacity scale_0 scale_1 scale_2 rot_0 rot_1 rot_2 rot_3".split()
        if not 1<=count<=2000000 or len(tags)!=len(set(tags)) or not set(need)<=set(tags):raise ValueError("Missing SH0 columns or point budget")
        a=np.fromfile(f,dtype="<f4",count=count*len(tags)).reshape(count,len(tags))
    return np.column_stack([a[:,tags.index(k)] for k in need])
def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("ply",type=pathlib.Path);p.add_argument("metadata",type=pathlib.Path);p.add_argument("out",type=pathlib.Path)
    p.add_argument("--width",type=int,default=600);p.add_argument("--frames",type=int,default=25)
    p.add_argument("--target-depth",type=float,help="explicit positive approximate OpenCV target distance; default: targetDepth in the metadata")
    args=p.parse_args()
    if not 128<=args.width<=1440 or not 5<=args.frames<=90:p.error("width or frame count outside render budget")
    t0=time.monotonic()
    meta=json.loads(args.metadata.read_text()); mm=meta["nonCalibratedCameraMetadata"]
    w0,h0=mm["sourceImagePixels"]
    if not all(isinstance(x,int) and 0<x<=20000 for x in (w0,h0)):p.error("invalid source image dimensions")
    W=args.width; H=round(W*h0/w0)
    if not 64<=H<=1920 or W*H>3_000_000:p.error("image aspect would exceed the render budget")
    K=np.asarray(mm["sourceIntrinsicApproximation"],np.float32)
    if K.shape!=(3,3) or not np.all(np.isfinite(K)) or min(K[0,0],K[1,1])<=0:p.error("invalid camera intrinsics")
    K*=np.array([[W/w0],[H/h0],[1]],np.float32)
    f,g,cx,cy=K[0,0],K[1,1],K[0,2],K[1,2]
    d=args.target_depth if args.target_depth is not None else meta.get("targetDepth")
    if not isinstance(d,(int,float)) or not np.isfinite(d) or not .05<d<=10000:
        p.error("provide a positive --target-depth or an explicit targetDepth in the metadata (approximate, not calibrated)")
    x=parse(args.ply); cnt=len(x); x=x[np.all(np.isfinite(x),axis=1)]
    xyz=x[:,:3]; rgb=np.clip(.5+.28209479177387814*x[:,3:6],0,1)
    alpha=1/(1+np.exp(-np.clip(x[:,6],-20,20)))
    q=x[:,10:14]; q=q/np.maximum(np.linalg.norm(q,axis=1)[:,None],1.e-8)
    a,b,c,e=q.T
    R=np.stack([1-2*(c*c+e*e),2*(b*c-a*e),2*(b*e+a*c),2*(b*c+a*e),1-2*(b*b+e*e),2*(c*e-a*b),2*(b*e-a*c),2*(c*e+a*b),1-2*(b*b+c*c)],axis=1).reshape(-1,3,3)
    R*=np.exp(np.clip(x[:,7:10],-15,5))[:,None,:]
    cov=R@R.transpose(0,2,1); del R,x,q
    args.out.mkdir(parents=True,exist_ok=True)
    angles=(16*np.sin(np.linspace(0,2*np.pi,args.frames))).tolist()
    with tempfile.TemporaryDirectory(prefix="v52-splatrender-") as tmp:
        src=pathlib.Path(tmp,"r.cpp"); binary=pathlib.Path(tmp,"r");src.write_text(CPLUS)
        subprocess.run(["g++","-O3","-std=c++17",str(src),"-o",str(binary)],check=True)
        for i,deg in enumerate(angles):
            angle=np.deg2rad(deg)
            S,C=np.sin(angle),np.cos(angle)
            cam=np.array([d*S,0,d*(1-C)],np.float32)
            M=np.array([[C,0,S],[0,1,0],[-S,0,C]],np.float32)
            uv=(xyz-cam)@M.T
            inds=np.flatnonzero((uv[:,2]>.05)&(alpha>.003))
            inds=inds[np.argsort(uv[inds,2],kind="stable")]
            u,v,z=uv[inds].T;iz=1/z
            centreU=f*u*iz+cx;centreV=g*v*iz+cy
            J=np.zeros((len(inds),2,3),np.float32)
            J[:,0,0]=f*iz;J[:,0,2]=-f*u*iz*iz;J[:,1,1]=g*iz;J[:,1,2]=-g*v*iz*iz
            JM=J@M
            V=JM@cov[inds]@JM.transpose(0,2,1)
            A=V[:,0,0]+.25; B=V[:,0,1]; D=V[:,1,1]+.25
            det=np.maximum(A*D-B*B,.00001)
            r,s=3*np.sqrt(A),3*np.sqrt(D)
            good=(centreU+r>=0)&(centreV+s>=0)&(centreU-r<W)&(centreV-s<H)
            splats=np.column_stack([centreU,centreV,r,s,D/det,-B/det,A/det,alpha[inds],rgb[inds]])[good].astype("<f4")
            proc=subprocess.run([str(binary),str(W),str(H)],input=splats.tobytes(),capture_output=True,check=True)
            im=np.frombuffer(proc.stdout,dtype="<f4").reshape(H,W,3)
            Image.fromarray(np.rint(np.clip(im,0,1)*255).astype("uint8")).save(args.out/f"{i:03d}.png")
    (args.out/"cpu-render.json").write_text(json.dumps(dict(anglesDegrees=angles,resolution=[W,H],sourceGaussians=cnt,finiteGaussians=len(xyz),wallSeconds=time.monotonic()-t0,scope="original CPU SH0 front-to-back preview; no calibration, GPU, rig or rear truth"),indent=2))
if __name__=="__main__":main()
