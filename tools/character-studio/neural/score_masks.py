#!/usr/bin/env python3
"""Report transparent-render silhouette overlap without choosing a favorable view."""
import argparse,json
from PIL import Image
import numpy as np
from scipy.ndimage import distance_transform_edt,binary_erosion
p=argparse.ArgumentParser()
p.add_argument('--source',required=True,help='authored binary mask PNG')
p.add_argument('--render',required=True,help='actual transparent candidate render PNG')
p.add_argument('--alignment',choices=['fixed','upright-bbox'],default='fixed')
p.add_argument('--pose',choices=['matched','mismatch','unknown'],default='unknown')
p.add_argument('--threshold',type=int,default=128)
p.add_argument('--out')
o=p.parse_args()
if not 1<=o.threshold<=255:raise SystemExit('threshold must be 1..255')
source=Image.open(o.source).convert('L');im=Image.open(o.render)
if 'A' not in im.getbands():raise SystemExit('alpha required; opaque beauty renders are not masks')
render=im.getchannel('A')
def binary(m):return np.asarray(m)>=o.threshold
def box(v):
    y,x=np.where(v)
    if not 128<len(x)<v.size*.97:raise SystemExit('empty/opaque/noncomparable mask')
    return [int(x.min()),int(y.min()),int(x.max()+1),int(y.max()+1)]
s,r=binary(source),binary(render)
sb,rb=box(s),box(r)
w,h=source.size
if o.alignment=='fixed':
    if source.size!=render.size:raise SystemExit('fixed mode requires equal canvas dimensions')
    shift=[0,0];scale=1
else:
    scale=(sb[3]-sb[1])/(rb[3]-rb[1])
    if not .1<=scale<=10:raise SystemExit('unsafe/noncomparable scale')
    shift=[(sb[0]+sb[2])/2-scale*(rb[0]+rb[2])/2,sb[1]-scale*rb[1]]
    inv=(1/scale,0.,-shift[0]/scale,0.,1/scale,-shift[1]/scale)
    r=binary(render.transform((w,h),Image.Transform.AFFINE,inv,Image.Resampling.NEAREST))
aligned=box(r)
i=int((s&r).sum());u=int((s|r).sum())
se=s&~binary_erosion(s);re=r&~binary_erosion(r)
bd=np.concatenate([distance_transform_edt(~re)[se],distance_transform_edt(~se)[re]])
out=json.dumps({'scope':'observed 2D outline only','alignment':o.alignment,'poseComparison':o.pose,
 'warning':('Full outline mixes pose and shape; not anatomy or identity.' if o.pose!='matched' else 'No identity or unseen geometry claim.'),
 'sourceBounds':sb,'renderInputBounds':rb,'comparedRenderBounds':aligned,'uniformScale':scale,'translationXY':shift,
 'sourcePixels':int(s.sum()),'renderPixels':int(r.sum()),'intersectionPixels':i,'unionPixels':u,
 'iou':round(i/u,5),'dice':round(2*i/int(s.sum()+r.sum()),5),'symmetricBoundaryMedianPx':round(float(np.median(bd)),3)},indent=2)+'\n'
if o.out:
    with open(o.out,'w') as f:f.write(out)
print(out,end='')
