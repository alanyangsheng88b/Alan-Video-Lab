"""Independent Blender readback and CPU review of V3.2 inferred hand candidates."""
import hashlib
import json
import os
import sys
from pathlib import Path
import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree
import numpy as np

os.umask(0o077)
root = Path(sys.argv[sys.argv.index('--')+1]).resolve()
audit = json.loads((root/'hands.json').read_text())
src = root/'inferred-hands.glb'
assert hashlib.sha256(src.read_bytes()).hexdigest() == audit['glbSha256']
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.fps = 20
bpy.ops.import_scene.gltf(filepath=str(src), merge_vertices=False)
rig, = [obj for obj in scene.objects if obj.type == 'ARMATURE']
model, = [obj for obj in scene.objects if obj.type == 'MESH' and obj.modifiers]
assert len(rig.data.bones) == 65
for track in rig.animation_data.nla_tracks:
    track.mute = True
for act in bpy.data.actions:
    act.use_fake_user = True
action, = [a for a in bpy.data.actions if 'inferred-digit-study' in a.name]
for act in ('experimental-explain', 'experimental-wave'):
    assert any(act in a.name for a in bpy.data.actions)
rig.animation_data.action = action
scene.frame_start, scene.frame_end = 0, 80
scene['Provenance'] = 'Experimental inferred hands. No digit measurements. Input pose, no contact solver.'
scene['GLB SHA256'] = audit['glbSha256']
scene.frame_set(0)


def read():
    obj = model.evaluated_get(bpy.context.evaluated_depsgraph_get())
    coords = np.zeros((len(obj.data.vertices), 3), dtype='f')
    obj.data.vertices.foreach_get('co', coords.ravel())
    mat = np.asarray(obj.matrix_world)
    return coords@mat[:3, :3].T + mat[:3, 3]


def overlap(pts, faces):
    tree = BVHTree.FromPolygons(pts.tolist(), faces.tolist(), all_triangles=True)
    return sum(1 for a, b in tree.overlap(tree) if a < b and not set(faces[a]) & set(faces[b]))


def world(pt):
    return Vector((pt[0], -pt[2], pt[1]))


def measure():
    p = read()
    metrics = {}
    for side in ('Right', 'Left'):
        base = side + 'Hand'
        ii = next(k for k, m in enumerate(model.data.materials) if m.name.startswith(base))
        f = np.array([list(t.vertices) for t in model.data.polygons if t.material_index == ii])
        assert len(f) == audit['hands'][side]['inferredTriangles']
        edges = np.vstack((f[:, :2], f[:, 1:], f[:, [2, 0]]))
        _, cnt = np.unique(np.sort(edges, 1), axis=0, return_counts=True)
        assert cnt.max() == 2 and (cnt == 1).sum() == audit['hands'][side]['wristSeamVertices']
        assert len(np.unique(edges, axis=0)) == len(edges)
        used = np.unique(f)
        vertices = {}
        for digit in ('Pinky', 'Ring', 'Middle', 'Index', 'Thumb'):
            for link in ('1', '2', '3'):
                key = base + digit + link
                group = model.vertex_groups[key].index
                ids = np.array([int(i) for i in used if any(g.group == group and g.weight > .8
                               for g in model.data.vertices[i].groups)])
                assert len(ids) > 0, key
                if link == '3':
                    vertices[digit] = ids
        data = {}
        other = {tuple(p[i]): i for t in model.data.polygons if t.material_index == 0 for i in t.vertices}
        seam = [(i, other[tuple(p[i])]) for i in used if tuple(p[i]) in other]
        assert len(seam) == audit['hands'][side]['wristSeamVertices']
        a, b = np.asarray(seam).T
        for frame in range(81):
            scene.frame_set(frame)
            q = read()
            delta = {k: float(np.max(np.linalg.norm(q[ids]-p[ids], axis=1))) for k, ids in vertices.items()}
            gap = float(np.max(np.linalg.norm(q[a]-q[b], axis=1)))
            assert gap < .000004
            data[str(frame)] = dict(maxDistalMotion=delta, nonadjacentCrossings=overlap(q, f),
                                    wristSeamGap=gap)
        assert min(data['11']['maxDistalMotion'].values()) > .002
        assert data['31']['maxDistalMotion']['Index'] < .000004
        assert data['61']['maxDistalMotion']['Index'] > .002
        assert max(v for k, v in data['61']['maxDistalMotion'].items() if k != 'Index') < .000004
        assert max(data['80']['maxDistalMotion'].values()) < .000004
        metrics[side] = data
    return metrics


scene.render.engine = 'CYCLES'
scene.cycles.device = 'CPU'
scene.cycles.use_adaptive_sampling = False
scene.cycles.samples = 16
scene.cycles.use_denoising = False
scene.cycles.max_bounces = 2
scene.world = bpy.data.worlds.new('Neutral')
scene.world.use_nodes = True
bg = scene.world.node_tree.nodes.get('Background')
bg.inputs[0].default_value = (.28, .34, .5, 1)
bg.inputs[1].default_value = .60
scene.render.resolution_x = scene.render.resolution_y = 384
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = 'PNG'
for xyz, power in [((-1, -1.3, 1), 75), ((1, -1, .6), 35), ((.5, 1, .8), 52)]:
    lamp = bpy.data.lights.new('Softbox', 'AREA')
    lamp.energy = power
    lamp.size = 1.5
    light = bpy.data.objects.new(lamp.name, lamp)
    scene.collection.objects.link(light)
    light.location = Vector(xyz)
    light.rotation_euler = (-light.location).to_track_quat('-Z', 'Y').to_euler()
cam = bpy.data.cameras.new('Hand review')
cam.type = 'ORTHO'
cam.clip_start = .001
c = bpy.data.objects.new(cam.name, cam)
scene.collection.objects.link(c)
scene.camera = c


def render(side, frames):
    info = audit['hands'][side]
    frame = np.array(info['frame'])
    target = world(info['center']) + world(frame[:, 2])*info['span']*.52
    # Camera inside a short local range so that the opposite sleeve cannot
    # obscure the test. This is NOT a test of hands against other body parts.
    direction = world(frame[:, 1])*.91 + world(frame[:, 0])*.34 + world(frame[:, 2])*.22
    c.location = target + direction*info['span']*1.7
    c.rotation_euler = (target-c.location).to_track_quat('-Z', 'Y').to_euler()
    cam.ortho_scale = info['span']*1.38
    for frame_no in frames:
        scene.frame_set(frame_no)
        scene.render.filepath = str(root/f'{side}-{frame_no}.png')
        bpy.ops.render.render(write_still=True)


if '--images-only' not in sys.argv:
    metrics = measure()
    data = dict(source=audit['glbSha256'], joints=len(rig.data.bones), frames=metrics,
                actions=[act.name for act in bpy.data.actions], visualReviewRequired=True)
    for side, frames in metrics.items():
        print(side, 'peak nonadjacent crossings', max(x['nonadjacentCrossings'] for x in frames.values()),
              'peak seam gap', max(x['wristSeamGap'] for x in frames.values()))
    (root/'hands-measured.json').write_text(json.dumps(data, allow_nan=False, indent=2)+'\n')
if '--skip-render' not in sys.argv:
    render('Left', [0, 11, 31])
    render('Right', [0, 11, 31, 61])
    scene.frame_set(0)
    scene.render.filepath = '//hands-'
    bpy.ops.wm.save_as_mainfile(filepath=str(root/'inferred-hands.blend'), compress=True)
