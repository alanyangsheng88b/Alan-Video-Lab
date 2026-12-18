"""Sculpt the V11 eye seat and refit the complete tarsus onto the curved globe.

The owner's optical shells, eyelid margins, and cheek responses share a
rest-space surface. Keep the real cornea, iris and both eyelid morph banks.
"""
import numpy as np
from sculpt_oral import normals, unit, smooth
from sculpt_contours import classify, require
from v10_eyes import ROWS


def seat_eyes(m, body, side):
    suffix='_'+side[0]
    sign=1 if side=='Left' else -1
    get=lambda part:m.mesh['Alan_'+part+suffix]
    xyz=lambda name:m.array(get(name)['primitives'][0]['attributes']['POSITION'])
    points=xyz('LidUpper')
    cx,cy,_=.5*(points[0]+points[64])
    radius=sign*(points[64,0]-points[0,0])*.5
    require(.029<radius<.035,'Unexpected orbit')
    def xy(p):
        return sign*(p[...,0]-cx)/radius,(p[...,1]-cy)/radius
    def basis(x,y):
        return np.column_stack([np.ones_like(x),x,y,x*y,x*x,y*y,x*x*x])
    white=xyz('EyeSclera')
    fitted=basis(*xy(white))
    coeff=np.linalg.lstsq(fitted,white[:,2],rcond=None)[0]
    require(np.max(abs(fitted@coeff-white[:,2]))<1.e-6,'Unexpected globe surface')
    def globe(p):
        return basis(*xy(p))@coeff
    # Seat the globe, strongest at the slightly proud temporal corner. The
    # surrounding skinned socket recedes under the opening and blends to
    # intact skin beyond it. Keep wall separation on each moving shell.
    def seat(p):
        x,y=xy(p)
        return .00535+.00083*x+.00065*y
    def inset(v):
        q=v.copy()
        q[:,2]-=seat(v)+.315*(v[:,2]-globe(v))
        return q
    bp=body['primitives'][0]
    attrs=bp['attributes']
    vertices=m.array(attrs['POSITION'])
    faces=m.array(bp['indices']).reshape(-1,3)
    n=m.array(attrs['NORMAL'])
    head,_=classify(vertices,faces,m.fields(body))
    x,y=xy(vertices)
    bed=head*smooth(.032,.052,vertices[:,2])*(1.-smooth(.98,1.48,np.hypot(x,y/.80)))
    relief=np.zeros_like(vertices)
    relief[:,2]=-.0056*bed
    # The nasal half of the lower border is carried forward by a smile.
    # Leave room for that excursion below the opening, not just at rest.
    floor=(1.-smooth(.50,1.,abs(x)))*smooth(-1.1,-.83,y)*(1.-smooth(-.64,-.38,y))
    relief[:,2]-=.0038*floor*bed
    # Smooth the recess in the fully covered skin only. Preserve the
    # authored normals on the UV-split transition to the exposed cheek.
    tangent=unit(n+(.23*smooth(.72,1.,bed))[:,None]*
                 (normals(vertices+relief,faces)-normals(vertices,faces)))
    m.write(attrs['POSITION'],vertices+relief,True)
    m.write(attrs['NORMAL'],tangent)

    def refit(part,project,j=0):
        obj=get(part)
        p=obj['primitives'][j]
        attrs=p['attributes']
        v=m.array(attrs['POSITION'])
        n=m.array(attrs['NORMAL'])
        f=m.array(p['indices']).reshape(-1,3)
        influence=(1.-smooth(.085,.42,ROWS)).repeat(65,axis=1).reshape(-1,1) if part.startswith('Lid') else 1.
        def bake(pos,base,key):
            q=project(pos,key)
            nn=unit(base+influence*(normals(q,f)-normals(pos,f)))
            return q,nn
        baked,bn=bake(v,n,'rest')
        for name,t in zip(obj.get('extras',{}).get('targetNames',[]),p.get('targets',[]),strict=True):
            pose=v+m.array(t['POSITION'])
            old=n+m.array(t['NORMAL'])
            if name=='cheekSquint'+side:
                # Preserve the same additive displacement on *both* eyelid
                # margins. Reprojecting each rest margin independently
                # would split the seal during a smile plus a full blink.
                q=baked+pose-v
                nn=unit(old+influence*(normals(q,f)-normals(pose,f)))
            else:
                q,nn=bake(pose,old,name.removesuffix(side))
            m.write(t['POSITION'],q-baked,True)
            m.write(t['NORMAL'],nn-bn)
        m.write(attrs['POSITION'],baked,True)
        m.write(attrs['NORMAL'],bn)

    refit('EyeSclera',lambda v,_:inset(v))
    center=xyz('Pupil')[0].copy()
    def aim(v,_):
        # Slightly medial iris with a tighter limbus. Both catchlights
        # follow the actual corneal shell rather than a screen-space dot.
        q=v.copy()
        q[:,:2]=center[:2]+.90*(v[:,:2]-center[:2])
        q[:,0]-=.0026*sign
        q[:,1]+=.00034
        q[:,2]+=globe(q)-globe(v)
        return inset(q)
    for part in ('Iris','IrisRing','Pupil'):
        for j in range(len(get(part)['primitives'])):
            refit(part,aim,j)

    u=xy(points[:65])[0]
    w=np.clip(1.-u*u,0.,1.)
    oblique=.5*(points[64,1]-points[0,1])*u
    for upper in (True,False):
        spec='Upper' if upper else 'Lower'
        lid='Lid'+spec
        margin=xyz(lid)[:65]
        # Less almond-shaped in neutral; the upper lid supplies about
        # two thirds of closure. Squint remains a separate upward arc.
        arc=.167*w**.243*(1.-.31*u) if upper else -.603*w**.443*(1.-.079*u)
        rest_dy=cy+oblique+radius*arc-margin[:,1]
        blink=cy+oblique-radius*.341*w**.94*(1.-.07*u)
        blink[1],blink[-2]=blink[0],blink[-1]
        def orbit(v,mode,lash):
            p=v.reshape(-1,65,3)
            if mode=='eyeBlink':
                shift=blink-p[0,:,1]
            elif mode in ('rest','cheekSquint'):
                shift=rest_dy
            else:
                shift=np.zeros_like(u)
            q=p.copy()
            t=np.zeros((5,1)) if lash else ROWS
            q[:,:,1]+=shift[None,:]*(1.-t)
            if lash:
                lt=np.linspace(0.,1.,5)[:,None]
                q[:,:,1]+=(.00037 if upper else -.00052)*w[None,:]**.64*lt
            q=q.reshape(-1,3)
            q[:,2]+=globe(q)-globe(v)
            return inset(q)
        refit(lid,lambda v,key:orbit(v,key,False))
        refit('Lash'+spec,lambda v,key:orbit(v,key,True))
        lash=get('Lash'+spec)['primitives'][0]
        if not upper:
            m.g['materials'][lash['material']]['pbrMetallicRoughness']['baseColorFactor']=[.075,.040,.029,1.]
    h=xyz('LidUpper');l=xyz('LidLower')
    dy=-m.fields(get('LidUpper'))['eyeBlink'+side][32,1]
    return dict(upperBlinkShare=float(dy/(h[32,1]-l[32,1])))
