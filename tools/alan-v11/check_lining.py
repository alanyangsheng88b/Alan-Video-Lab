"""Run in Blender: -- private.glb cases.json (see sample_oral.mjs).

The normal mouth test checks *between* parts. Test the buccal lining
itself, ignoring adjacent triangles and the intentionally coincident
opposing lip margin at rest. No actor is loaded into the Blender scene.
"""
import json
import sys
from pathlib import Path

import numpy as np
from mathutils.bvhtree import BVHTree

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'alan-v9'))
from sculpt_contours import Binary, require


def check(path, samples):
    m = Binary(Path(path).read_bytes())
    body = m.g['meshes'][0]
    prim = body['primitives'][1]
    p = m.get(prim['attributes']['POSITION']).astype(float)
    triangles = m.get(prim['indices']).reshape(-1,3).astype(int)
    motion = {name:m.get(slot['POSITION']).astype(float)
              for name,slot in zip(body['extras']['targetNames'],prim['targets'],strict=True)}
    require(len(p)==467 and len(samples)==670, 'Unexpected lining or test vector')
    corners = np.unique(p.round(7),axis=0,return_inverse=True)[1].reshape(-1)[triangles]
    faults = []
    for sample in samples:
        posed = p+sum(motion[k]*w for k,w in sample['weights'].items() if k in motion)
        tree = BVHTree.FromPolygons(posed.tolist(),triangles.tolist(),all_triangles=True,epsilon=0.)
        hits = np.asarray(tree.overlap(tree))
        if not hits.size:
            continue
        a,b = hits[hits[:,0]<hits[:,1]].T
        adjacent = (corners[a,:,None]==corners[b,None,:]).any((1,2))
        if not adjacent.all():
            faults.append(sample['name'])
    return {'samples':len(samples),'selfOverlapCases':len(faults),'first':faults[:4]}


if __name__=='__main__':
    model,cases = sys.argv[sys.argv.index('--')+1:]
    result = check(model,json.loads(Path(cases).read_text()))
    print(json.dumps(result))
    require(not result['selfOverlapCases'],'Fold through the oral return')
