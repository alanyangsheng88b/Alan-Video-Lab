#!/usr/bin/env python3
"""Geometry-only regression on V9 oral pass; takes two local GLBs, writes no assets.

Usage: python3 tools/alan-v9/check_oral.py V8-or-eye-pass.glb oral-pass.glb
This complements (does not replace) a Blender triangle overlap test and a
browser test of the actual presenter mixer. The five pose inputs below are
fixed oral acceptance samples, not a second application-level pose engine.
"""
import argparse
import json
from pathlib import Path

import numpy as np

from sculpt_oral import GRIN, ROUND, SPEECH, Model, rim_indices


def check(value, why):
    if not value:
        raise ValueError(why)


def closed_surface(model, prim, components):
    faces = model.array(prim['indices']).reshape(-1, 3)
    points = model.array(prim['attributes']['POSITION'])
    count = len(points)
    check(faces.max() < count, 'Invalid vertex reference')
    a, b, c = points[faces].transpose(1, 0, 2)
    check(np.linalg.norm(np.cross(b-a, c-a), axis=1).min() > 1.e-13,
          'Degenerate crown/tongue face')
    edges = np.stack([faces, np.roll(faces, -1, axis=1)], axis=2).reshape(-1, 2)
    unique, counts = np.unique(np.sort(edges, axis=1), axis=0, return_counts=True)
    check(np.all(counts == 2), 'Open or nonmanifold dental/tongue surface')
    check(len(np.unique(edges, axis=0)) == len(edges), 'Inconsistent triangle winding')
    check(count - len(unique) + len(faces) == 2*components, 'Unexpected shell Euler number')


def verify(source, result):
    old, new = Model(source), Model(result)
    check(old.g['nodes'] == new.g['nodes'] and old.g['skins'] == new.g['skins']
          and len(new.g['skins'][0]['joints']) == 65, 'Skeleton changed')
    head = new.g['meshes'][0]
    skin, cavity = head['primitives']
    xyz = new.array(skin['attributes']['POSITION'])
    inside = new.array(cavity['attributes']['POSITION'])
    deltas, lining = new.fields(head), new.fields(head, 1)
    check(len(xyz) > len(old.array(old.g['meshes'][0]['primitives'][0]['attributes']['POSITION'])),
          'Missing lip refinement')
    for prim in [skin, cavity, *(new.mesh['Alan_'+key]['primitives'][0]
                                 for key in ('UpperTeeth', 'LowerTeeth', 'Tongue'))]:
        attrs = prim['attributes']
        n = len(new.array(attrs['POSITION']))
        for attr in [attrs, *prim.get('targets', [])]:
            for idx in attr.values():
                values = new.array(idx)
                check(len(values) == n and np.isfinite(values).all(), 'Bad attribute count or NaN')
        check(np.max(abs(new.array(attrs['WEIGHTS_0']).sum(1) - 1.)) < 1.e-4, 'Skin weights')
        check(np.max(abs(np.linalg.norm(new.array(attrs['NORMAL']), axis=1) - 1.)) < 1.e-4, 'Normals')
    for part, after in enumerate((deltas, lining)):
        before = old.fields(old.g['meshes'][0], part)
        for key in SPEECH:
            check(np.array_equal(before[key], after[key][:len(before[key])]),
                  'Original viseme altered: '+key)
    for key, count in (('UpperTeeth', 8), ('LowerTeeth', 8), ('Tongue', 1)):
        mesh = new.mesh['Alan_'+key]
        closed_surface(new, mesh['primitives'][0], count)
        if key != 'UpperTeeth':
            fields = new.fields(mesh)
            check(all(np.linalg.norm(fields[k], axis=1).max() > .004 for k in (GRIN, ROUND)),
                  'Jaw/tongue support missing')
    grid, top, bottom = rim_indices(xyz, inside, deltas[SPEECH[0]], lining[SPEECH[0]])
    for ids, bank in ((top, 0), (bottom, -1)):
        for key in deltas:
            check(np.max(abs(deltas[key][ids]-lining[key][grid[:, bank]])) < 1.e-7,
                  'Skin and cavity separate on '+key)

    def pair(name, value):
        return {name+side: value for side in ('Left', 'Right')}
    grin = {GRIN: 1., 'viseme_aa': .60, 'jawOpen': .4*.52/1.47,
            **pair('mouthSmile', .4*.95/1.47), **pair('mouthUpperUp', .94), **pair('mouthLowerDown', .77)}
    surprise = {ROUND: 1., 'viseme_oh': .55, 'jawOpen': .45, 'mouthFunnel': .62,
                **pair('mouthLowerDown', .88), 'mouthShrugUpper': .42}
    def posed(weights):
        return xyz + sum((deltas[k]*w for k, w in weights.items()), start=0.)
    def measures(points):
        width = points[top[-1], 0] - points[top[0], 0]
        gap = (points[top, 1]-points[bottom, 1]).max()
        return [round(width*1000, 3), round(gap*1000, 3)]
    check(np.array_equal(xyz[top], xyz[bottom]), 'Neutral lips open')
    closed = posed({'viseme_mbp': 1.})
    check(np.max(abs(closed[top]-closed[bottom])) < 1e-7, 'Bilabial closure lost')
    smile, rounded = posed(grin), posed(surprise)
    check(measures(smile)[0] > 76 and measures(smile)[1] > 23, 'Laugh too narrow')
    check(measures(rounded)[0] < 44 and measures(rounded)[1] > 23, 'O not differentiated')
    for a, b in [(xyz, smile), (xyz, rounded), (smile, rounded), (smile, closed), (rounded, closed)]:
        for t in np.linspace(0., 1., 31):
            v = (1.-t)*a+t*b
            check(np.min(v[top, 1]-v[bottom, 1]) >= -1.e-7, 'Lip rims invert during transition')
    return dict(joints=65, unchangedOuterAndCavityVisemes=6, weldSamples=len(top),
                transitionSamples=155, restWidthGapMm=measures(xyz),
                laughWidthGapMm=measures(smile), surpriseWidthGapMm=measures(rounded))


if __name__ == '__main__':
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument('source', type=Path)
    ap.add_argument('result', type=Path)
    paths = ap.parse_args()
    print(json.dumps(verify(paths.source, paths.result)))
