"""Build an editable, non-destructive derivative of the four authorised asset locks."""
from collections import Counter
from math import radians, sin, cos, exp
import json
from pathlib import Path
import time

import bpy
import numpy as np
from mathutils import Matrix, Quaternion, Vector
from mathutils.kdtree import KDTree

from studio import reset, sha, lookdev, shot, save, view, write_report

# Same manifest as packages/alan-character-assets. Never guess a version from a filename.
MANIFEST_SHA256 = '6b691b3257746dc820f765323ed532e7f65ea81994116eba0b545ebbe6fb3c4e'
C = Matrix.Rotation(radians(90),4,'X')  # glTF (x,y,z) -> Blender (x,-z,y)
SLOTS = ('cap','shirt','shorts','leftShoe','rightShoe')
SHELL = 'Alan.G4.'
FIT = 'studioFit'


def source_files(source, quality, motion):
    manifest_file = source/'manifest.json'
    if quality not in ('low','medium','closeup') or sha(manifest_file)!=MANIFEST_SHA256:
        raise RuntimeError('Use a locked V11.3 G4 manifest and named tier')
    manifest = json.loads(manifest_file.read_text())
    ref = manifest['models'][quality]
    path = source/(ref['sha256']+'.glb')
    if path.stat().st_size != ref['bytes'] or sha(path)!=ref['sha256']:
        raise RuntimeError('Private G4 bytes differ from release')
    sample = json.loads(motion.read_text())
    if sample['source']!=ref['sha256'] or sample['quality']!=quality:
        raise RuntimeError('Mismatched local take')
    return path, manifest, sample


def array(verts):
    values = np.empty(len(verts)*3,dtype=np.float32)
    verts.foreach_get('co',values)
    return values.reshape(-1,3)


def topology(objects, manifest):
    # ARKit availability is measured from actual position deltas across all meshes,
    # not channel labels. Measure linear independence via the blockwise Gram matrix.
    channels = manifest['channels']
    gram = np.zeros((len(channels),len(channels)))
    maxdelta = np.zeros(len(channels))
    active = np.zeros(len(channels),dtype=int)
    report = {}
    for obj in objects:
        mesh = obj.data
        coords = array(mesh.vertices)
        if not np.isfinite(coords).all():
            raise ValueError('Non-finite mesh geometry')
        mesh.calc_loop_triangles()
        keys = mesh.shape_keys.key_blocks if mesh.shape_keys else None
        if keys:
            block, touched = [], []
            basis = array(keys[0].data)
            for i, channel in enumerate(channels):
                if channel not in keys:
                    continue
                delta = (array(keys[channel].data) - basis).astype(np.float64)
                mag = np.linalg.norm(delta,axis=1)
                maxdelta[i] = max(maxdelta[i], mag.max())
                active[i] += (mag>1e-7).sum()
                touched.append(i)
                block.append(delta.ravel())
            if touched:
                matrix = np.asarray(block)
                gram[np.ix_(touched,touched)] += matrix @ matrix.T
        if obj.find_armature() and obj.vertex_groups:
            totals = np.array([sum(g.weight for g in v.groups if obj.vertex_groups[g.group].name.startswith('mixamorig:')) for v in mesh.vertices])
            if np.max(np.abs(totals-1))>.001:
                raise RuntimeError(f'Unnormalized skin {obj.name}: {totals.min()}..{totals.max()}')
        # Edge counts on the imported, UV-split vertex stream are diagnostics, NOT holes.
        incidence = Counter(l.edge_index for l in mesh.loops)
        report[obj.name] = dict(vertices=len(coords),triangles=len(mesh.loop_triangles),
            quads=sum(len(poly.vertices)==4 for poly in mesh.polygons),
            splitBoundaryEdges=sum(n==1 for n in incidence.values()),
            multiFaceEdges=sum(n>2 for n in incidence.values()),
            degenerate=sum(t.area<1e-13 for t in mesh.loop_triangles),
            keys=keys.keys()[1:] if keys else [],
            skin=bool(obj.vertex_groups and obj.find_armature()))
    rank = int(np.linalg.matrix_rank(gram, tol=1e-12))
    if len(channels)!=52 or np.min(active)==0 or rank!=52:
        raise RuntimeError(f'ARKit nonzero {sum(active>0)} rank {rank}: {active}')
    return {'rank':rank,'meshes':report,'triangles':sum(o['triangles'] for o in report.values()),
            'channels':{name:{'movedVertices':int(active[i]),'maxDeltaMm':1000*maxdelta[i]}
                        for i,name in enumerate(channels)}}


