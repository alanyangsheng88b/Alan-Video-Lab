"""Offline verification of *generated* G4-derived image avatars, not raw-photo inference.

Run from the repo via: OPENBLAS_NUM_THREADS=1 blender -b --factory-startup
--disable-autoexec -t 3 --python-exit-code 1 -P tools/alan-blender/image_avatar_roundtrip.py
-- --input ACTOR.glb --manifest RECEIPT.json --g4-manifest LOCKED/manifest.json
--out NEW_PRIVATE_DIR --owner-only [--image PICTURE] [--samples 12] [--size 640] [--fbx-active].

Add --denoise on the pinned official OIDN build. --turntable uses FFmpeg for
a 20 fps CPU Cycles MP4. --expressive-wave adds authored, editable face keys
to the first named wave. No retiming or forced-alignment claim.
Use only owner-approved generated assets with the studio's alan-image-avatar/1
receipt, including template tier, imageSha256 and glbSha256 (lowercase hex). The image digest is
a caller declaration unless --image independently verifies the local bytes.
The original image is never opened in Blender, embedded or written to output.
A receipt binds bytes, not rights or proof that an image generated a mesh.
"""
import argparse
import hashlib
from collections import Counter
from math import ceil, cos, radians, sin
import json
import os
from pathlib import Path
import tempfile
import re
import struct
import subprocess
import sys
import time

import bpy
import numpy as np
from mathutils import Matrix, Vector

sys.dont_write_bytecode = True
HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
FPS = 60  # exact eighth-of-clip check points for 1.2 / 2.4 / 2.8 / 3.2 s motions
sys.path.insert(0, str(HERE))
from g4 import MANIFEST_SHA256, array
from studio import reset, sha, lookdev, view, shot, save, write_report


def check(ok, message):
    if not ok:
        raise ValueError(message)


def joint(name):
    # GLTFLoader strips the colon for PropertyBinding. Compare semantics;
    # don't rename bones, break existing F-curves, or rewrite the bind pose.
    return re.sub(r'^mixamorig:?', '', name) if name else None


def preflight(path):
    """Bounded, self-contained binary glTF only; not a general glTF sandbox."""
    length = path.stat().st_size
    check(32 <= length <= 256*1024*1024, 'Invalid GLB size')
    with path.open('rb') as stream:
        magic, version, size, n, kind = struct.unpack('<4sIII4s', stream.read(20))
        check((magic, version, size, kind) == (b'glTF', 2, length, b'JSON')
              and n % 4 == 0 and n <= min(8*1024*1024, length-28), 'Invalid GLB header')
        doc = json.loads(stream.read(n))
        binary, kind = struct.unpack('<I4s', stream.read(8))
        check(binary+n+28 == length and kind == b'BIN\0', 'Invalid GLB body')
    buffers = doc.get('buffers', [])
    check(len(buffers) == 1 and 'uri' not in buffers[0]
          and 0 <= binary-buffers[0]['byteLength'] <= 3, 'External buffer or size mismatch')
    for b in doc.get('bufferViews', []):
        check(b['buffer'] == 0 and b.get('byteOffset', 0) >= 0 and b['byteLength'] > 0
              and b.get('byteOffset', 0)+b['byteLength'] <= buffers[0]['byteLength'],
              'Invalid buffer view')
    for image in doc.get('images', []):
        check('uri' not in image and 0 <= image['bufferView'] < len(doc['bufferViews']),
              'Expected embedded texture')
    clips = [c.get('name') for c in doc.get('animations', [])]
    check(clips and all(clips) and len(set(clips)) == len(clips), 'Expected named motion clips')
    check(doc.get('skins') and doc.get('meshes'), 'Missing rigged character')
    return clips


def actors():
    scene = bpy.context.scene
    rig, = [o for o in scene.objects if o.type == 'ARMATURE']
    controls = {b.custom_shape for b in rig.pose.bones if b.custom_shape}
    meshes = [o for o in scene.objects if o.type == 'MESH' and o not in controls
              and not o.get('alanStudioRenderOnly')]
    return rig, meshes


