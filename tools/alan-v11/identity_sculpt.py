"""Owner actor shape pass: button nose, malar pads and rounded mandibular arc.

Anatomical rest-space change in metres, not a morph/texture overlay. Applied
only after the optical and oral passes have established their contact banks.
"""
import numpy as np
from sculpt_oral import smooth, unit
from sculpt_contours import require, classify, crosses, weld


def relief(p, nose):
    """Vector field in mm; smoothly pin the nasal root and the lip/eye seats."""
    x,y,z=p.T*1000.
    X=abs(x)
    if nose:
        wing=np.exp(-((X-11.8)/6.5)**2-((y-733.)/7.5)**2)
        tip=np.exp(-(x/10.)**2-((y-735.)/7.8)**2)
        bridge=smooth(732.,753.,y)
        alar=np.exp(-((X-8.3)/3.0)**2-((y-727.65)/2.35)**2)
        root=smooth(95.,107.,z)
        ridge=smooth(109.,116.,z)
        return .001*np.stack([
            .082*x*wing-.026*x,
            .39*alar*ridge-.13*tip*ridge-.033*(y-736.),
            root*(.87*wing+.31*tip)-.37*alar*ridge-2.89*bridge
        ],axis=1)
    # Leave the submental Y arc fixed: the oral FEM sweep and jaw-open
    # extremes compress its projected height already. Instead round it in Z.
    # Only lift the mass below each cheekbone. The lip controls, iris seats,
    # orbital contact and neck/cap attachments are outside this domain.
    cushion=np.exp(-((X-75.)/46.)**2-((y-692.)/39.)**2)
    temple=smooth(-24.,63.,z)*(1.-smooth(693.,729.,y))*smooth(61.,89.,X)
    chin=(1.-smooth(649.,672.,y))*smooth(40.,68.,z)
    jaw=np.exp(-((X-63.)/50.)**2-((y-664.)/36.)**2)
    jaw*=smooth(-59.,28.,z)*(1.-smooth(657.,689.,y))*smooth(61.,89.,X)
    return .001*np.stack([
        x*(.026*cushion*temple+.021*jaw),
        .84*cushion*temple-1.94*jaw,
        1.81*cushion*temple+3.41*chin*np.exp(-(X/57.)**2)+1.70*jaw
    ],axis=1)


def sculpt_identity(m,body):
    """Transport smooth atlas normals, including UV duplicates, by dF^-T."""
    prim=body['primitives'][0]
    v=m.array(prim['attributes']['POSITION'])
    n=m.array(prim['attributes']['NORMAL'])
    f=m.array(prim['indices']).reshape(-1,3)
    d=m.fields(body)
    head,nose=classify(v,f,d)
    q=v.copy()
    eps=.000001
    report={}
    for tag,indices in [('cheeks',head),('nose',nose)]:
        a=v[indices]
        def offset(x):
            return relief(x,tag=='nose')
        q[indices]+=offset(a)
        # Preserve authored normal character, rather than converting to
        # unsmoothed triangle normals at the nose/cheek UV seams.
        jac=np.eye(3)+np.stack([(offset(a+s)-offset(a-s))/(2.*eps)
                               for s in np.eye(3)*eps],axis=1)
        require(np.linalg.det(jac).min()>.5,'Folded '+tag+' field')
        n[indices]=unit(np.linalg.solve(jac,n[indices,:,None])[:,:,0])
        report[tag+'MaxMM']=float(np.linalg.norm(offset(a),axis=1).max()*1000.)
    relevant=f[(head|nose)[f].all(axis=1)]
    before=crosses(v,relevant)
    # The inherited chart has long thin fans, especially under the nose.
    # Project only the few problematic faces back to positive signed area,
    # sharing the least-norm correction across UV duplicates.
    area=(before*before).sum(axis=1)
    valid=area>1.e-24
    ids=weld(v)
    moves=np.zeros((ids.max()+1,3))
    for _ in range(8):
        test=crosses(q.astype('f4').astype('f8'),relevant)
        score=(before*test).sum(axis=1)
        bad=valid & (score<.60*area)
        if not bad.any():
            break
        moves.fill(0.)
        verts=relevant[bad]
        a,b,c=q[verts].transpose(1,0,2)
        grad=np.cross(np.stack((b-c,c-a,a-b),axis=1),before[bad,None])
        step=(.68*area[bad]-score[bad])/(grad**2).sum(axis=(1,2))
        np.add.at(moves,ids[verts],grad*step[:,None,None])
        require(np.max(abs(moves))<.00035,'Excessive contour correction')
        q+=moves[ids]
    pinned=(~(nose|head)) | (head & (((abs(v[:,0])<.043)&(v[:,1]>.672))|(v[:,1]>=.729)))
    require(np.array_equal(v[pinned],q[pinned]),'Moved lip/eye contact or unrelated surface')
    after=crosses(q.astype('f4').astype('f8'),relevant)
    ratio=(before*after).sum(axis=1)[valid]/area[valid]
    report['minimumAreaRatio']=float(ratio.min())
    require(ratio.min()>=.60,'Inverted identity patch')
    m.write(prim['attributes']['POSITION'],q,True)
    m.write(prim['attributes']['NORMAL'],n)
    return report