def solo(obj):
    bpy.ops.object.select_all(action='DESELECT')
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj


def split_garments(body, memberships):
    # Never weld UV cuts or re-skin faces. Blender separates only complete islands.
    # Match within 10 µm, the SDK topology tolerance,, not world-space points from the posed character.
    parts = {}
    for name in SLOTS:
        selected = KDTree(len(memberships[name]))
        for index,(x,y,z) in enumerate(memberships[name]):
            selected.insert((x,-z,y),index)
        selected.balance()
        solo(body)
        bpy.ops.object.mode_set(mode='EDIT')
        bpy.ops.mesh.select_all(action='DESELECT')
        bpy.ops.object.mode_set(mode='OBJECT')
        hits = np.array([selected.find(v.co)[2]<1e-5 for v in body.data.vertices])
        if hits.sum()!=len(memberships[name]):
            raise RuntimeError(f'{name} membership drift {hits.sum()} vs {len(memberships[name])}')
        for poly in body.data.polygons:
            mask = hits[list(poly.vertices)]
            if mask.any() and not mask.all():
                raise RuntimeError(f'{name} cuts an island')
        body.data.vertices.foreach_set('select',hits)
        before = set(bpy.context.scene.objects)
        bpy.ops.object.mode_set(mode='EDIT')
        bpy.ops.mesh.separate(type='SELECTED')
        bpy.ops.object.mode_set(mode='OBJECT')
        garment, = set(bpy.context.scene.objects)-before
        garment.name = garment.data.name = SHELL+name
        garment['alanSlot'] = name
        if garment.data.shape_keys:
            # Reject unexpected facial influences on a garment instead of silently discarding.
            keys = garment.data.shape_keys.key_blocks
            basis = array(keys[0].data)
            if any(np.max(np.abs(array(k.data)-basis))>1e-7 for k in list(keys)[1:]):
                raise RuntimeError('Unexpected morph on '+name)
            garment.shape_key_clear()
        solo(garment)
        bpy.ops.object.material_slot_remove_unused()
        # Reconstitute the editable panel quads only where face angles and UVs agree.
        # This changes the panel diagonal choice on export, so it is a candidate not a replacement.
        bpy.ops.object.mode_set(mode='EDIT')
        bpy.ops.mesh.select_all(action='SELECT')
        bpy.ops.mesh.tris_convert_to_quads(face_threshold=.14,shape_threshold=.7,
            uvs=True,vcols=True,seam=True,sharp=True,materials=True)
        bpy.ops.object.mode_set(mode='OBJECT')
        parts[name] = garment
    return parts


def fold_keys(parts):
    # Sub-millimetre corrective creases on the actual independent garment shells.
    # Displace along a shared smooth radial direction to avoid tearing UV seams.
    # This is an editable fit key, not the native solver, and not a collision fix.
    for name in ('shirt','shorts'):
        obj = parts[name]
        obj.shape_key_add(name='Basis',from_mix=False)
        k = obj.shape_key_add(name=FIT,from_mix=False)
        for v in k.data:
            x,y,z = v.co
            if name=='shirt':
                front = exp(-((z-.397)/.034)**2 - ((y+.046)/.096)**2)
                delta = .0013 * front * sin((z-.396)*151 + abs(x)*24)
                radial = Vector((x,y-.044,0))
            else:
                inner = abs(x)-.067
                leg = exp(-((z-.267)/.034)**2 - ((y+.016)/.036)**2)
                delta = .001 * leg * sin((z-.267)*163 - inner*31)
                radial = Vector((inner if x>0 else -inner,y-.042,0))
            v.co += radial.normalized()*delta
        k.value = .65


