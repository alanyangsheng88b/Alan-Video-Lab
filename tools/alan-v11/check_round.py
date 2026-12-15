"""Offline sagittal /ou/ guard, calibrated to the 1 m owner rig, not a likeness score."""
import argparse
import hashlib
import json
from pathlib import Path

import numpy as np
from author_face import ROOT, Model, classify, require, rim_indices


def profile(points, faces, levels):
    """Frontmost point on every horizontal slice, including non-vertex hits."""
    a=points[faces]
    b=np.roll(a,-1,axis=1)
    depths=[]
    for y in levels:
        hit=(a[:,:,1]<=y)!=(b[:,:,1]<=y)
        require(np.any(hit),'Missing silhouette cross-section')
        u=a[hit]; v=b[hit]
        mix=(y-u[:,1])/(v[:,1]-u[:,1])
        depths.append(np.max(u[:,2]+mix*(v[:,2]-u[:,2])))
    return np.asarray(depths)


def audit(source,digest):
    src=Path(source).resolve(strict=True)
    require(not src.is_relative_to(ROOT) and src.is_file() and src.stat().st_size<=20*1024*1024 and
            hashlib.sha256(src.read_bytes()).hexdigest()==digest,'Expected SHA-matched owner study')
    m=Model(src)
    body=m.g['meshes'][0]
    require(m.g['asset']['extras']['alanFaceStudy']==11,'Expected V11 actor')
    face,lining=[m.array(pr['attributes']['POSITION']) for pr in body['primitives']]
    triangles=m.array(body['primitives'][0]['indices']).reshape(-1,3)
    fields,inside=m.fields(body),m.fields(body,1)
    grid,upper,lower=rim_indices(face,lining,fields['viseme_aa'],inside['viseme_aa'])
    head,_=classify(face,triangles,fields)
    x,y,z=face.T
    mask=head&(abs(x)<.070)&(y>.620)&(y<.728)&(z>.048)
    tri=triangles[mask[triangles].all(1)]
    # The manual viseme and narration are different. Narration adds an
    # equal mouthPucker; the full voiced sample consumes the free jaw budget.
    for channel in ('viseme_ou','mouthPucker','viseme_mbp'):
        for bank,edge in ((upper,0),(lower,-1)):
            require(np.allclose(fields[channel][bank],inside[channel][grid[:,edge]],rtol=0,atol=1e-7),
                    'Oral lining detached')
    for auto in [0,1]:
        motion=fields['viseme_ou']+auto*fields['mouthPucker']
        for weight in np.linspace(0.,1.,21):
            pose=face+motion*weight+fields['viseme_mbp']*(1.-weight)
            gap=pose[upper,1]-pose[lower,1]
            require(gap.min()>=-1e-7 and abs(gap[16]-.0082*weight)<.0001,
                    'Rounded vowel lost central opening or lip contact')
    pose=face+fields['viseme_ou']+fields['mouthPucker']
    gap=pose[upper,1]-pose[lower,1]
    advance=(pose[[upper[16],lower[16]],2]-face[[upper[16],lower[16]],2])*1000
    # Millimetres on a 1 m authored rig, orthographic X-axis view. Sample
    # every half millimetre; second differences use a 2 mm step per side.
    def depths(start,stop):
        return 1000*profile(pose,tri,np.arange(start,stop+.25,.5)*.001)
    def roughness(start,stop):
        z=depths(start,stop)
        return float(np.abs(z[:-8]-2*z[4:-4]+z[8:]).max())
    chin=roughness(650,675)
    philtrum=roughness(692,713)
    notch=min(depths(677,682.5).max(),depths(691,697.5).max())-depths(682.5,690.5).min()
    metrics=dict(upperMm=float(advance[0]),lowerMm=float(advance[1]),gapMm=float(gap[16]*1000),
                 notchMm=float(notch),chinSecondDiffMm=chin,philtrumSecondDiffMm=philtrum)
    require(2<advance[1]<advance[0]<7 and 2<notch<8 and max(chin,philtrum)<2,
            'Check rounded lip profile: '+json.dumps(metrics))
    return metrics


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source')
    parser.add_argument('--sha256',required=True)
    args=parser.parse_args()
    print(json.dumps(audit(args.source,args.sha256)))
