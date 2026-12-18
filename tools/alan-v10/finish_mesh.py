#!/usr/bin/env python3
"""Re-fit the dedicated Alan nose surface; verify the unchanged body rig.

Works on caller-provided GLB files. No model bytes or original art are embedded.
Keep the narrow nose root, UV seams and every existing animation accessor.
"""
import argparse
import hashlib
import json
import sys
from pathlib import Path

import numpy as np

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'alan-v9'))
from sculpt_contours import Binary, boundaries, classify, crosses, require, smooth, unit, weld


def normal_field(xyz, faces, ids):
    acc = np.zeros((int(ids.max()) + 1, 3))
    vector = crosses(xyz, faces)
    for col in range(3):
        np.add.at(acc, ids[faces[:, col]], vector)
    return unit(acc[ids])


def sculpt(b):
    g = b.g
    body = g['meshes'][0]
    p = body['primitives'][0]
    names = body['extras']['targetNames']
    attr = p['attributes']
    xyz = b.get(attr['POSITION']).astype(np.float64)
    existing = b.get(attr['NORMAL']).astype(np.float64)
    faces = b.get(p['indices']).reshape((-1, 3))
    move = lambda name: b.get(p['targets'][names.index(name)]['POSITION']).astype(np.float64)
    _, nose = classify(xyz, faces, {k: move(k) for k in ('jawOpen', 'noseSneerLeft', 'noseSneerRight')})
    require(nose.sum() >= 200, 'Exact nose component missing')
    ids = weld(xyz)
    neighbors = np.unique(np.vstack((ids[faces[:, [0, 1]]], ids[faces[:, [1, 2]]], ids[faces[:, [2, 0]]])), axis=0)
    neighbors = np.unique(np.vstack([neighbors, neighbors[:, ::-1]]), axis=0)
    neighbors = neighbors[neighbors[:, 0] != neighbors[:, 1]]
    _, keep = np.unique(ids, return_index=True)
    points = xyz[keep]
    mean = np.zeros_like(points)
    count = np.zeros(len(points))
    np.add.at(mean, neighbors[:, 0], points[neighbors[:, 1]])
    np.add.at(count, neighbors[:, 0], 1)
    offset = mean[ids] / np.maximum(1, count[ids, None]) - xyz
    a, h, z = xyz.T
    x0 = (a[nose].min() + a[nose].max()) / 2
    yy = (h - .7415) / .015
    depth = (z - z[nose].min()) / np.ptp(z[nose])
    gate = smooth(.25, .75, depth)*nose
    # Limit fairing to the bridge/tip; preserve the narrow, embedded root.
    direction = normal_field(xyz, faces, ids)
    off = ((offset*direction).sum(axis=1)[:, None]*direction)*(.34*gate[:, None])
    off[:, 0] += (a-x0)*.047*gate*np.exp(-yy**2)
    off[:, 1] -= .00044*gate*np.exp(-((yy-.36)/.9)**2)
    off[:, 2] -= .00062*gate**2*np.exp(-yy**2)
    # UV duplicates keep exactly the same support chart; stay within 1.5 mm.
    off = off[keep][ids]
    d = np.linalg.norm(off,axis=1)
    off *= np.minimum(1,.0015/np.maximum(d,1e-12))[:, None]
    out = xyz + off
    moved = (np.linalg.norm(off,axis=1)>1e-7)
    affected = moved[faces].any(axis=1)
    checks=[]
    for w0,w1 in [(0,0),(.5,0),(0,.5),(1,0),(0,1),(1,1),(.65,.35)]:
        deltas=move('noseSneerLeft')*w0+move('noseSneerRight')*w1
        a0=crosses(xyz+deltas,faces[affected])
        a1=crosses(out+deltas,faces[affected])
        den=np.sum(a0*a0,axis=1)
        ratio=np.sum(a0*a1,axis=1)[den>1e-20]/den[den>1e-20]
        require(ratio.min()>.45,'Nostril patch folded during an asymmetric pose')
        checks.append(float(ratio.min()))
    require(boundaries(xyz,faces)==boundaries(out,faces),'Welded topology changed')
    new_n=normal_field(out,faces,ids)
    old_n=normal_field(xyz,faces,ids)
    close = np.isin(ids, np.unique(ids[faces[affected]]))
    adjusted = existing.copy()
    blend=unit(existing+new_n-old_n)
    adjusted[close]=blend[close]
    b.put(attr['POSITION'],out)
    b.put(attr['NORMAL'],adjusted)
    g['asset'].setdefault('extras',{})['alanFacialRevision']=10
    body['extras']['alanFacialRevision']=10
    for node in g['nodes']:
        if node.get('mesh')==0 and node.get('skin')==0:
            node.setdefault('extras',{})['alanFacialRevision']=10
    return {'noseMovedVertices':int(moved.sum()),'noseTouchedTriangles':int(affected.sum()),
            'noseMaximumOffsetM':float(np.max(d)), 'noseMinSignedAreaRatio':min(checks),
            'noseValidatedBilateralSamples':len(checks)}


def rig_signature(b):
    s=b.g['skins'][0]
    ids=s['joints']
    a=b.g['accessors'][s['inverseBindMatrices']]
    start=a.get('byteOffset',0)
    require(a['type']=='MAT4' and a['componentType']==5126 and a['count']==len(ids)
            and not a.get('sparse'),'Unexpected rig matrix accessors')
    return (s,tuple(json.dumps(b.g['nodes'][i],sort_keys=True) for i in ids),
            b.blocks[a['bufferView']][start:start+64*len(ids)])


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    for name in ('baseline','input','output'):
        parser.add_argument(name,type=Path)
    a=parser.parse_args()
    old=Binary(a.baseline.read_bytes())
    model=Binary(a.input.read_bytes())
    old_names=old.g['meshes'][0]['extras']['targetNames']
    new_names=model.g['meshes'][0]['extras']['targetNames']
    require(set(old_names).issubset(new_names) and len(set(new_names))==len(new_names),
            'An inherited target was removed or duplicated')
    require(len(old.g['skins'][0]['joints'])==65 and rig_signature(old)==rig_signature(model),
            'Skeleton, rest transforms or inverse binds changed')
    report=sculpt(model)
    result=model.build()
    with a.output.open('xb') as out:
        out.write(result)
    print(json.dumps(dict(report,sha256=hashlib.sha256(result).hexdigest(),joints=65)))


if __name__=='__main__':
    main()
