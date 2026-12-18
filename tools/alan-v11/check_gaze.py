"""Blender: exercise actual curved optical field pairs, not legacy rigid aim."""
from pathlib import Path
from itertools import product
import json
import sys
import numpy as np

sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'alan-v9'))
from check_v9_eyes import parse, bvh, require, self_hit

def check(path):
    read,_=parse(path)
    count=0
    maximum_separation=0
    seal_samples=0
    maximum_lid_seal_error=0.
    for side in ['Left','Right']:
        tag='_'+side[0]
        optical=[read('Alan_'+k+tag) for k in ('Iris','IrisRing','Pupil')]
        optical+=[read('Alan_Pupil'+tag,j) for j in [1,2]]
        offset=np.cumsum([0]+[len(v) for v,_,_ in optical])
        f=np.concatenate([tri+offset[j] for j,(_,tri,_) in enumerate(optical)])
        white=bvh(*read('Alan_EyeSclera'+tag)[:2])
        fields=['eyeLook'+k+side for k in ('In','Out','Up','Down')]
        poses=[]
        for horiz,vert in product((0.,1.,-1.,.5,-.5),repeat=2):
            masks=[max(0.,v) for v in (-horiz,horiz,vert,-vert)]
            parts=[]
            for v,tri,delta in optical:
                moved=v+sum(delta[key]*w for key,w in zip(fields,masks))
                require(not self_hit(bvh(moved,tri),tri),'Self intersecting pupil')
                parts.append(moved)
            for i,j in [(2,0),(0,1)]:
                gap=float(np.max(abs(parts[i][-96:]-parts[j][:96])))
                maximum_separation=max(maximum_separation,gap)
                require(gap<=1.e-7,'Broken iris seam')
            tree=bvh(np.concatenate(parts),f)
            require(not tree.overlap(white),f'{side} {horiz},{vert} hits sclera')
            poses.append((horiz,vert,tree))
        strips=[('Alan_'+k+tag,read('Alan_'+k+tag)) for k in ('LidUpper','LidLower','LashUpper','LashLower')]
        for close,amount,lift in product((0.,.35,.70,1.),(-1.,-.5,0.,.5,1.),(0.,.5,1.)):
            weights={'eyeBlink'+side:close,'eyeWide'+side:max(0.,amount)*(1.-close),
                     'eyeSquint'+side:max(0.,-amount)*(1.-close),'cheekSquint'+side:lift}
            edges={}
            shells={}
            for name,(v,tri,shapes) in strips:
                moved=v+sum(shapes[k]*w for k,w in weights.items())
                # The first row is the authored eyelid/lash margin. Test the
                # seal independently of curved iris/lid collision checks.
                rows=27 if 'Lid' in name else 5
                require(len(moved)%rows==0,'invalid eyelid strip topology')
                edges[name]=moved[:len(moved)//rows]
                tissue=bvh(moved,tri)
                shells[name]=tissue
                require(not tissue.overlap(white),f'{name} crosses sclera: {close},{amount},{lift}')
                require(not self_hit(tissue,tri),f'{name} self-intersection: {close},{amount},{lift}')
                for h,t,tree in poses:
                    require(not tree.overlap(tissue),f'Optical clash: {name} {close},{amount},{lift} x {h},{t}')
            for part in ('Upper','Lower'):
                require(not shells['Alan_Lid'+part+tag].overlap(shells['Alan_Lash'+part+tag]),
                        f'{side} {part} lash crosses lid: {close},{amount},{lift}')
            for part in ('Lid','Lash'):
                upper=edges['Alan_'+part+'Upper'+tag]
                lower=edges['Alan_'+part+'Lower'+tag]
                require(upper.shape==lower.shape,'unequal '+part+' margins')
                require(np.min(upper[:,1]-lower[:,1])>=-1.e-7,
                        f'{side} crossed {part} margins: {close},{amount},{lift}')
                if close==1.:
                    gap=float(np.max(abs(upper-lower)))
                    require(gap<=1.e-7,f'{side} open {part} seal: {gap} m')
                    maximum_lid_seal_error=max(maximum_lid_seal_error,gap)
                    seal_samples+=1
            count+=len(poses)
    return dict(lidGazePairs=count,maxSeamErrorMetres=maximum_separation,
                closedLidAndLashSamples=seal_samples,maxLidSealErrorMetres=maximum_lid_seal_error)


if __name__=='__main__':
    print(json.dumps(check(sys.argv[sys.argv.index('--')+1])))