def inspect_actor(locked):
    """Evaluate all nonzero deltas, not just morph target names or key counts."""
    rig, meshes = actors()
    hierarchy = {joint(b.name): joint(b.parent.name) if b.parent else None for b in rig.data.bones}
    check(len(rig.data.bones) == len(hierarchy) == 65 and
          hierarchy == {joint(j['name']): joint(j['parent']) for j in locked['rig']['joints']},
          'Skeleton or parent hierarchy incompatible with G4')
    names = locked['channels']
    gram = np.zeros((len(names), len(names)), dtype=np.float64)
    moved, peak = Counter(), Counter()
    total = weighted = max_error = 0
    details = {}
    for obj in meshes:
        mesh = obj.data
        check(len(mesh.vertices) > 0 and np.isfinite(array(mesh.vertices)).all(),
              'Empty or nonfinite mesh: '+obj.name)
        mesh.calc_loop_triangles()
        incidence = Counter(loop.edge_index for loop in mesh.loops)
        total += len(mesh.loop_triangles)
        entry = dict(triangles=len(mesh.loop_triangles), vertices=len(mesh.vertices),
                     splitBoundaryEdges=sum(n == 1 for n in incidence.values()),
                     multiFaceEdges=sum(n > 2 for n in incidence.values()),
                     degenerate=sum(t.area < 1e-13 for t in mesh.loop_triangles))
        details[obj.name] = entry
        if any(m.type == 'ARMATURE' and m.object == rig for m in obj.modifiers):
            groups = {g.index for g in obj.vertex_groups if g.name in rig.data.bones}
            sums = np.asarray([sum(w.weight for w in v.groups if w.group in groups)
                               for v in mesh.vertices])
            error = float(np.max(np.abs(sums-1)))
            check(error <= 0.001, 'Missing or unnormalized skin: '+obj.name)
            entry['maxWeightError'] = error
            max_error = max(error, max_error)
            weighted += len(sums)
        keys = mesh.shape_keys.key_blocks if mesh.shape_keys else None
        if not keys:
            continue
        basis = array(keys[0].data)
        present, rows = [], []
        for i, name in enumerate(names):
            if name not in keys:
                continue
            delta = (array(keys[name].data)-basis).astype(np.float64)
            mag = np.linalg.norm(delta, axis=1)
            check(np.isfinite(mag).all(), 'Nonfinite shape key')
            moved[name] += int(np.count_nonzero(mag > 1e-7))
            peak[name] = max(peak[name], float(mag.max()))
            present.append(i)
            rows.append(delta.ravel())
        if rows:
            matrix = np.asarray(rows)
            gram[np.ix_(present, present)] += matrix @ matrix.T
    rank = int(np.linalg.matrix_rank(gram, tol=1e-12))
    check(weighted > 0 and len(names) == rank == 52 and all(moved[n] for n in names),
          f'Expected nonempty skin and 52 independent position channels, got rank {rank}')
    return dict(bones=len(hierarchy), hierarchy=hierarchy, triangles=total, meshes=details,
                skinnedVertices=weighted, maxWeightError=max_error, positionRank=rank,
                channels={n:dict(movedVertices=moved[n], peakLocalDelta=peak[n]) for n in names},
                packedMaps=sum(bool(i.packed_file) for i in bpy.data.images))


