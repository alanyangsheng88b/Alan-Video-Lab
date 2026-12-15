#!/usr/bin/env python3
"""Articulate an owner-approved V10 contour study, NEVER the open study.

Requires Python 3.10+, numpy, scipy. Output is a new local private file.
This is a procedural deformation rig, not a capture stream or scan.
Coordinates are metres, +X subject-left. No user assets are embedded here.
"""
import argparse
import hashlib
import json
import os
import sys
import subprocess
import tempfile
from pathlib import Path
import numpy as np

sys.dont_write_bytecode = True
ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0,str(ROOT/'tools'/'alan-v9'))
from sculpt_oral import Model, normals, rim_indices, unit, smooth
from sculpt_contours import require, classify, crosses

sys.path.insert(0,str(ROOT/'tools'/'alan-v10'))
from sculpt_mouth import surface_chart
from ocular_fit import seat_eyes

G = "mouthV9Grin"
O = "mouthV9Round"


def add_target(m,mesh,name,parts,with_normals=False):
    names=mesh.setdefault('extras',{}).setdefault('targetNames',[])
    require(name not in names and len(mesh['primitives'])==len(parts),'Target name/count conflict')
    for p,d in zip(mesh['primitives'],parts,strict=True):
        v=m.array(p['attributes']['POSITION'])
        require(v.shape==d.shape and np.max(abs(d))>1e-6,'Empty target '+name)
        slot={'POSITION':m.add(d,sparse=bool(len(v)>300 and np.count_nonzero(np.linalg.norm(d,axis=1))<len(v)*.74))}
        if with_normals:
            f=m.array(p['indices']).reshape(-1,3)
            n=m.array(p['attributes']['NORMAL'])
            target=unit(n+normals(v+d,f)-normals(v,f))
            slot['NORMAL']=m.add(target-n)
        p.setdefault('targets',[]).append(slot)
    names.append(name)
    mesh.setdefault('weights',[]).append(0.)


def write_relieved_rest(m,mesh,offset,index=0):
    """Carry the authored base shading into each animated tangent frame."""
    p=mesh['primitives'][index]
    a=p['attributes']
    v=m.array(a['POSITION'])
    n=m.array(a['NORMAL'])
    f=m.array(p['indices']).reshape(-1,3)
    nn=unit(n+normals(v+offset,f)-normals(v,f))
    for t in p.get('targets',[]):
        if 'NORMAL' not in t: continue
        pose=v+m.array(t['POSITION']); normal=n+m.array(t['NORMAL'])
        adjusted=unit(normal+normals(pose+offset,f)-normals(pose,f))
        m.write(t['NORMAL'],adjusted-nn)
    m.write(a['POSITION'],v+offset,True)
    m.write(a['NORMAL'],nn)