def set_frame(arm, objects, snap, frame=None):
    world = {}
    for name,active in snap['joints'].items():
        x,y,z,w = active['q']
        world[name] = C @ Matrix.LocRotScale(Vector(active['p']),Quaternion((w,x,y,z)),None)
    for b in arm.pose.bones:
        if b.parent:
            localposed = world[b.parent.name].inverted() @ world[b.name]
            localrest = b.parent.bone.matrix_local.inverted() @ b.bone.matrix_local
        else:
            localposed = world[b.name]
            localrest = b.bone.matrix_local
        basis = localrest.inverted() @ localposed
        q = basis.to_quaternion()
        if b.rotation_quaternion.dot(q)<0:
            q.negate()
        b.rotation_quaternion = q
        # Never fit limbs by animated translations. Only hips carry the root.
        if not b.parent:
            b.location = basis.to_translation()
        if frame is not None:
            if not b.parent:
                b.keyframe_insert('location',frame=frame)
            b.keyframe_insert('rotation_quaternion',frame=frame)
    for obj in objects:
        if not obj.data.shape_keys or obj.name.startswith(SHELL):
            continue
        name = obj.data.name
        row = snap['weights'].get(name, snap['weights'].get(name+'_1'))
        if row is None:
            raise RuntimeError('No SDK mapping for '+name)
        for k in list(obj.data.shape_keys.key_blocks)[1:]:
            k.value = row.get(k.name,0)
            if frame is not None:
                k.keyframe_insert('value',frame=frame)
    bpy.context.view_layer.update()
    return max((bone.head-world[bone.name].translation).length for bone in arm.pose.bones)*1000


def import_actor(path,manifest,sample):
    s = reset('Alan G4 · editable panel study',sample['fps'])
    t = time.perf_counter()
    bpy.ops.import_scene.gltf(filepath=str(path),bone_heuristic='BLENDER',import_pack_images=True,
                              merge_vertices=False,guess_original_bind_pose=True)
    load = time.perf_counter()-t
    arm, = [o for o in s.objects if o.type=='ARMATURE']
    rig = {b.name:b.parent.name if b.parent else None for b in arm.data.bones}
    if len(rig)!=65 or rig!={i['name']:i['parent'] for i in manifest['rig']['joints']}:
        raise RuntimeError('Rig hierarchy drift')
    actor = [o for o in s.objects if o.type=='MESH' and o.name.startswith(('tripo_node_','Alan_'))]
    body, = [o for o in actor if o.name.startswith('tripo_node_')]
    stats = topology(actor,manifest)
    if stats['triangles'] != manifest['models'][sample['quality']]['triangles']:
        raise RuntimeError('Importer changed triangle count')
    print('Original',len(rig),stats['rank'],stats['triangles'],load,flush=True)
    parts = split_garments(body,sample['parts'])
    actor += list(parts.values())
    fold_keys(parts)
    study = topology(actor,manifest)
    if study['triangles']!=stats['triangles']:
        raise RuntimeError('Separation changed triangle count')
    err = set_frame(arm,actor,sample['expressions']['neutral'])
    print('Rest-pose mapping: maximum joint replay error mm',err,flush=True)
    if err > .25:
        raise RuntimeError('Rest rotation convention does not map to this Blender build')
    return s, arm, actor, {'source':sample['source'],'quality':sample['quality'],
                          'joints':rig,'importSeconds':load,'original':stats,'candidate':study}