def probe_motion(names):
    """Sample native NLA actions one at a time, check joint and evaluated mesh motion."""
    scene = bpy.context.scene
    rig, meshes = actors()
    primary = max((o for o in meshes if any(m.type == 'ARMATURE' for m in o.modifiers)),
                  key=lambda o: len(o.data.vertices))
    animated = [o.animation_data for o in [*scene.objects, *bpy.data.shape_keys]
                if o.animation_data and o.animation_data.nla_tracks]
    prev = [x.action for x in animated]
    keys = [k for mesh in meshes if mesh.data.shape_keys
            for k in list(mesh.data.shape_keys.key_blocks)[1:]]
    report, positions = {}, {}
    rest = [b.matrix_basis.copy() for b in rig.pose.bones]
    initial = [k.value for k in keys]
    try:
        for clip in names:
            for b in rig.pose.bones:
                b.matrix_basis = Matrix.Identity(4)
            for k in keys:
                k.value = 0
            frames = []
            for ad in animated:
                track = ad.nla_tracks.get(clip)
                ad.action = track.strips[0].action if track and track.strips else None
                if ad.action:
                    frames.extend(ad.action.frame_range)
            check(frames and max(frames) > min(frames), 'No animated frames: '+clip)
            locations, samples, weights = [], [], []
            for frame in np.linspace(min(frames), max(frames), 9):
                scene.frame_set(int(frame), subframe=float(frame % 1))
                graph = bpy.context.evaluated_depsgraph_get()
                arm = rig.evaluated_get(graph)
                obj = primary.evaluated_get(graph)
                locations.append([tuple(arm.matrix_world @ b.head)
                                  for b in sorted(arm.pose.bones, key=lambda p: joint(p.name))])
                verts = array(obj.data.vertices)[::19]
                samples.append(verts @ np.asarray(obj.matrix_world.to_3x3()).T
                               + np.asarray(obj.matrix_world.translation))
                weights.append([k.value for k in keys])
            def motion(data):
                return float(np.linalg.norm(np.asarray(data)-data[0], axis=2).max()*1000)
            span = motion(samples)
            travel = motion(locations)
            change = float(np.ptp(np.asarray(weights), axis=0).max())
            check(np.isfinite([span, travel, change]).all() and max(span, travel) > 0.001,
                  'No measured position motion in '+clip)
            positions[clip] = np.asarray(locations)
            report[clip] = dict(startFrame=min(frames), endFrame=max(frames),
                                seconds=(max(frames)-min(frames))/scene.render.fps,
                                maxSampledSkinTravelMm=span, maxJointTravelMm=travel,
                                maxShapeKeyRange=change, samples=9)
    finally:
        for ad, action in zip(animated, prev):
            ad.action = action
        for b, mat in zip(rig.pose.bones, rest):
            b.matrix_basis = mat
        for k, value in zip(keys, initial):
            k.value = value
        scene.frame_set(0)
    return report, positions


def load(path):
    scene = reset('Alan V2 · Image avatar / G4 fit', fps=FPS)
    scene.frame_start = 0
    check('FINISHED' in bpy.ops.import_scene.gltf(filepath=str(path), bone_heuristic='BLENDER',
          import_pack_images=True, merge_vertices=False, guess_original_bind_pose=True),
          'GLB import failed')
    scene.frame_set(0)
    return scene


def select_actor():
    rig, meshes = actors()
    bpy.ops.object.select_all(action='DESELECT')
    bpy.context.view_layer.objects.active = rig
    for o in [*meshes, rig]:
        while o:
            o.select_set(True)
            o = o.parent


def export(path):
    select_actor()
    check('FINISHED' in bpy.ops.export_scene.gltf(
        filepath=str(path), export_format='GLB', use_selection=True,
        export_yup=True, export_skins=True, export_apply=False, export_leaf_bone=False,
        export_all_influences=True, export_normals=True, export_morph=True,
        export_morph_normal=False, export_try_sparse_sk=True, export_animations=True,
        export_animation_mode='ACTIONS', export_anim_single_armature=False,
        export_frame_range=False, export_force_sampling=True, export_morph_animation=True,
        export_lights=False, export_cameras=False, export_extras=True,
        export_copyright='Alan · owner-only derivative'), 'GLB export failed')


def fbx_diffuse():
    """Bake glTF image × constant to RGB for FBX's single-link diffuse slot."""
    count = 0
    for material in bpy.data.materials:
        tree = material.node_tree
        if not tree:
            continue
        shader = next((n for n in tree.nodes if n.type == 'BSDF_PRINCIPLED'), None)
        if not shader or not shader.inputs['Base Color'].is_linked:
            continue
        port = shader.inputs['Base Color']
        mix = port.links[0].from_node
        if not (mix.type == 'MIX' and mix.data_type == 'RGBA' and mix.blend_type == 'MULTIPLY'
                and mix.inputs[6].is_linked and not mix.inputs[7].is_linked):
            continue
        node = mix.inputs[6].links[0].from_node
        if node.type != 'TEX_IMAGE':
            continue
        src = node.image
        rgba = np.empty(len(src.pixels), dtype=np.float32)
        src.pixels.foreach_get(rgba)
        tint = np.asarray(mix.inputs[7].default_value[:3], dtype=np.float32)
        factor = float(mix.inputs['Factor'].default_value)
        rgba.reshape(-1, 4)[:, :3] *= (1-factor) + factor*tint
        img = bpy.data.images.new('FBX diffuse '+str(count), *src.size, alpha=True)
        img.pixels.foreach_set(rgba)
        img.update()
        img.pack()
        node.image = img
        tree.links.new(node.outputs['Color'], port)
        count += 1
    return count


