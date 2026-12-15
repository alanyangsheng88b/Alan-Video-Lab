"""Offline native exchange audit for the independently meshed V2.1 avatar.

blender -b --factory-startup --disable-autoexec -t 3 --python-exit-code 1 \
  -P tools/alan-blender/image_avatar_v21.py -- --input /private/generated.glb \
  --receipt /private/manifest.json --out /private/new-folder --owner-only \
  [--image /private/photo.png] [--fbx-active] [--turntable]

Validates actual Blender data; does not reconstruct identity, approve likeness,
certify semantic rigging, or identify whether geometric source was an old mesh.
The original image is hashed only, never decoded or sent to any service.
"""
import argparse
from collections import Counter
from contextlib import contextmanager
import hashlib
import json
from math import ceil, cos, radians, sin
import os
from pathlib import Path
import re
import struct
import sys
import tempfile
import time

import bpy
import numpy as np
from mathutils import Matrix, Vector

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from image_avatar_roundtrip import (
    FPS, ROOT, actors, array, check, fbx_diffuse, joint, load,
    packed_payloads, save, select_actor, setup_camera, sha, shot, turntable,
    write_report,
)
from studio import reset, view


def glb_catalog(path):
    """Read embedded resources only. Validate rough resource budgets before bpy."""
    length = path.stat().st_size
    check(32 <= length <= 256 * 1024 * 1024, 'Unexpected GLB size')
    with path.open('rb') as stream:
        magic, version, size, n, kind = struct.unpack('<4sIII4s', stream.read(20))
        check((magic, version, size, kind) == (b'glTF', 2, length, b'JSON')
              and n % 4 == 0 and n <= min(8 * 1024 * 1024, length - 28), 'Malformed GLB')
        doc = json.loads(stream.read(n))
        binary, kind = struct.unpack('<I4s', stream.read(8))
        check(binary + n + 28 == length and kind == b'BIN\0', 'Malformed GLB body')
    buffers = doc.get('buffers', [])
    check(len(buffers) == 1 and 'uri' not in buffers[0]
          and 0 <= binary - buffers[0]['byteLength'] <= 3, 'Expected embedded buffer')
    size = buffers[0]['byteLength']
    views = doc.get('bufferViews', [])
    for b in views:
        check(b['buffer'] == 0 and b.get('byteOffset', 0) >= 0 and b['byteLength'] > 0
              and b.get('byteOffset', 0) + b['byteLength'] <= size, 'Invalid buffer view')
    for i in doc.get('images', []):
        check('uri' not in i and 0 <= i['bufferView'] < len(views)
              and i.get('mimeType') in ('image/jpeg', 'image/png', 'image/webp'),
              'Expected embedded RGB texture')
    accessors = doc.get('accessors', [])
    check(len(accessors) <= 6000 and len(doc.get('nodes', [])) <= 1024
          and sum(a['count'] for a in accessors) <= 30_000_000, 'Asset exceeds scene budget')
    components = {5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4}
    channels = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT2': 4, 'MAT3': 9, 'MAT4': 16}
    for a in accessors:
        stride = components[a['componentType']] * channels[a['type']]
        # Matrix components smaller than four bytes have padded columns.
        if a['type'].startswith('MAT'):
            cols = int(a['type'][-1])
            stride = cols * (((stride // cols + 3) // 4) * 4)
        check(1 <= a['count'] <= 3_000_000, 'Unexpected accessor count')
        if 'bufferView' in a:
            view = views[a['bufferView']] if 0 <= a['bufferView'] < len(views) else None
            off = a.get('byteOffset', 0)
            check(view and off >= 0 and view.get('byteStride', stride) >= stride
                  and off + (a['count'] - 1) * view.get('byteStride', stride) + stride <= view['byteLength'],
                  'Accessor exceeds buffer view')
        if 'sparse' in a:
            sparse = a['sparse']
            check(0 < sparse['count'] <= a['count'], 'Invalid sparse count')
            for part, width in [('values', stride),
                                ('indices', components[sparse['indices']['componentType']])]:
                vi = sparse[part]['bufferView']
                off = sparse[part].get('byteOffset', 0)
                check(0 <= vi < len(views) and off >= 0
                      and off + sparse['count'] * width <= views[vi]['byteLength'], 'Sparse accessor exceeds view')
    clips = [a.get('name') for a in doc.get('animations', [])]
    check(0 < len(clips) <= 32 and all(clips) and len(set(clips)) == len(clips), 'Named unique clips required')
    check(doc.get('skins') and doc.get('meshes'), 'Expected rigged GLB')
    return clips


def parent_bone(obj, rig):
    while obj.parent:
        if obj.parent == rig and obj.parent_type == 'BONE':
            return joint(obj.parent_bone)
        obj = obj.parent
    return None


def inspect(expected_bones, expected_controls):
    """Measure even static morphs, including unskinned meshes attached to joints."""
    rig, meshes = actors()
    bones = {joint(b.name): joint(b.parent.name) if b.parent else None for b in rig.data.bones}
    check(len(bones) == len(rig.data.bones) > 0, 'Duplicate normalized joint labels')
    if expected_bones is not None:
        check(expected_bones == len(bones), f'Wrong bone count: {len(bones)} (expected {expected_bones})')
    names = sorted({k.name for o in meshes if o.data.shape_keys
                    for k in list(o.data.shape_keys.key_blocks)[1:]})
    check(0 < len(names) <= 128, 'Missing or unbounded named geometric channels')
    gram = np.zeros((len(names), len(names)), dtype=np.float64)
    magnitude, moved = Counter(), Counter()
    weighted = total = 0
    top_weight_error = 0.
    stats = {}
    for obj in sorted(meshes, key=lambda o: o.name):
        mesh = obj.data
        check(len(mesh.vertices) and np.isfinite(array(mesh.vertices)).all(), 'Bad positions in '+obj.name)
        mesh.calc_loop_triangles()
        degenerate = sum(t.area < 1e-13 for t in mesh.loop_triangles)
        count = len(mesh.loop_triangles)
        total += count
        colors = {}
        for attr in mesh.color_attributes:
            rgb = np.empty(len(attr.data)*4, dtype=np.float32)
            attr.data.foreach_get('color', rgb)
            check(np.isfinite(rgb).all(), 'Nonfinite vertex color')
            rgb = rgb.reshape(-1, 4)
            colors[attr.name] = [rgb.min(axis=0).tolist(), rgb.max(axis=0).tolist()]
        entry = stats[obj.name] = dict(vertices=len(mesh.vertices), triangles=count, degenerate=degenerate,
                                      boneParent=parent_bone(obj, rig), colorRanges=colors,
                                      materialSlots=sum(bool(s.material) for s in obj.material_slots))
        if any(m.type == 'ARMATURE' and m.object == rig for m in obj.modifiers):
            groups = {g.index for g in obj.vertex_groups if g.name in rig.data.bones}
            sums = np.array([sum(w.weight for w in v.groups if w.group in groups) for v in mesh.vertices])
            error = float(np.abs(sums - 1.).max())
            check(np.isfinite(sums).all() and error < .001, 'Bad skin weights in '+obj.name)
            weighted += len(sums)
            top_weight_error = max(top_weight_error, error)
            entry['maxWeightError'] = error
        keys = list(mesh.shape_keys.key_blocks) if mesh.shape_keys else []
        if not keys:
            continue
        curr = [names.index(k.name) for k in keys[1:]]
        basis = array(keys[0].data)
        delta = np.stack([(array(k.data) - basis).ravel() for k in keys[1:]]).astype(np.float64)
        check(np.isfinite(delta).all(), 'Nonfinite shape delta')
        gram[np.ix_(curr, curr)] += delta @ delta.T
        for k, d in zip(keys[1:], delta):
            length = np.linalg.norm(d.reshape(-1, 3), axis=1)
            moved[k.name] += int(np.count_nonzero(length > 1e-7))
            magnitude[k.name] = max(magnitude[k.name], float(length.max()))
        entry['morphs'] = [k.name for k in keys[1:]]
    active = sorted(k for k in names if moved[k] > 0)
    check(weighted and total and active, 'Expected skinned triangles and active morph targets')
    if expected_controls is not None:
        check(len(active) == expected_controls, f'Active control mismatch: {len(active)} != {expected_controls}')
    for f in rig.pose.bones:
        check(np.isfinite(np.asarray(f.matrix)).all(), 'Nonfinite armature '+f.name)
    maps = packed_payloads()
    return dict(bones=len(bones), hierarchy=bones, triangles=total, meshes=stats,
                skinnedVertices=weighted, maxWeightError=top_weight_error,
                positionRank=int(np.linalg.matrix_rank(gram, tol=1e-12)),
                activeCount=len(active), active=active, inactive=sorted(set(names)-set(active)),
                shapes={k: dict(activeVertices=moved[k], localPeakMeters=magnitude[k]) for k in names},
                packedMapPayloads=sorted(maps))


@contextmanager
def activate(name):
    scene = bpy.context.scene
    owners = [o for o in [*scene.objects, *bpy.data.shape_keys]
              if o.animation_data and o.animation_data.nla_tracks]
    saved = [(o.animation_data, o.animation_data.action, o.animation_data.use_nla) for o in owners]
    rig, meshes = actors()
    original = [b.matrix_basis.copy() for b in rig.pose.bones]
    transforms = [(o, o.matrix_basis.copy()) for o in owners if isinstance(o, bpy.types.Object)]
    shapes = [k for o in meshes if o.data.shape_keys for k in list(o.data.shape_keys.key_blocks)[1:]]
    weights = [k.value for k in shapes]
    frames = []
    try:
        for b in rig.pose.bones:
            b.matrix_basis = Matrix.Identity(4)
        for k in shapes:
            k.value = 0
        for ad, _, _ in saved:
            track = ad.nla_tracks.get(name)
            strip = track.strips[0] if track and track.strips else None
            ad.use_nla = False
            ad.action = strip.action if strip else None
            if strip:
                frames.extend(ad.action.frame_range)
        check(frames and max(frames) > min(frames), 'No changing clip '+name)
        scene.frame_set(int(min(frames)), subframe=float(min(frames) % 1))
        yield min(frames), max(frames)
    finally:
        for ad, action, enabled in saved:
            ad.action = action
            ad.use_nla = enabled
        for b, value in zip(rig.pose.bones, original):
            b.matrix_basis = value
        for o, value in transforms:
            o.matrix_basis = value
        for k, value in zip(shapes, weights):
            k.value = value
        scene.frame_set(0)


def sample(start, end):
    scene = bpy.context.scene
    rig, meshes = actors()
    shapes = [(o.name, k) for o in meshes if o.data.shape_keys
              for k in list(o.data.shape_keys.key_blocks)[1:]]
    body = max((o for o in meshes if any(m.type == 'ARMATURE' and m.object == rig for m in o.modifiers)),
               key=lambda o: len(o.data.vertices))
    rigid = {o.name: o for o in meshes if parent_bone(o, rig)}
    joints, poses, skin, anchors = [], {}, [], {k: [] for k in rigid}
    for f in np.linspace(start, end, 13):
        scene.frame_set(int(f), subframe=float(f % 1))
        graph = bpy.context.evaluated_depsgraph_get()
        arm = rig.evaluated_get(graph)
        joints.append([tuple(arm.matrix_world @ b.head)
                       for b in sorted(arm.pose.bones, key=lambda p: joint(p.name))])
        for n, obj in rigid.items():
            anchors[n].append(np.asarray(obj.evaluated_get(graph).matrix_world).copy())
        for owner, k in shapes:
            # Blendshapes repeated across meshes can have distinct weights.
            poses.setdefault((owner, k.name), []).append(k.value)
        obj = body.evaluated_get(graph)
        skin.append(array(obj.data.vertices)[::17] @ np.asarray(obj.matrix_world.to_3x3()).T
                    + np.asarray(obj.matrix_world.translation))
    return np.asarray(joints), poses, np.asarray(skin), {k: np.asarray(v) for k, v in anchors.items()}


def max_motion(a):
    return float(np.linalg.norm(a - a[0], axis=-1).max() * 1000)


def evaluate(clips):
    report, traces = {}, {}
    for name in clips:
        with activate(name) as (start, end):
            poses = sample(start, end)
        data, face, skin, rigid = poses
        joint_motion = max_motion(data)
        skin_motion = max_motion(skin)
        active = sorted({n for (_, n), w in face.items() if np.ptp(w) > .001})
        check(np.isfinite([joint_motion, skin_motion]).all()
              and (max(joint_motion, skin_motion) > .001 or active), 'Empty motion '+name)
        report[name] = dict(startFrame=start, endFrame=end, seconds=(end-start) / FPS, samples=len(data),
                            maxSampledJointMotionMm=joint_motion, maxSampledSkinMotionMm=skin_motion,
                            animatedFaceChannels=active, attachedMeshCount=len(rigid))
        traces[name] = poses
    return report, traces


def export(path):
    select_actor()
    check('FINISHED' in bpy.ops.export_scene.gltf(
          filepath=str(path), export_format='GLB', use_selection=True, export_yup=True,
          export_skins=True, export_leaf_bone=False, export_all_influences=True,
          export_apply=False, export_morph=True, export_morph_normal=True,
          export_try_sparse_sk=True, export_all_vertex_colors=True, export_animations=True,
          export_animation_mode='ACTIONS', export_anim_single_armature=False,
          export_frame_range=False, export_force_sampling=True, export_morph_animation=True,
          export_lights=False, export_cameras=False, export_extras=True,
          export_copyright='Alan · owner-only derivative'), 'GLB export failed')


def compare_stats(actual, expected, *, mesh_names=True):
    for field in ['hierarchy', 'triangles', 'positionRank', 'active', 'inactive']:
        check(actual[field] == expected[field], 'Round trip changed '+field)
    if mesh_names:
        # Blender splits UV seams on reimport; compare parts and semantics, not storage counts.
        for field in ['triangles', 'boneParent', 'morphs', 'materialSlots']:
            check({k: v.get(field) for k, v in actual['meshes'].items()}
                  == {k: v.get(field) for k, v in expected['meshes'].items()},
                  'Round trip changed mesh '+field)
        for name, mesh in expected['meshes'].items():
            a = sorted(mesh['colorRanges'].values())
            b = sorted(actual['meshes'][name]['colorRanges'].values())
            check(len(a) == len(b) and (not a or np.allclose(a, b, atol=.003)),
                  'Round trip changed vertex color range in '+name)


def compare_motion(before, after):
    joints, faces, _, rigid = before
    joints2, faces2, _, rigid2 = after
    diff = float(np.linalg.norm(joints - joints2, axis=-1).max()*1000)
    check(np.isfinite(diff) and diff < 2, f'Joint drift {diff:.3f} mm')
    # Static controls may be omitted from animation tracks; they still must exist on the mesh.
    face_diff = max((float(np.max(np.abs(np.asarray(faces.get(k, np.zeros(len(joints))))
                                       - np.asarray(faces2.get(k, np.zeros(len(joints2)))))))
                     for k in set(faces) | set(faces2)), default=0)
    check(face_diff < .05, f'Facial curve diverged by {face_diff:.5f}')
    check(rigid.keys() == rigid2.keys(), 'Attachment set changed')
    anchor_diff = max((float(np.linalg.norm((v - rigid2[n])[:, :3, 3], axis=1).max()*1000)
                       for n, v in rigid.items()), default=0)
    anchor_linear_diff = max((float(np.abs((v - rigid2[n])[:, :3, :3]).max())
                              for n, v in rigid.items()), default=0)
    # A GLTF bone child may not have an identity local transform. Evaluate final world matrices.
    check(anchor_diff < 2 and anchor_linear_diff < .02, 'Rigid attachment drift')
    return dict(maxSampledJointDriftMm=diff, maxSampledMorphWeightDifference=face_diff,
                maxAttachmentTranslationDriftMm=anchor_diff,
                maxAttachmentLinearDifference=anchor_linear_diff)


def maybe_fbx(master, dest, clip, expected, before):
    check('FINISHED' in bpy.ops.wm.open_mainfile(filepath=str(master), load_ui=False,
                                                use_scripts=False), 'FBX master reload failed')
    select_actor()
    baked = fbx_diffuse()
    expected_maps = packed_payloads()
    for n, tex in enumerate(bpy.data.images):
        if tex.packed_file:
            suffix = {'PNG': 'png', 'JPEG': 'jpg', 'WEBP': 'webp'}.get(tex.file_format)
            check(suffix, 'Cannot pack FBX image format '+tex.file_format)
            tex.filepath_raw = f'//texture-{n}.{suffix}'
    with tempfile.TemporaryDirectory(prefix='alan-avatar-fbx-') as temp:
        stage = Path(temp)/'Avatar.fbx'
        check('FINISHED' in bpy.ops.wm.save_as_mainfile(filepath=str(stage.with_suffix('.blend')),
                                                       relative_remap=False, compress=False),
              'FBX anonymous staging failed')
        with activate(clip) as (start, end):
            s = bpy.context.scene
            s.frame_start, s.frame_end = int(start), ceil(end)
            check('FINISHED' in bpy.ops.export_scene.fbx(
                  filepath=str(stage), use_selection=True, add_leaf_bones=False,
                  use_mesh_modifiers=False, use_armature_deform_only=False,
                  bake_anim=True, bake_anim_use_all_bones=True, bake_anim_use_nla_strips=False,
                  bake_anim_use_all_actions=False, bake_anim_simplify_factor=0.,
                  path_mode='COPY', embed_textures=True), 'FBX export failed')
        payload = stage.read_bytes()
        check(os.fsencode(master) not in payload, 'FBX leaked master path')
    scene = reset('FBX independent character readback', fps=FPS)
    # Final path is written only after the actual round trip passes.
    with tempfile.TemporaryDirectory(prefix='alan-avatar-import-') as temp:
        stage = Path(temp)/'Avatar.fbx'
        stage.write_bytes(payload)
        check('FINISHED' in bpy.ops.import_scene.fbx(filepath=str(stage), use_image_search=False,
                                                    anim_offset=0), 'FBX import failed')
    info = inspect(None, None)
    compare_stats(info, expected, mesh_names=False)
    check(set(info['packedMapPayloads']) == expected_maps, 'FBX lost active texture data')
    rig, _ = actors()
    active = rig.animation_data.action if rig.animation_data else None
    check(active and abs(active.frame_range[1]-end) <= 1, 'FBX changed active take length')
    report = compare_motion(before, sample(start, end))
    dest.write_bytes(payload)
    return dict(status='passed', activeClip=clip, bakedDiffuseTints=baked,
                packedMaps=len(expected_maps), bytes=dest.stat().st_size, sha256=sha(dest),
                **report, scope='Blender FBX 7.4 single active take only; not external-app or shader parity')


def receipt(args, digest):
    if not args.receipt:
        check(not args.image and not args.side_image, 'Source images require --receipt')
        return dict(declaration=None, inputImageHashVerified=False), {}
    check(args.receipt.stat().st_size <= 1024*1024, 'Receipt too large')
    d = json.loads(args.receipt.read_bytes())
    check(isinstance(d, dict) and d.get('glbSha256') == digest, 'GLB does not match receipt')
    check(d.get('spec') == 'alan-image-avatar/2' and d.get('provider') == 'identity-cpu-mesh',
          'Not a V2.1 identity-mesh receipt')
    for role, path in [('image', args.image), ('sideImage', args.side_image)]:
        image_hash = d.get(role+'Sha256')
        if path:
            check(isinstance(image_hash, str) and re.fullmatch('[a-f0-9]{64}', image_hash)
                  and image_hash == sha(path), role+' does not match receipt')
    controls = d.get('channels')
    check(isinstance(controls, list) and controls
          and all(isinstance(k, str) for k in controls) and len(set(controls)) == len(controls),
          'Invalid receipt control list')
    # Keep the source's entire receipt, photos and IDs out of shareable outputs.
    return dict(declaration=d['spec'], inputImageHashVerified=bool(args.image),
                sideImageHashVerified=bool(args.side_image), receiptSha256=sha(args.receipt)), d


def closeup_camera():
    rig, meshes = actors()
    graph = bpy.context.evaluated_depsgraph_get()
    coords = []
    for o in meshes:
        if parent_bone(o, rig) != 'Head':
            continue
        mesh = o.evaluated_get(graph)
        coords.append(array(mesh.data.vertices) @ np.asarray(mesh.matrix_world.to_3x3()).T
                      + np.asarray(mesh.matrix_world.translation))
    check(coords, 'Close-up requires a mesh hierarchy attached to Head')
    cloud = np.vstack(coords)
    low, high = cloud.min(axis=0), cloud.max(axis=0)
    center = Vector((high+low)/2)
    span = float(max(high-low))*1.19
    def aim(degrees):
        a = radians(degrees)
        view(center+Vector((sin(a), -cos(a), .045))*(3*span), center, span)
    return aim


def run(args):
    check(bpy.app.background and tuple(bpy.app.version) == (4, 3, 2)
          and '--disable-autoexec' in sys.argv[:sys.argv.index('--')],
          'Use Blender 4.3.2 headless without automatic scripts')
    for file in [args.input, args.out, args.receipt, args.image, args.side_image]:
        if file:
            check(file.is_absolute() and not file.resolve().is_relative_to(ROOT),
                  'Use absolute private paths outside source checkout')
    check(not args.strict_fbx or args.fbx_active, '--strict-fbx requires --fbx-active')
    clips = glb_catalog(args.input)
    render_clip = args.motion_name or clips[0]
    check(render_clip in clips, 'Requested render clip is not in the source')
    try:
        bpy.ops.export_scene.vrm.get_rna_type()
        vrm_available = True
    except (KeyError, RuntimeError, AttributeError):
        vrm_available = False
    digest = sha(args.input)
    declared, provided = receipt(args, digest)
    out = args.out
    out.mkdir(mode=0o700, exist_ok=False)
    started = time.perf_counter()
    r = dict(status='started', inputSha256=digest, **declared,
             blender=bpy.app.version_string, fps=FPS, renderDevice='CPU', views=[],
             vrmExporterAvailable=vrm_available,
             certificationScope='Local format and measured scene preservation only; not identity, '
                                'skin history, visual quality, skin/cloth contact or real-device performance.',
             formats=dict(glb='pending', blend='pending', fbx='not-requested',
                          vrm='not-tested; requires a mapped humanoid and VRM exporter, not a renamed GLB'))
    target = out/'audit.json'
    try:
        scene = load(args.input)
        scene.name = 'Alan V2.1 · independent image avatar'
        r['source'] = inspect(args.expect_bones, args.expect_controls)
        if provided:
            stats = provided['stats']
            check(stats.get('bones') == r['source']['bones'] and stats.get('animations') == len(clips)
                  and stats.get('morphs') == len(provided['channels'])
                  and stats.get('triangles', r['source']['triangles']) == r['source']['triangles']
                  and set(provided['channels']).issubset(r['source']['active']), 'Receipt counts or channels differ')
        r['clips'], before = evaluate(clips)
        scene.frame_end = ceil(r['clips'][clips[0]]['endFrame'])
        scene.render.resolution_x = scene.render.resolution_y = args.size
        scene.cycles.samples = args.samples
        scene.cycles.use_denoising = args.denoise
        aim, r['heightMeters'] = setup_camera(scene)
        master, result = out/'Avatar.blend', out/'Avatar.glb'
        save(master)
        r['master'] = dict(bytes=master.stat().st_size, sha256=sha(master))
        check('FINISHED' in bpy.ops.wm.open_mainfile(filepath=str(master), load_ui=False,
                                                   use_scripts=False), 'Cannot reload editable master')
        r['reopened'] = inspect(args.expect_bones, args.expect_controls)
        check(r['reopened'] == r['source'], 'Master changed data')
        r['formats']['blend'] = 'passed'
        export(result)
        r['roundtripFile'] = dict(bytes=result.stat().st_size, sha256=sha(result))
        check(set(glb_catalog(result)) == set(clips), 'Round trip changed named motions')
        load(result)
        r['roundtrip'] = inspect(args.expect_bones, args.expect_controls)
        compare_stats(r['roundtrip'], r['source'])
        r['roundtripClips'], after = evaluate(clips)
        for clip in clips:
            b, a = r['clips'][clip], r['roundtripClips'][clip]
            check(abs(b['seconds']-a['seconds']) <= 1/FPS+1e-5, 'Clip duration changed '+clip)
            check(set(b['animatedFaceChannels']) == set(a['animatedFaceChannels']),
                  'Changed animated face channels '+clip)
            a.update(compare_motion(before[clip], after[clip]))
        r['formats']['glb'] = 'passed'
        if args.fbx_active:
            try:
                r['fbx'] = maybe_fbx(master, out/'Avatar-active.fbx', clips[0], r['source'], before[clips[0]])
                r['formats']['fbx'] = 'passed-active-take'
            except Exception as error:
                r['formats']['fbx'] = 'failed'
                r['fbx'] = dict(status='failed', reason=str(error))
                if args.strict_fbx:
                    raise
        if not args.skip_views or args.turntable:
            check('FINISHED' in bpy.ops.wm.open_mainfile(filepath=str(master), load_ui=False,
                                                       use_scripts=False), 'Render master reload failed')
            scene = bpy.context.scene
            # Reuse the same fit, using a single copy of all render-only objects.
            for o in list(scene.objects):
                if o.type in ('CAMERA', 'LIGHT') or o.get('alanStudioRenderOnly'):
                    bpy.data.objects.remove(o, do_unlink=True)
            aim, _ = setup_camera(scene)
            with activate(render_clip):
                if args.closeup:
                    aim = closeup_camera()
                if not args.skip_views:
                    for label, angle in [('front', 0), ('quarter', 45), ('side', 90), ('back', 180)]:
                        aim(angle)
                        r['views'].append(shot(out/(label+'.png'), (args.size, args.size), args.samples))
                        write_report(target, r)
                if args.turntable:
                    r['turntable'] = turntable(scene, aim, out, args, r['clips'][render_clip])
                    r['turntable']['activeClip'] = render_clip
                    r['turntable']['camera'] = 'head' if args.closeup else 'full'
        r['status'] = 'passed'
    except Exception as error:
        r.update(status='failed', failure=type(error).__name__, reason=str(error))
        raise
    finally:
        r['seconds'] = round(time.perf_counter()-started, 4)
        write_report(target, r)


if __name__ == '__main__':
    os.umask(0o077)
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('--input', type=Path, required=True)
    p.add_argument('--out', type=Path, required=True)
    p.add_argument('--owner-only', action='store_true', required=True)
    p.add_argument('--receipt', type=Path)
    p.add_argument('--image', type=Path)
    p.add_argument('--side-image', type=Path)
    p.add_argument('--expect-bones', type=int)
    p.add_argument('--expect-controls', type=int)
    p.add_argument('--fbx-active', action='store_true')
    p.add_argument('--strict-fbx', action='store_true')
    p.add_argument('--skip-views', action='store_true')
    p.add_argument('--turntable', action='store_true')
    p.add_argument('--motion-name', help='Select an existing clip for offline stills and the orbit')
    p.add_argument('--closeup', action='store_true', help='Frame the actual bone-attached head geometry')
    p.add_argument('--denoise', action='store_true', help='Use the official Blender build with CPU OIDN')
    p.add_argument('--size', type=int, default=512, choices=[256, 384, 512, 640, 768, 1024])
    p.add_argument('--samples', type=int, default=10, choices=range(1, 65))
    run(p.parse_args(sys.argv[sys.argv.index('--')+1:]))
