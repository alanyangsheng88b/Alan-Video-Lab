"""Actual Blender CPU renderer for three solver-cache swatches.
Run blender -b -t 2 -P script -- blender.json xpbd.json output_directory.
Images are rendered from native numerical caches, not a browser recording.
"""
import bpy
from mathutils import Vector
import json
from pathlib import Path
import sys
import time

argv = sys.argv[sys.argv.index('--') + 1:]
reference, xpbd, output = map(Path, argv)
bref = json.loads(reference.read_text())
xdata = json.loads(xpbd.read_text())
output.mkdir(parents=True, exist_ok=True)
assert [r['frame'] for r in bref['frames']] == [r['frame'] for r in xdata['frames']]
bpy.ops.wm.read_factory_settings(use_empty=True)

def surface(name, rgba, roughness=.65):
    m = bpy.data.materials.new(name)
    m.diffuse_color = rgba
    m.use_nodes = True
    p = m.node_tree.nodes.get('Principled BSDF')
    p.inputs['Base Color'].default_value = rgba
    p.inputs['Roughness'].default_value = roughness
    return m

def pts(a):
    return a if isinstance(a[0], list) else [a[i:i+3] for i in range(0,len(a),3)]

rverts = pts(bref['frames'][0]['positions'])
tris = [bref['triangles'][i:i+3] for i in range(0, len(bref['triangles']),3)]
garment=surface('shared display material, no effect on physics',(.23,.34,.48,1),.78)
steel=surface('moving sphere collider',(.70,.20,.085,1),.27)
frame=surface('pin jig',(.18,.18,.19,1),.4)
swatches=[]
for k,x in enumerate((-.264,0,.264)):
    me=bpy.data.meshes.new('Measured sample vertices')
    me.from_pydata(rverts,[],tris);me.update();me.materials.append(garment)
    for p in me.polygons:p.use_smooth=True
    ob=bpy.data.objects.new('cloth-%s'%k,me);bpy.context.scene.collection.objects.link(ob);ob.location.x=x
    for i in [-1,1]:
        for j in [-1,1]:
            bpy.ops.mesh.primitive_uv_sphere_add(segments=12, ring_count=8, radius=.009, location=(x+i*.10,j*.10,-.004))
            bpy.context.object.data.materials.append(frame)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=24, ring_count=16, radius=.04)
    collider=bpy.context.object;collider.data.materials.append(steel)
    for p in collider.data.polygons:p.use_smooth=True
    swatches.append((ob,collider,x))

sc=bpy.context.scene
sc.world=bpy.data.worlds.new('Matte world');sc.world.use_nodes=True
sc.world.node_tree.nodes.get('Background').inputs['Color'].default_value=(.145,.17,.22,1)
sc.world.node_tree.nodes.get('Background').inputs['Strength'].default_value=.45
camera=bpy.data.objects.new('fixed comparison camera',bpy.data.cameras.new('orthographic'))
sc.collection.objects.link(camera);camera.location=(.0,-.26,.91)
camera.rotation_euler=(Vector((0,0,0))-camera.location).to_track_quat('-Z','Y').to_euler()
camera.data.type='ORTHO';camera.data.ortho_scale=.77;sc.camera=camera
for pos,power,size in [((-.22,.2,.43),35,.35),((.3,-.3,.32),8,.4)]:
    d=bpy.data.lights.new('area','AREA');d.energy=power;d.shape='DISK';d.size=size
    o=bpy.data.objects.new('area',d);sc.collection.objects.link(o);o.location=pos
    o.rotation_euler=(-o.location).to_track_quat('-Z','Y').to_euler()
sc.render.engine='CYCLES'
sc.cycles.device='CPU';sc.cycles.samples=5;sc.cycles.use_denoising=False
sc.render.resolution_x=780;sc.render.resolution_y=304;sc.render.resolution_percentage=100
sc.render.image_settings.file_format='PNG'
start=time.monotonic()
sequence=list(range(0,60,3))+[59]
for k,i in enumerate(sequence,1):
    b,x=bref['frames'][i],xdata['frames'][i]
    for (ob,c,xx),row in zip(swatches,[rverts,pts(b['positions']),pts(x['positions'])]):
        c.location=(xx,0,b['probeZmm']/1000)
        for v,p in zip(ob.data.vertices,row):v.co=p
        ob.data.update()
    sc.render.filepath=str(output/('cloth_%03d.png'%k))
    bpy.ops.render.render(write_still=True)
print(json.dumps({'engine':'Blender Cycles CPU','frames':len(sequence),'seconds':time.monotonic()-start,
                  'fixture':'identical probe; left off, middle Blender, right browser XPBD numerical cache',
                  'fpsSource':60,'stride':3}))