def expressive_wave(clips, scene):
    """Opt-in, artistic shape-key pass on an otherwise face-static wave only."""
    check(next(iter(clips)) == 'wave', 'Expected wave as first active clip')
    end = int(clips['wave']['endFrame'])
    check(end > 0 and not clips['wave']['maxShapeKeyRange'], 'Will not override an animated face')
    curves = {
        'mouthSmileLeft': .68, 'mouthSmileRight': .62, 'cheekSquintLeft': .27,
        'cheekSquintRight': .25, 'browOuterUpLeft': .17, 'browOuterUpRight': .12,
        'jawOpen': .16, 'eyeSquintLeft': .12, 'eyeSquintRight': .10,
        'eyeBlinkLeft': .98, 'eyeBlinkRight': .96,
    }
    smile = [(0, 0), (.14, .58), (.33, 1), (.72, .88), (.95, .12), (1, 0)]
    blink = [(0, 0), (.102, 0), (.132, 1), (.147, 1), (.196, 0), (1, 0)]
    animated = set()
    for obj in actors()[1]:
        keys = obj.data.shape_keys
        if not keys or not any(name in keys.key_blocks for name in curves):
            continue
        check(not keys.animation_data, 'Existing shape action; cannot safely add a take')
        for name, target in curves.items():
            key = keys.key_blocks.get(name)
            if not key:
                continue
            origin = key.value
            for t, weight in blink if name.startswith('eyeBlink') else smile:
                key.value = origin+(target-origin)*weight
                key.keyframe_insert('value', frame=round(end*t))
            animated.add(name)
        ad = keys.animation_data
        action = ad.action
        action.name = 'wave · '+obj.name
        for fc in action.fcurves:
            for k in fc.keyframe_points:
                k.handle_left_type = k.handle_right_type = 'AUTO_CLAMPED'
        track = ad.nla_tracks.new()
        track.name = 'wave'
        track.strips.new(action.name, 0, action)
        track.mute = track.lock = True
    check(set(curves) == animated, 'Missing wave controls')
    scene.frame_set(0)
    return sorted(animated)


def packed_payloads():
    # Blender may instantiate the same FBX image twice for different shader
    # sockets. Compare actual embedded map payloads, not datablock counts.
    return {hashlib.sha256(n.image.packed_file.data).hexdigest()
            for m in bpy.data.materials if m.users and m.node_tree
            for n in m.node_tree.nodes
            if n.type == 'TEX_IMAGE' and n.image and n.image.packed_file}