def iris(m,side):
    """Optical movement follows a fitted *curved* cornea, not a screen offset.

    Each annulus, pupil and both specular bumps share a single rest-centred
    surface. The normal deltas change with gaze even when a translation
    would look close from a frontal camera. Move the radial fibres in relief.
    """
    tag=side[0]
    parts=[m.mesh['Alan_'+key+'_'+tag] for key in ('Iris','IrisRing','Pupil')]
    sample=lambda s,j=0: m.array(s['primitives'][j]['attributes']['POSITION'])
    center=sample(parts[2])[0]
    sign=1 if side=='Left' else -1
    radius=np.linalg.norm((sample(parts[1])[:,:2]-center[:2]),axis=1).max()
    def xy(v):
        return ((v[:,:2]-center[:2])/radius).T
    def basis(x,y):
        return np.c_[np.ones_like(x),x,y,x*y,x*x,y*y,x*x*x]
    total=np.vstack([sample(k) for k in parts])
    x,y=xy(total)
    z=total[:,2]
    coeff=np.linalg.lstsq(basis(x,y),z,rcond=None)[0]
    predict=lambda x,y:basis(x,y)@coeff
    fit=np.max(abs(predict(x,y)-z))
    require(fit<.00003 and .011<radius<.019,'Unexpected corneal fit')
    # Irregular stromal grooves fade to zero at the two material boundaries.
    v=sample(parts[0]);x,y=xy(v);r=np.hypot(x,y)
    t=np.clip((r-r.min())/np.ptp(r),0.,1.)
    phi=np.arctan2(y,x)
    grain=.46*np.cos(29*phi+.32*t)+.31*np.sin(41*phi-.24*t)+.23*np.cos(17*phi+.78*t)
    strength=np.sin(t*np.pi)**2
    dz=strength*(.000061*grain+.00011*np.exp(-((t-.31)/.19)**2))
    write_relieved_rest(m,parts[0],np.c_[x*0,y*0,dz])
    a=parts[0]['primitives'][0]['attributes']
    col=m.array(a['COLOR_0'])
    col[:,:3]*=(.82+.16*grain+.17*strength-.08*y)[:,None]
    m.write(a['COLOR_0'],np.clip(col,0,1))
    directions={'In':(-.00325*sign,0.),'Out':(.00353*sign,0.),
                'Down':(0.,-.00182),'Up':(0.,.00204)}
    for key,(dx,dy) in directions.items():
        for mesh in parts:
            offsets=[]
            for i,p in enumerate(mesh['primitives']):
                v=sample(mesh,i)
                x,y=xy(v)
                # A small limbal foreshortening rather than a floating disc.
                u=dx*(1-.024*x*x)-dy*.009*x*y
                w=dy*(1-.019*y*y)-dx*.007*x*y
                dz=predict(x+u/radius,y+w/radius)-predict(x,y)
                offsets.append(np.c_[u,w,dz])
            add_target(m,mesh,'eyeLook'+key+side,offsets,True)
    return dict(side=side,fitErrorMetres=float(fit),irisSites=len(col))