def look_materials(actor):
    """Retain atlas/UVs. Give separate cloth slots actual independent BRDFs."""
    for obj in actor:
        slot = obj.get('alanSlot')
        if slot in SLOTS:
            source = obj.material_slots[0].material
            local = source.copy()
            local.name = 'Alan.'+slot+'.surface'
            obj.material_slots[0].material = local
            shader = local.node_tree.nodes.get('Principled BSDF')
            if shader:
                p = shader.inputs
                p['Roughness'].default_value = {'cap':.74,'shirt':.82,'shorts':.76}.get(slot,.54)
                p['Sheen Weight'].default_value = .10 if slot in ('shirt','shorts','cap') else .025
        for m in obj.data.materials:
            if not m or not m.use_nodes:
                continue
            shader = m.node_tree.nodes.get('Principled BSDF')
            if not shader:
                continue
            p = shader.inputs
            if m.name in ('Alan_V7_Pupil','Alan_V7_IrisChestnut','Alan_V7_IrisDarkRim'):
                p['Specular IOR Level'].default_value = .13
                p['Roughness'].default_value = .32
            if m.name=='Alan_V7_Catchlight':
                p['Emission Strength'].default_value = 1.8
            if m.name in ('tripo_mat_af9a3f0f','Alan_V7_SoftLid'):
                p['Subsurface Weight'].default_value = .07
                p['Subsurface Scale'].default_value = .0012
                p['Roughness'].default_value = .65
            if m.name=='Alan_OralInterior':
                m.use_backface_culling = True


def animate(s, arm, actor, sample):
    errors = []
    markers = {}
    s.frame_start = 1
    for i, (label, pose) in enumerate(sample['expressions'].items()):
        frame = 1+i*12
        markers[label] = frame
        s.timeline_markers.new(label,frame=frame)
        errors.append(set_frame(arm,actor,pose,frame))
    first = len(errors)*12+1
    s.timeline_markers.new('SDK walk',frame=first)
    for idx,snap in enumerate(sample['walk']):
        errors.append(set_frame(arm,actor,snap,first+idx))
    s.frame_end = first+len(sample['walk'])-1
    # Do not let cubic handle overshoot cause eyelid or joint spikes.
    for action in bpy.data.actions:
        for curve in action.fcurves:
            for point in curve.keyframe_points:
                point.interpolation = 'LINEAR' if point.co.x>=first else 'BEZIER'
                point.handle_left_type = point.handle_right_type = 'AUTO_CLAMPED'
    s.frame_set(1)
    if max(errors)>.5:
        raise RuntimeError(f'G4 capture replay differs by {max(errors)} mm')
    print('SDK replay over 43 poses, max joint distance (mm)',max(errors),flush=True)
    return {'expressions':markers,'walkStart':first,'walkFrames':len(sample['walk']),
            'maxJointMm':max(errors),'sourceSampleErrorsMm':errors, 'fps':s.render.fps}


def export_glb(dest, arm, actor):
    solo(arm)
    for o in actor:
        o.select_set(True)
        if o.parent and o.parent.type=='EMPTY':
            o.parent.select_set(True)
    result = bpy.ops.export_scene.gltf(filepath=str(dest),export_format='GLB',
        use_selection=True,export_yup=True,export_skins=True,export_morph=True,
        export_normals=True,export_morph_normal=False,export_try_sparse_sk=True,
        export_apply=False,export_leaf_bone=False,export_extras=True,
        export_animation_mode='SCENE',export_anim_scene_split_object=False,export_anim_slide_to_zero=True,
        export_frame_range=True,export_animations=True,
        export_force_sampling=True,export_morph_animation=True,
        export_lights=False,export_cameras=False,export_copyright='Alan · owner only')
    if 'FINISHED' not in result:
        raise RuntimeError('glTF exporter failed')
    return {'bytes':dest.stat().st_size,'sha256':sha(dest)}


def configure_viewports(s,arm):
    # Position the initial native viewport. No startup code or drivers required.
    solo(arm)
    for screen in bpy.data.screens:
        for a in screen.areas:
            if a.type!='VIEW_3D':
                continue
            v = a.spaces.active
            v.region_3d.view_location = (0,0,.5)
            v.region_3d.view_distance = 1.7
            v.region_3d.view_rotation = Quaternion((.758,-.0,.0,.0)).normalized() @ C.to_quaternion()
            v.region_3d.view_perspective = 'ORTHO'
            v.shading.color_type = 'TEXTURE'
            v.overlay.show_floor = False
    s.frame_set(1)


