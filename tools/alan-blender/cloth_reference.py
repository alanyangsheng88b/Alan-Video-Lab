"""A reproducible swatch test with a fixed-path hand *proxy*, not actor footage."""
import time
import bpy
import numpy as np
from studio import reset, lookdev, tint, view, shot, save, write_report

N = 11
END = 60
RADIUS = .040
WIDTH = .200
THICKNESS = .002
RHO = .29
D_STEP = WIDTH/(N-1)


def swatch():
    verts = [(i*D_STEP - WIDTH/2, j*D_STEP - WIDTH/2, 0)
             for j in range(N) for i in range(N)]
    edge = [i for i in range(N*N) if i%N in (0,N-1) or i//N in (0,N-1)]
    tris = []
    for j in range(N-1):
        for i in range(N-1):
            k = j*N+i
            tris.extend([(k,k+1,k+1+N), (k,k+N+1,k+N)])
    m = bpy.data.meshes.new('Alan · woven shorts swatch')
    m.from_pydata(verts, [], tris)
    m.update()
    patch = bpy.data.objects.new('Pinned textile (SI)',m)
    bpy.context.scene.collection.objects.link(patch)
    patch.data.materials.append(tint('Woven graphite', (.065,.13,.25), .83))
    bpy.context.view_layer.objects.active = patch
    patch.select_set(True)
    rim = patch.vertex_groups.new(name='Seam')
    rim.add(edge, 1, 'REPLACE')
    c = patch.modifiers.new('Reference · cloth', 'CLOTH')
    c.point_cache.frame_start = 1
    c.point_cache.frame_end = END
    c.point_cache.use_disk_cache = False
    sim = c.settings
    sim.quality = 10
    sim.mass = RHO * WIDTH**2 / (N*N)
    sim.vertex_group_mass = rim.name
    sim.tension_stiffness = 24
    sim.compression_stiffness = 18
    sim.shear_stiffness = 8
    sim.bending_stiffness = .12
    sim.air_damping = .3
    sim.bending_damping = .12
    sim.tension_damping = sim.compression_damping = sim.shear_damping = .9
    col = c.collision_settings
    col.distance_min = THICKNESS/2
    col.collision_quality = 10
    col.use_collision = True
    col.use_self_collision = True
    col.self_distance_min = THICKNESS
    col.self_friction = 4
    col.friction = 4
    # Shadow only; evaluated contact metrics explicitly use the unmodified mid-surface.
    thick = patch.modifiers.new('Visible 2 mm section', 'SOLIDIFY')
    thick.thickness = THICKNESS
    thick.offset = 0
    thick.show_viewport = False
    return patch, c, np.array(tris), np.array(edge)


def press():
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=4, radius=RADIUS, location=(0,0,.055))
    probe = bpy.context.object
    probe.name = 'Palm surrogate · fixed radius 40 mm'
    probe.data.materials.append(tint('Inspection gold', (.98,.38,.07), .24, .4))
    for face in probe.data.polygons:
        face.use_smooth = True
    probe.modifiers.new('Palm collision', 'COLLISION')
    probe.collision.thickness_outer = THICKNESS/2
    probe.collision.thickness_inner = THICKNESS/2
    probe.collision.cloth_friction = 4  # native units, NOT calibrated Coulomb friction
    for frame, z in [(1,.055), (21,.024), (41,.055), (END,.055)]:
        probe.location.z = z
        probe.keyframe_insert('location',frame=frame)
    for fc in probe.animation_data.action.fcurves:
        for key in fc.keyframe_points:
            key.interpolation = 'LINEAR'
    return probe


def sampled(patch):
    mesh = patch.evaluated_get(bpy.context.evaluated_depsgraph_get()).data
    p = np.empty(len(mesh.vertices)*3, dtype=np.float32)
    mesh.vertices.foreach_get('co',p)
    if len(p)!=N*N*3 or not np.isfinite(p).all():
        raise RuntimeError('Topology drift or non-finite simulation')
    return p.astype(float).reshape(-1,3)