def lids(m,side):
    """Fine supratarsal crease, rolled rim, medial canthus and lower cushion.

    Keep the five-row lash and 27-row tarsus contact boundaries exactly
    registered. The closed shape, canthi, and outer orbital seat are fixed.
    """
    for upper in (True,False):
        part='Upper' if upper else 'Lower'
        name='Alan_Lid'+part+'_'+side[0]
        mesh=m.mesh[name]
        p=mesh['primitives'][0]
        v=m.array(p['attributes']['POSITION']).reshape(27,65,3)
        u=((v[0,:,0]-v[0,0,0])/(v[0,-1,0]-v[0,0,0]))[None,:]
        row=np.arange(27)[:,None]
        tissue=np.sin(np.pi*u)**2
        fold=np.exp(-((row-8.8)/1.75)**2)
        crest=np.exp(-((row-6.35)/1.80)**2)
        canthus=np.exp(-((u-.134)/.085)**2-((row-6.15)/3.03)**2)
        cushion=np.exp(-((row-13.5)/4.4)**2)
        protected=smooth(3.,5.,row)*(1-smooth(18.,24.,row))
        relief=protected*(tissue*((.00028*crest-.00035*fold) if upper else
                                   (.00049*cushion-.00012*fold))-.00018*canthus)
        write_relieved_rest(m,mesh,np.c_[np.zeros((v.size//3,2)),relief.ravel()])
        color=m.array(p['attributes']['COLOR_0'])
        color[:,:3]*=np.clip(1.-(.075 if upper else .021)*fold*tissue,0.,1.).reshape(-1,1)
        color[:,1:3]*=(1.-.055*canthus).reshape(-1,1)
        m.write(p['attributes']['COLOR_0'],color)


def brows(m,body,side):
    p=body['primitives'][0]
    a=p['attributes']
    v=m.array(a['POSITION'])
    n=m.array(a['NORMAL'])
    d=m.fields(body)
    sign=1 if side=='Left' else -1
    ids=np.flatnonzero((v[:,0]*sign>0)&(np.linalg.norm(d['browDown'+side],axis=1)>0))
    ids=max(np.split(ids,np.where(np.diff(ids)!=1)[0]+1),key=len)
    require(len(ids)==46*16,'Incorrect brow bands')
    t=np.linspace(0.,1.,46)[:,None]
    q=np.arange(16)*np.pi/8.
    front=smooth(-.42,.85,np.cos(q))
    shaft=np.sin(t*np.pi)**.72
    crest=front*shaft*(.00039+.00017*np.cos(19*np.pi*t-3*q))
    root=shaft*np.exp(-((t-.17)/.29)**2)
    offset=np.stack((.00038*sign*shaft*np.sin(q),
                     -.00071*root-.0038+shaft*(.00059*np.sin(q)+.00043*np.sin(t*np.pi)),
                     crest-.0047),axis=-1).reshape(-1,3)
    tri=m.array(p['indices']).reshape(-1,3)
    f=tri[np.isin(tri,ids).all(axis=1)]-ids[0]
    original=v[ids]
    candidate=original+offset
    before=crosses(original,f)
    after=crosses(candidate,f)
    min_r=np.min((before*after).sum(1)/(before*before).sum(1))
    require(min_r>.6,'Brow inversion')
    n[ids]=unit(n[ids]+normals(candidate,f)-normals(original,f))
    v[ids]=candidate;m.write(a['POSITION'],v,True);m.write(a['NORMAL'],n)
    return float(min_r)


def oral(m,body):
    """Independent perioral FEM envelopes with stitched mucosal banks.

    The source lip poles are position-coincident by design. Compute every
    movement once per outer station and interpolate to that same station
    along the inner vault. Do not identify upper/lower by proximity.
    """
    p,c=[m.array(r['attributes']['POSITION']) for r in body['primitives']]
    f=m.array(body['primitives'][0]['indices']).reshape(-1,3)
    d=m.fields(body);wall=m.fields(body,1)
    grid,top,bot=rim_indices(p,c,d['viseme_aa'],wall['viseme_aa'])
    head,_=classify(p,f,d)
    x,y,z=p.T
    center=p[top[16],0];X=x-center
    v=y-np.interp(x,p[top,0],p[top,1])
    front=smooth(.050,.092,z)*head
    u=front*(1-smooth(.025,.049,abs(X)))*(1-smooth(.004,.022,abs(v)))
    central=1-smooth(.007,.033,abs(X))
    t=np.linspace(0,1,15)[None,:,None]
    wall_ratio=np.array([1,.86,.60,.26,.09,0,0,0,0,0,.015,.20,.52,.84,1])[None,:,None]
    def anchor(q):
        r=np.zeros_like(c)
        r[grid[1:-1]]=wall_ratio*((1-t)*q[top[1:-1],None]+t*q[bot[1:-1],None])
        r[grid[:,0]]=q[top];r[grid[:,-1]]=q[bot]
        return r
    rows,selected,construct=surface_chart(p,f,head,d["viseme_aa"],top,bot)
    project=construct(4.4)
    # Broaden the maxillary arch with a gentle distal curve, leaving its
    # incisal contact height intact. Make room for it beneath both cheeks
    # rather than forcing the tooth rows through the moving lining.
    upper=m.mesh['Alan_UpperTeeth']
    tooth=upper['primitives'][0]
    enamel=m.array(tooth['attributes']['POSITION'])
    tx,ty,tz=enamel.T
    widen=.126*tx
    crown=np.c_[widen,-.00047*smooth(.683,.688,ty)*(1.-smooth(.687,.697,ty)),
                -.00155*smooth(.006,.020,abs(tx))]
    write_relieved_rest(m,upper,crown)
    shade=m.array(tooth['attributes']['COLOR_0'])
    shade[:,:3]*=(1+.32*smooth(.006,.020,abs(tx)))[:,None]
    m.write(tooth['attributes']['COLOR_0'],np.clip(shade,0.,1.))
    mat=m.g['materials'][tooth['material']]['pbrMetallicRoughness']
    mat.update(baseColorFactor=[.91,.847,.77,1.],roughnessFactor=.38)
    vault=body['primitives'][1]
    radial=smooth(.003,.021,abs(c[:,0]))*(1.-smooth(.025,.031,abs(c[:,0])))
    expand=radial*np.sign(c[:,0])*.0037
    widen=np.zeros_like(c)
    widen[grid[1:-1],0]=expand[grid[1:-1]]*np.array([0.,0.,.21,.63,.85,.88,.85,.73,.31,.14,.06,.0,.0,0.,0.])
    widen[grid[[1,31]]]=0.
    write_relieved_rest(m,body,widen,index=1)
    # The laugh in V10 extended 92mm and narrowed abruptly at the centre
    # of the chin. Restore a shorter arc and let both commissures wrap
    # onto the cheeks. The biharmonic solve protects the thin fan near
    # the right corner. Refit the surface and the cavity together.
    large=construct(10.1)
    def couple(name,delta,lining=None):
        a=body['extras']['targetNames'].index(name)
        for j,base,off in [(0,d,delta),(1,wall,anchor(delta) if lining is None else lining)]:
            base[name]+=off
            m.write(body['primitives'][j]['targets'][a]['POSITION'],base[name],True)
    cap=np.clip((x-.5*(p[top[0],0]+p[top[-1],0]))/(.5*(p[top[-1],0]-p[top[0],0])),-1.,1.)
    gate=front*(1.-smooth(.029,.064,abs(X)))*(1.-smooth(.004,.037,abs(v)))
    curve=front*smooth(.006,.024,-v)*(1.-smooth(.019,.060,-v))*(1.-smooth(.008,.045,abs(X)))
    # More tissue above each corner, less wing-like flare in elevation.
    slit=np.where(abs(v)<1e-6,d['viseme_aa'][:,1] < -.004,v<0)
    end=smooth(.48,.94,abs(cap))
    lower=-.0006-.0036*end+.0002*cap*cap
    lip=np.where(slit,lower,.00215-.00275*cap*cap)
    lift=(lip*gate+.0041*curve)
    lift[top]=.00215-.00275*cap[top]**2
    lift[bot[1:-1]]=(lower*gate)[bot[1:-1]]
    q=np.c_[-.0071*cap*gate,lift,.0012*curve-.00096*gate*end]
    couple(G,.46*large(q))
    # Preserve bilabial contact at any left/right mix; straighten the
    # exaggerated V of an open smile without losing its lateral lift.
    for label,sign in [('Left',1),('Right',-1)]:
        mix=smooth(-.009,.009,sign*X)*gate
        couple('mouthSmile'+label,.6*large(np.c_[-.0010*cap*mix,mix*(.0018-.0043*cap*cap),-.00047*mix]))
    # Curve the mandible beneath the chin with a continuous, wide response.
    # Compression should not meet at a single point below the lower lip.
    roll=front*smooth(.017,.032,-v)*(1.-smooth(.038,.065,-v))*(1.-smooth(.006,.042,abs(X)))
    couple(O,.62*large(np.c_[0*roll,.0024*roll,.0012*roll]))

    # Round the actual voiced /ou/ rather than only silent surprise.
    ou=d['viseme_ou']
    tissue=front*(1-smooth(.027,.059,abs(X)))*(1-smooth(.018,.045,abs(v)))
    damp=tissue*(-.74*ou[:,2]+.0002)
    ease=(ou[top,1]-ou[bot,1])*.41*smooth(.1,.78,abs(cap[top]))
    dy=np.zeros_like(x)
    dy[top]=-ease
    dy[bot]=ease
    offset=large(np.c_[x*0,dy,x*0])
    offset[:,2]=project(np.c_[0*x,x*0,damp])[:,2]
    # Project a C2 sagittal contour through the moving pad. Center the
    # rolled edges slightly ahead of the dental arch; the lower one sits
    # behind the upper, blending into a softly rounded labiomental fold.
    from scipy.interpolate import CubicSpline
    section=CubicSpline([632,645,656,665,672,677,680,681,682,685,689,691,693,695,700,710,726],
                        [51,76,95,104,107.6,109.8,111.3,111.3,110.7,108,110,111.7,112.7,112.8,111.9,111,109])
    yv=y+ou[:,1]+offset[:,1]
    line=section(np.clip(yv*1000,632,726))*.001
    roll_fit=front*(1-smooth(.009,.039,abs(X)))*smooth(.647,.661,yv)*(1-smooth(.708,.721,yv))
    round_z=line-7.8*(x+ou[:,0])**2
    deviation=round_z-(z+ou[:,2]+offset[:,2]+.00155*u*central)
    fitted=roll_fit*np.clip(deviation,-.0036,.0036)
    offset[:,2]+=.90*construct(1.1)(fitted[:,None])[:,0]
    # The original rim-tracking displacement extends beyond its outer edge;
    # retract that sleeve with the lips while leaving the throat untouched.
    lining=anchor(offset)
    depth=wall['viseme_ou'][:,2]
    lining[:,2]=np.minimum(lining[:,2],-.80*np.maximum(depth,0))
    lining[grid[:,0]]=offset[top]
    lining[grid[:,-1]]=offset[bot]
    couple('viseme_ou',offset,lining)

    # Fit the chin and lip-shading plane in the common head chart. The
    # inherited patch fans end at separate UV corners; direct triangle
    # averaging made two diagonal creases in a neutral, sealed mouth.
    # Join across UV copies but retain opposing upper/lower lip normals.
    attr=body['primitives'][0]['attributes']
    n=m.array(attr['NORMAL'])
    round_chin=unit(np.c_[x/.123**2,(y-.766)/.145**2,(z+.010)/.132**2])
    film=smooth(.014,.041,z)*(1.-smooth(.040,.089,abs(X)))*(1.-smooth(.696,.722,y))*head
    oral_plane=unit(np.c_[x*9.2,(y-.730)*5.7,np.ones_like(z)])
    pad=(1.-smooth(.026,.046,abs(X)))*smooth(.651,.681,y)
    smooth_n=unit(round_chin*(1.-pad[:,None])+oral_plane*pad[:,None])
    bank=np.where(slit,-1.,1.)
    volume=(1.-smooth(.017,.032,abs(X)))*smooth(.082,.097,z)
    lip=volume*(.162*np.exp(-((abs(v)-.0003)/.0018)**2)-.055*np.exp(-((abs(v)-.0048)/.0021)**2))
    smooth_n[:,1]-=lip*bank
    fitted=unit(n+(unit(smooth_n)-n)*film[:,None])
    m.write(attr['NORMAL'],fitted)
    def field(name,x=0.,y=0.,z=0.):
        q=np.stack(np.broadcast_arrays(x,y,z,v*0)[:3],-1)
        q=project(q)
        q[abs(q)<1e-10]=0.
        add_target(m,body,name,[q,anchor(q)])
    # Depressor and orbicularis portions: lip contact with slight eversion
    # is distinct from drawing both commissures in and pushing the muzzle out.
    field('mouthClose',y=-.088*v*u,z=.00042*u*(.65+.35*central))
    field('mouthPucker',x=-.058*X*u,y=-.041*v*u,z=.00163*u*central)
    for label,sign in [('Left',1),('Right',-1)]:
        side=u*smooth(-.001,.022,sign*x)
        spread=side*np.exp(-((abs(X)-.027)/.019)**2)
        field('mouthStretch'+label,x=sign*.00166*spread,y=.00018*spread,z=-.00037*spread)
        field('mouthPress'+label,x=-.00013*sign*side,y=-.071*side*v,z=.00039*side)
    for label,sign in [('Lower',-1),('Upper',1)]:
        wrap=u*smooth(-.002,.003,sign*v)*(.46+.54*central)
        field('mouthRoll'+label,y=-sign*.00024*wrap,z=-.00073*wrap)
    chin=front*(1-smooth(.034,.076,abs(X)))*(1-smooth(-.012,.002,v))*smooth(.611,.650,y)
    field('jawForward',y=.00022*chin,z=.00159*chin)
    # Aperture follows the original inner wall shape. The tongue itself has
    # a separate pinned root, a narrow curved blade and a depressed sulcus.
    arch=project(np.c_[u*X*.019,u*central*.00054,u*central*.00075])
    aa='viseme_aa'
    open_at=lambda a:.64*a[G]+.36*a[aa]
    add_target(m,body,'tongueOut',[open_at(d)+arch,open_at(wall)+anchor(arch)])
    for name in ('LowerTeeth','Tongue'):
        mesh=m.mesh['Alan_'+name]
        pos=m.array(mesh['primitives'][0]['attributes']['POSITION'])
        offset=np.zeros_like(pos)
        offset[:,2]=.00073 if name=='LowerTeeth' else .00055
        add_target(m,mesh,'jawForward',[offset],True)
        if name=='LowerTeeth':
            settle=open_at(m.fields(mesh))
            settle[:,1]-=.002
            add_target(m,mesh,'tongueOut',[settle],True)
            continue
        xx,yy,zz=pos.T
        advance=smooth(.07495,.087,zz)
        groove=np.exp(-(xx/.0034)**2)*smooth(.683,.686,yy)
        down=.00023*groove*advance
        adjustment=np.c_[xx*0,.00204*advance-.53*(yy-.683)*advance-down,-.00435*advance]
        write_relieved_rest(m,mesh,adjustment)
        posed=np.c_[xx*(1-.39*advance),
                    .68143+(yy-.6832)*.44-.00096*advance-.00042*groove*advance,
                    zz+.02475*advance]
        add_target(m,mesh,'tongueOut',[posed-pos-adjustment],True)
    return dict(rimStations=int(len(top)),tongueDepthMetres=float(posed[:,2].max()-p[top[16],2]))


def oral_arch(m,body):
    """Seat the eight fixed crowns inside a broader buccal vault.

    The upper dentition is never animated. The interior shares all original
    lip edges; its terminal fans follow a smooth return under the cheeks.
    Shape the tongue and mandible in the two open expression correctives,
    not the independent speech or protrusion drives. All units are metres.
    """
    upper=m.mesh['Alan_UpperTeeth']
    prim=upper['primitives'][0]
    attrs=prim['attributes']
    P=m.array(attrs['POSITION'])
    x,y,z=P.T
    leg=smooth(.006,.022,abs(x))
    fullness=(y-.686-.005*x*x*1000)/.0085
    root=smooth(.13,.98,fullness)
    side=smooth(.007,.021,abs(x))
    shift=np.c_[.48*x-.0009,root*(.0026+.0033*side)+.00057*leg, -.00415*leg]
    write_relieved_rest(m,upper,shift)
    # Outer wall cushion for distal crowns; do not move the oral rim.
    p=body['primitives'][1]; A=p['attributes']; c=m.array(A['POSITION'])
    ring=np.r_[0,np.tile(np.arange(15),31),0]
    field=np.array([0,0,.05,.47,.89,1,1,.97,.73,.4,.11,0,0,0,0])[ring]
    q=smooth(.004,.020,abs(c[:,0]))*field

    cheek=smooth(.019,.030,abs(c[:,0]))*field
    push=np.c_[np.sign(c[:,0])*.016*q,.004*field*smooth(0.,.008,c[:,1]-.689),-.001*field-.0135*cheek]
    def fair(y,rest=False):
        out=y.copy()
        for s,stop,sign in [(0,1,1),(-1,-16,-1)]:
            for i in range(1,14):
                j=stop+i
                weight=.48+.15*smooth(5,9,i)
                out[j]+=weight*(.52*y[j+sign*15]+.48*y[s]-y[j])
                if rest:
                    out[j,2]-=.001*np.sin(i*np.pi/14)
        return out
    write_relieved_rest(m,body,fair(c+push,True)-c,index=1)
    for t in p['targets']:
        d=m.array(t['POSITION'])
        m.write(t['POSITION'],fair(d),True)
    for name in ('LowerTeeth','Tongue'):
        mesh=m.mesh['Alan_'+name]; prim=mesh['primitives'][0]
        attr=prim['attributes']; p=m.array(attr['POSITION'])
        f=m.array(prim['indices']).reshape(-1,3)
        for key in (G,O):
            s=prim['targets'][mesh['extras']['targetNames'].index(key)]
            v=m.array(s['POSITION'])
            if name=='LowerTeeth':
                v[:,1]-=.0064
                v[:,2]-=.00045
            else:
                x,y,z=p.T
                u=1.-smooth(.004,.015,abs(x))
                r=smooth(.078,.082,z)
                v[:,1]+=.00075+.00235*u*(.58+.42*r)+.84*(y-.683)+.0012*np.exp(-(x/.0036)**2)
                v[:,2]+=.00255*r
            m.write(s['POSITION'],v,True)
            m.write(s['NORMAL'],normals(p+v,f)-normals(p,f))


def verify(candidate,folder):
    """Runtime opt-in requires physical direction sweeps on the exact GLB.
    The marker selects the V11 mixer; it is not a visual acceptance badge.
    """
    cases=folder/'oral.json'
    with cases.open('xb') as handle:
        subprocess.run(['node',str(ROOT/'tools/alan-v11/sample_oral.mjs'),str(candidate)],
                       check=True,stdout=handle,cwd=ROOT,timeout=60)
    require(len(json.loads(cases.read_bytes()))==670,'Incomplete oral test vector')
    def test(script,*extra):
        out=subprocess.run(['blender','-b','-t','2','--factory-startup','--disable-autoexec',
                            '-noaudio','--python-exit-code','12','--python',str(ROOT/'tools'/script),
                            '--',str(candidate),*map(str,extra)],
                           stdout=subprocess.PIPE,text=True,cwd=ROOT,timeout=420)
        if out.returncode:
            print(out.stdout[-4000:],file=sys.stderr)
            out.check_returncode()
        return next(json.loads(line) for line in out.stdout.splitlines() if line.startswith('{'))
    mouth=test('alan-v10/check_mouth.py',cases)
    require(mouth['samples']==670 and not mouth['failures'],'Oral clearance failed')
    optical=test('alan-v11/check_gaze.py')
    require(optical['lidGazePairs']==3000,'Optical clearance failed')
    return dict(mouth=mouth,gaze=optical)


def author(source,target,approve,runtime=False):
    src=Path(source).resolve(strict=True)
    dst=Path(target).absolute()
    require(dst.parent.resolve(strict=True)==dst.parent and not dst.is_symlink() and not dst.exists(),
            'Choose a new private output with a real parent')
    require(not src.is_relative_to(ROOT) and not dst.is_relative_to(ROOT),'Owner files must be outside repo')
    require(src.is_file() and src.stat().st_size<20*1024*1024 and
            hashlib.sha256(src.read_bytes()).hexdigest()==approve,'Provide the exact contour SHA')
    m=Model(src)
    body=m.g['meshes'][0]
    tags=m.g['asset'].get('extras',{})
    require(tags.get('alanContourRevision')==11 and tags.get('alanFacialRevision')==10 and
            tags.get('alanOcularRevision')==10 and tags.get('alanOralRevision')==10 and
            'alanFaceStudy' not in tags and len(m.g['skins'][0]['joints'])==65,'Expected owner V10 contour study')
    report={'tier':tags['alanLod'],'optics':[]}
    for side in ('Left','Right'):
        eye=iris(m,side)
        lids(m,side)
        eye.update(seat_eyes(m,body,side))
        eye['browMinAreaRatio']=brows(m,body,side)
        report['optics'].append(eye)
    report.update(oral(m,body))
    oral_arch(m,body)
    from identity_sculpt import sculpt_identity
    report["identity"]=sculpt_identity(m,body)
    for entry in [m.g['asset'],body]+[n for n in m.g['nodes'] if n.get('mesh')==0]:
        entry.setdefault('extras',{})['alanFaceStudy']=11
        if runtime:
            entry['extras']['alanCharacterRevision']=11
    m.g['asset']['generator']='Alan V11 / actor articulation development'
    rows=sum(a['count'] for a in m.access)
    require(rows<5000000,'Editor accessor ceiling exceeded')
    report['accessorRows']=rows
    # Build and qualify in an isolated directory. Publish via an exclusive
    # hard link only after success, never overwrite source or partial output.
    with tempfile.TemporaryDirectory(prefix='.v11-',dir=dst.parent) as name:
        folder=Path(name)
        candidate=folder/'candidate.glb'
        report['sha256']=m.dump(candidate)
        candidate.chmod(0o600)
        report['bytes']=candidate.stat().st_size
        require(report['bytes']<=20*1024*1024,'Editor byte ceiling exceeded')
        if runtime:
            report.update(verify(candidate,folder))
        os.link(candidate,dst)
    return report


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source')
    parser.add_argument('target')
    parser.add_argument('--contour-sha256',required=True)
    parser.add_argument('--runtime',action='store_true',help='Opt into V11 mixer only after Blender BVH passes; not a release marker')
    opts=parser.parse_args()
    print(json.dumps(author(opts.source,opts.target,opts.contour_sha256,opts.runtime)))