def run(source, quality, motion, out, render, denoise):
    path,manifest,sample = source_files(source,quality,motion)
    s,arm,actor,report = import_actor(path,manifest,sample)
    look_materials(actor)
    report['motion'] = animate(s,arm,actor,sample)
    report['textures'] = {i.name:list(i.size) for i in bpy.data.images if i.packed_file}
    if len(report['textures'])<2:
        raise RuntimeError('Source maps are not packed')
    lookdev()
    view((0,-2,.57),(0,0,.49),1.11)
    s.cycles.use_denoising = denoise
    s.cycles.samples = 16
    s.render.resolution_x,s.render.resolution_y = (768,896)
    s['assetScope'] = 'G4 editable candidate / not a replacement release'
    s['assetSource'] = sample['source']
    s['shaManifest'] = MANIFEST_SHA256
    configure_viewports(s,arm)
    if quality=='medium':
        save(out/'Alan-G4.blend')
        print('Master blend ready',flush=True)
    report['renders'] = []
    if render:
        views = {
            'front': ((0,-2,.57),(0,0,.49),1.11),
            'quarter': ((1.5,-1.5,.62),(0,0,.49),1.11),
            'side': ((2,0,.57),(0,0,.49),1.11),
            'back': ((0,2,.57),(0,0,.49),1.11),
            'face': ((0,-2,.755),(0,0,.745),.405),
            'garment': ((.65,-1.9,.61),(0,0,.427),.47),
        }
        if quality=='medium':
            for name in ('LeftHand','RightLeg'):
                origin = arm.pose.bones['mixamorig:'+name].head.copy()
                offset = Vector((.05,-.02,.036)) if name=='LeftHand' else Vector((0,0,0))
                views['hand' if name=='LeftHand' else 'joint'] = (
                    origin+Vector((.55,-1,.3)), origin+offset, .205)
        else:
            views = {k:views[k] for k in ('front','face')}
        for name,params in views.items():
            view(*params)
            size = (512,600) if name in ('front','quarter','side','back') else (512,432)
            s.frame_set(report['motion']['expressions']['smile'])
            report['renders'].append(shot(out/(name+'.png'),size,12))
            write_report(out/'audit.json',report)
        s.frame_set(1)
    report['glb'] = export_glb(out/'Alan-G4.glb',arm,actor)
    write_report(out/'audit.json',report)
    # Re-open both serialized forms. Check the actual moved vertices after glTF round-trip.
    if quality=='medium':
        bpy.ops.wm.open_mainfile(filepath=str(out/'Alan-G4.blend'),load_ui=False,use_scripts=False)
        reopened = bpy.context.scene
        if len([o for o in reopened.objects if o.get('alanSlot') in SLOTS])!=5:
            raise RuntimeError('Master did not preserve separate garments')
        if len([i for i in bpy.data.images if i.packed_file])<2:
            raise RuntimeError('Master lost packed images')
        report['master'] = {'sha256':sha(out/'Alan-G4.blend'),'bytes':(out/'Alan-G4.blend').stat().st_size}
    s = reset('GLB round trip', sample['fps'])
    bpy.ops.import_scene.gltf(filepath=str(out/'Alan-G4.glb'),bone_heuristic='BLENDER')
    arm, = [o for o in s.objects if o.type=='ARMATURE']
    if {b.name:b.parent.name if b.parent else None for b in arm.data.bones}!=report['joints']:
        raise RuntimeError('Lost hierarchy after GLB round trip')
    actors = [o for o in s.objects if o.type=='MESH' and not o.name.startswith('Icosphere')]
    report['roundtrip'] = topology(actors,manifest)
    if report['roundtrip']['triangles']!=report['candidate']['triangles']:
        raise RuntimeError('Roundtrip geometry mismatch')
    write_report(out/'audit.json',report)