def frame_data(p, k, probe):
    center = np.array(probe.matrix_world.translation)
    expected = .024+.031*min(1,abs(k-21)/20)
    if np.linalg.norm(center - [0,0,expected]) > 1e-7:
        raise RuntimeError('The hand proxy diverged from its immutable path')
    gap = (np.linalg.norm(p-center,axis=-1).min()-RADIUS)*1000
    grid = p.reshape(N,N,3)
    strain = max(np.abs(np.linalg.norm(np.diff(grid, axis=ax),axis=-1)/D_STEP-1).max()
                 for ax in (0,1))
    return {'frame': k, 'time': (k-1)/60, 'positions': p.ravel().round(9).tolist(),
            'probeZmm': center[2]*1000, 'minGapMm': gap,
            'maxPenetrationMm': max(0., THICKNESS*500-gap),
            'peakStrain': strain, 'centerZmm': p[N*N//2,2]*1000}


def bake(out, render=True):
    s = reset('G4 · independent shorts fabric reference',60)
    s.frame_start, s.frame_end = 1, END
    s.gravity = (0,-9.81,0)
    patch, c, tris, edge = swatch()
    probe = press()
    s.frame_set(1)
    bpy.context.view_layer.objects.active = patch
    started = time.perf_counter()
    with bpy.context.temp_override(point_cache=c.point_cache,active_object=patch,object=patch):
        bpy.ops.ptcache.bake(bake=True)
    if not c.point_cache.is_baked:
        raise RuntimeError('Native cloth cache was not baked')
    seconds = time.perf_counter()-started
    frames = []
    for k in range(1,END+1):
        s.frame_set(k)
        p = sampled(patch)
        if k==1:
            anchors = p[edge]
        if np.max(np.abs(anchors - p[edge])) > .00005:
            raise RuntimeError('Pinned seam moved more than 0.05 mm')
        frames.append(frame_data(p,k,probe))
    if frames[20]['centerZmm'] > -8 or abs(frames[-1]['centerZmm']) > 4:
        raise RuntimeError('Swatch did not deflect or return after contact')
    report = {'schema': 'alan/cloth-reference/1', 'subject':'synthetic pinned swatch, not G4 wrist',
              'source': 'Blender Cloth '+bpy.app.version_string,
              'fps':60,'units':'m','plane':'XY','gravity':[0,-9.81,0],
              'vertexOrder':'x fastest, starts at (-0.1,-0.1,0)','triangles':tris.ravel().tolist(),
              'pinned':edge.tolist(), 'probeRadius':RADIUS,'thickness':THICKNESS,
              'arealDensity':RHO, 'normalClearance':THICKNESS/2,
              'native':{'massPerVertex':c.settings.mass,'quality':c.settings.quality,
                        'collisionQuality':c.collision_settings.collision_quality,
                        'contactFriction':probe.collision.cloth_friction,
                        'contactMargin':probe.collision.thickness_outer,
                        'clothMargin':c.collision_settings.distance_min,
                        'selfCollision':c.collision_settings.use_self_collision,
                        'tension':c.settings.tension_stiffness,'compression':c.settings.compression_stiffness,
                        'shear':c.settings.shear_stiffness,'bend':c.settings.bending_stiffness},
              'solveSeconds':seconds,'frames':frames}
    write_report(out/'cloth.json',report)
    print('Native cloth: ',seconds,'seconds; displacement',frames[20]['centerZmm'],'mm',flush=True)
    lookdev(.23,ground=False)
    view((.35,-.1,.125),(0,0,.006),.258)
    s.frame_set(21)
    if render:
        report['renders'] = []
        for k in (1,21,60):
            s.frame_set(k)
            report['renders'].append(shot(out/f'cloth-{k}.png',(480,360),12))
        write_report(out/'cloth.json',report)
    s.frame_set(21)
    save(out/'contact.blend')
    # Prove embedded cache and random access survive a new file open.
    bpy.ops.wm.open_mainfile(filepath=str(out/'contact.blend'),load_ui=False,use_scripts=False)
    patch = bpy.data.objects['Pinned textile (SI)']
    if not patch.modifiers[0].point_cache.is_baked:
        raise RuntimeError('Reopened file lost the cloth cache')
    for k in (42,21,1,60,11):
        bpy.context.scene.frame_set(k)
        if not np.allclose(sampled(patch).ravel(),frames[k-1]['positions'],atol=1e-8,rtol=0):
            raise RuntimeError(f'Reopened cloth cache diverged on frame {k}')
    report['reopenVerified'] = True
    write_report(out/'cloth.json',report)