def fbx_roundtrip(master, dest, reference, positions, locked):
    """Exchange test: one baked take only, not FBX material or application parity."""
    check('FINISHED' in bpy.ops.wm.open_mainfile(filepath=str(master), load_ui=False,
                                                use_scripts=False), 'Cannot restore master')
    select_actor()
    original = packed_payloads()
    baked = fbx_diffuse()
    expected = packed_payloads()
    check(len(original) == len(expected) == reference['source']['packedMaps'],
          'Missing or unreferenced source map')
    for i, image in enumerate(bpy.data.images):
        if image.packed_file:
            # glTF imports may leave identical blank paths. FBX deduplicates these
            # by path, silently dropping all packed payloads except the first.
            suffix = {'JPEG': 'jpg', 'PNG': 'png'}[image.file_format]
            image.filepath_raw = f'//avatar-map-{i}.{suffix}'
    # The FBX plugin emits absolute image paths even with embedded content.
    # Use an anonymous staging folder; do not expose owner source paths.
    with tempfile.TemporaryDirectory(prefix='avatar-fbx-') as temp:
        stage = Path(temp)/'Avatar.fbx'
        # Blender also records bpy.data.filepath as Original|ApplicationNativeFile.
        # Change the current file in memory without replacing the editable master.
        check('FINISHED' in bpy.ops.wm.save_as_mainfile(filepath=str(stage.with_suffix('.blend')),
                                                        relative_remap=False, compress=False),
              'Could not stage anonymized FBX master')
        check('FINISHED' in bpy.ops.export_scene.fbx(
            filepath=str(stage), use_selection=True, add_leaf_bones=False,
            use_mesh_modifiers=False, use_armature_deform_only=False,
            bake_anim=True, bake_anim_use_all_bones=True, bake_anim_use_nla_strips=False,
            bake_anim_use_all_actions=False, bake_anim_simplify_factor=0.0,
            path_mode='COPY', embed_textures=True), 'FBX export failed')
        payload = stage.read_bytes()
        check(os.fsencode(master) not in payload, 'FBX leaked master path')
        dest.write_bytes(payload)
    scene = reset('Active FBX take', fps=FPS)
    check('FINISHED' in bpy.ops.import_scene.fbx(filepath=str(dest), use_image_search=False,
                                                anim_offset=0), 'FBX re-import failed')
    rig, _ = actors()
    stats = inspect_actor(locked)
    check(stats['triangles'] == reference['source']['triangles'] and
          packed_payloads() == expected, 'FBX lost triangles or changed packed maps')
    clip = next(iter(positions))
    source = reference['clips'][clip]
    action = rig.animation_data.action
    check(action and abs(action.frame_range[1]-source['endFrame']) <= 1.0,
          'FBX did not retain the active action')
    samples = []
    for frame in np.linspace(source['startFrame'], source['endFrame'], 9):
        scene.frame_set(int(frame), subframe=float(frame % 1))
        arm = rig.evaluated_get(bpy.context.evaluated_depsgraph_get())
        samples.append([tuple(arm.matrix_world @ b.head)
                        for b in sorted(arm.pose.bones, key=lambda p: joint(p.name))])
    drift = float(np.linalg.norm(np.asarray(samples)-positions[clip], axis=2).max()*1000)
    check(drift < 2.0, f'FBX joint drift {drift:.3f} mm')
    return dict(sha256=sha(dest), bytes=dest.stat().st_size, activeClip=clip, bakedTints=baked,
                bones=stats['bones'], positionRank=stats['positionRank'],
                triangles=stats['triangles'], packedMaps=len(expected), mapBlocks=stats['packedMaps'],
                maxWeightError=stats['maxWeightError'], maxSampledJointDriftMm=drift,
                scope='Blender FBX 7.4 re-import, one active clip only; no DCC or PBR parity claim.')


def setup_camera(scene):
    rig, meshes = actors()
    graph = bpy.context.evaluated_depsgraph_get()
    points = []
    for mesh in meshes:
        obj = mesh.evaluated_get(graph)
        verts = array(obj.data.vertices)
        points.append(verts @ np.asarray(obj.matrix_world.to_3x3()).T
                      + np.asarray(obj.matrix_world.translation))
    coords = np.vstack(points)
    lo, hi = coords.min(axis=0), coords.max(axis=0)
    center = Vector((lo+hi)/2)
    height = float(hi[2]-lo[2])
    check(0.1 < height < 10, 'Unexpected SI scale')
    span = max(height, float(np.linalg.norm((hi-lo)[:2])))*1.15
    lookdev(scale=height)
    floor = scene.objects['Studio floor (render only)']
    floor['alanStudioRenderOnly'] = True
    floor.location.z = lo[2]-.001
    def aim(degrees):
        a = radians(degrees)
        view(center+Vector((sin(a), -cos(a), .03))*(2.5*height), center, span)
    aim(0)
    bpy.ops.object.select_all(action='DESELECT')
    rig.select_set(True)
    bpy.context.view_layer.objects.active = rig
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type == 'VIEW_3D':
                v = area.spaces.active
                v.region_3d.view_location = center
                v.region_3d.view_distance = span*1.25
                v.region_3d.view_rotation = scene.camera.rotation_euler.to_quaternion()
                v.region_3d.view_perspective = 'ORTHO'
                v.shading.color_type = 'TEXTURE'
    return aim, height


