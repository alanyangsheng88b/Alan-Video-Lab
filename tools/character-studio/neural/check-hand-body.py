"""Optional Blender hand/body triangle overlap check, not full scene CCD.

Use the same trusted folder invocation as verify-hands.py. This excludes the
seam ring triangles that must share a geometric boundary with the forearms.
"""
import json
import runpy
import sys
from pathlib import Path

import bpy
from mathutils.bvhtree import BVHTree
import numpy as np

sys.argv.extend(['--images-only', '--skip-render'])
checker = runpy.run_path(str(Path(__file__).with_name('verify-hands.py')))
read = checker['read']
model = checker['model']
rig = checker['rig']
root = checker['root']
scene = checker['scene']
p = read()
body_faces = [list(t.vertices) for t in model.data.polygons if t.material_index == 0]
source_set = {tuple(p[i]) for i in np.unique(body_faces)}
hands = []
for side in ('Right', 'Left'):
    idx = next(m for m, mat in enumerate(model.data.materials) if mat.name.startswith(side+'Hand'))
    triangles = [list(t.vertices) for t in model.data.polygons if t.material_index == idx]
    seam = {i for i in np.unique(triangles) if tuple(p[i]) in source_set}
    assert len(seam) == checker['audit']['hands'][side]['wristSeamVertices']
    hands.append([f for f in triangles if not seam.intersection(f)])
    assert len(hands[-1]) > .8*len(triangles)
result = {}
for action in bpy.data.actions:
    if 'inferred-digit' not in action.name and 'experimental-' not in action.name:
        continue
    rig.animation_data.action = action
    data = []
    for k in range(round(action.frame_range[1])+1):
        scene.frame_set(k)
        xyz = read().tolist()
        body = BVHTree.FromPolygons(xyz, body_faces, all_triangles=True)
        data.append([len(body.overlap(BVHTree.FromPolygons(xyz, hand, all_triangles=True)))
                     for hand in hands])
    result[action.name] = data
    print(action.name, 'peak hand-body triangle pairs [R,L]', np.max(data, axis=0),
          'affected frames', (np.array(data) > 0).sum(0))
assert len(result) >= 3
(root/'bodycheck.json').write_text(json.dumps(result))