def turntable(scene, aim, out, args, clip):
    """Capture the native active take through Cycles; never rotate a still image."""
    rate = 20
    count = max(1, round(clip['seconds']*rate))
    check(10 <= count <= 240, 'Unexpected turntable length')
    size = min(512, args.size)
    dest = out/'Orbit.mp4'
    with tempfile.TemporaryDirectory(dir=out) as folder:
        for i in range(count):
            frame = clip['startFrame'] + (clip['endFrame']-clip['startFrame'])*i/count
            scene.frame_set(int(frame), subframe=frame % 1)
            aim(360*i/count)
            shot(Path(folder)/f'frame-{i:04}.png', (size, size), min(args.samples, 5))
        subprocess.run(['ffmpeg', '-nostdin', '-loglevel', 'error', '-n',
                        '-framerate', str(rate), '-i', str(Path(folder)/'frame-%04d.png'),
                        '-an', '-map_metadata', '-1', '-c:v', 'libx264', '-crf', '15',
                        '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-threads', '2',
                        str(dest)], check=True, timeout=180)
    return dict(frames=count, fps=rate, width=size, height=size,
                samples=min(args.samples, 5), sha256=sha(dest), bytes=dest.stat().st_size,
                mode='Offline CPU Cycles, orbit over the active action')


def run(args):
    check(bpy.app.background and tuple(bpy.app.version) == (4, 3, 2),
          'Use the project-pinned Blender 4.3.2 in background mode')
    check('--disable-autoexec' in sys.argv[:sys.argv.index('--')], 'Disable automatic scripts')
    for p in [args.input, args.manifest, args.g4_manifest, args.out, args.image]:
        if p:
            check(p.is_absolute() and not p.resolve().is_relative_to(ROOT),
                  'Use absolute private paths outside the checkout')
    check(sha(args.g4_manifest) == MANIFEST_SHA256, 'Unexpected G4 manifest')
    locked = json.loads(args.g4_manifest.read_bytes())
    check(args.manifest.stat().st_size < 1024*1024, 'Receipt size')
    receipt = json.loads(args.manifest.read_bytes())
    check(receipt['provider'] == 'cpu-parametric' and
          re.fullmatch('[a-f0-9]{64}', receipt['imageSha256']), 'Invalid provenance receipt')
    tier = {'low': 'low', 'medium': 'medium', 'high': 'closeup'}.get(receipt.get('quality'))
    check(receipt.get('spec') == 'alan-image-avatar/1' and tier and
          receipt.get('templateSha256') == locked['models'][tier]['sha256'],
          'Unexpected image-avatar template or schema')
    digest = sha(args.input)
    check(receipt['glbSha256'] == digest, 'GLB digest mismatch')
    check(digest not in {m['sha256'] for m in locked['models'].values()},
          'Do not present the original G4 as an image derivative')
    if args.image:
        check(sha(args.image) == receipt['imageSha256'], 'Input image digest mismatch')
    clips = preflight(args.input)
    out = args.out
    out.mkdir(mode=0o700, exist_ok=False)
    report = dict(status='started', blender=bpy.app.version_string, renderDevice='CPU',
                  fps=FPS, denoise=args.denoise, provider=receipt['provider'], glbSha256=digest, imageSha256=receipt['imageSha256'],
                  imageBytesVerified=bool(args.image), lockedManifest=MANIFEST_SHA256,
                  templateSha256=receipt.get('templateSha256'), tier=receipt.get('quality'),
                  scope='Owner-only G4 fit. Shape rank is not semantic or identity accuracy. '
                        'UV splits are not evidence of a hole. No cloth, FBX or VRM certification.',
                  views=[])
    summary = out/'audit.json'
    started = time.perf_counter()
    try:
        scene = load(args.input)
        report['source'] = inspect_actor(locked)
        report['clips'], positions = probe_motion(clips)
        if args.expressive_wave:
            report['inputClips'] = report['clips']
            report['authoredWaveControls'] = expressive_wave(report['clips'], scene)
            report['clips'], positions = probe_motion(clips)
            check(report['clips']['wave']['maxShapeKeyRange'] > .2, 'No visible wave shape keys')
        scene.frame_end = ceil(report['clips'][clips[0]]['endFrame'])
        scene['alanImageDigest'] = receipt['imageSha256']
        scene['alanSourceGLB'] = digest
        scene['alanProvider'] = receipt['provider']
        scene.render.resolution_x = scene.render.resolution_y = args.size
        scene.cycles.samples = args.samples
        scene.cycles.use_denoising = args.denoise
        aim, report['posedHeightM'] = setup_camera(scene)
        master, result = out/'Avatar.blend', out/'Avatar.glb'
        save(master)
        report['master'] = dict(bytes=master.stat().st_size, sha256=sha(master))
        write_report(summary, report)
        if not args.skip_views:
            for name, degrees in [('front', 0), ('quarter', 45), ('side', 90), ('back', 180)]:
                aim(degrees)
                report['views'].append(shot(out/(name+'.png'), (args.size, args.size), args.samples))
                write_report(summary, report)
        if args.turntable:
            report['turntable'] = turntable(scene, aim, out, args, report['clips'][clips[0]])
            write_report(summary, report)
        check('FINISHED' in bpy.ops.wm.open_mainfile(filepath=str(master), load_ui=False,
                                                    use_scripts=False), 'Cannot reopen master')
        report['reopened'] = inspect_actor(locked)
        check(report['reopened'] == report['source'], 'Editable master changed geometry or maps')
        report['reopenedClips'], _ = probe_motion(clips)
        export(result)
        report['roundtripFile'] = dict(bytes=result.stat().st_size, sha256=sha(result))
        check(set(preflight(result)) == set(clips), 'Exported motion set differs')
        load(result)
        report['roundtrip'] = inspect_actor(locked)
        check(report['roundtrip']['triangles'] == report['source']['triangles'],
              'Round trip changed triangle count')
        report['roundtripClips'], decoded = probe_motion(clips)
        for name, before in report['clips'].items():
            after = report['roundtripClips'][name]
            drift = float(np.linalg.norm(positions[name]-decoded[name], axis=2).max()*1000)
            after['maxSampledJointDriftMm'] = drift
            check(abs(before['seconds']-after['seconds']) <= 1/FPS+1e-5, 'Duration drift: '+name)
            check(abs(after['maxShapeKeyRange']-before['maxShapeKeyRange']) < .05,
                  'Facial animation changed: '+name)
            check(drift < 2.0, f'{name} joint sample drifted {drift:.3f} mm')
        if args.fbx_active:
            report['fbx'] = fbx_roundtrip(master, out/'Avatar-active.fbx', report, positions, locked)
        report['status'] = 'passed'
    except Exception as exc:
        report.update(status='failed', failure=type(exc).__name__)
        raise
    finally:
        report['seconds'] = round(time.perf_counter()-started, 4)
        write_report(summary, report)


if __name__ == '__main__':
    os.umask(0o077)
    p = argparse.ArgumentParser(description=__doc__)
    for field in ['input', 'manifest', 'g4-manifest', 'out']:
        p.add_argument('--'+field, type=Path, required=True)
    p.add_argument('--image', type=Path)
    p.add_argument('--owner-only', action='store_true', required=True)
    p.add_argument('--skip-views', action='store_true')
    p.add_argument('--fbx-active', action='store_true')
    p.add_argument('--expressive-wave', action='store_true')
    p.add_argument('--denoise', action='store_true', help='Use official build with CPU OIDN')
    p.add_argument('--turntable', action='store_true', help='Also render a full orbit over the first clip')
    p.add_argument('--size', type=int, default=640, choices=[256, 384, 512, 640, 768, 1024])
    p.add_argument('--samples', type=int, default=12, choices=range(1, 65))
    run(p.parse_args(sys.argv[sys.argv.index('--')+1:]))
