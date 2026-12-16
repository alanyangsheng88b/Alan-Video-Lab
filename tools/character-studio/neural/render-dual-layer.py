"""Render neutral, speech gesture and wave using a single stationary camera."""
import sys
from pathlib import Path
import bpy
from mathutils import Vector

folder = Path(sys.argv[sys.argv.index('--')+1]).resolve()
native = '--native' in sys.argv
if native:
    bpy.ops.wm.open_mainfile(filepath=str(folder/'animated.blend'),load_ui=False,use_scripts=False)
else:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.render.fps=20
    bpy.ops.import_scene.gltf(filepath=str(folder/'animated.glb'))
scene=bpy.context.scene
rig,=[o for o in scene.objects if o.type=='ARMATURE']
model,=[o for o in scene.objects if o.type=='MESH' and o.data.uv_layers and o.modifiers]
for o in scene.objects:
    if o.type=='MESH' and o!=model:o.hide_render=True
for track in rig.animation_data.nla_tracks:track.mute=True
rig.animation_data.action=None
scene.frame_set(0)
v=[model.matrix_world@Vector(c) for c in model.bound_box]
height=max(q.z for q in v)-min(q.z for q in v)
target=sum(v, Vector((0,0,0)))/len(v)
scene.render.engine='CYCLES'
scene.cycles.device='CPU'
scene.cycles.use_animated_seed=False
scene.cycles.use_adaptive_sampling=False
scene.cycles.samples=6
scene.cycles.use_denoising=False
scene.cycles.max_bounces=3
scene.world=bpy.data.worlds.new('Neutral')
scene.world.use_nodes=True
bg=scene.world.node_tree.nodes.get('Background')
bg.inputs[0].default_value=(.28,.34,.5,1)
bg.inputs[1].default_value=.60
scene.render.resolution_x=scene.render.resolution_y=384
scene.render.resolution_percentage=100
scene.render.image_settings.file_format='PNG'
for xyz,power in [((-1,-1.3,1),75),((1,-1,.6),35),((.5,1,.8),52)]:
    lamp=bpy.data.lights.new('Softbox','AREA')
    lamp.energy=power*height**2
    lamp.size=height*1.5
    light=bpy.data.objects.new(lamp.name,lamp)
    scene.collection.objects.link(light)
    light.location=target+Vector(xyz)*height
    light.rotation_euler=(target-light.location).to_track_quat('-Z','Y').to_euler()
cam=bpy.data.cameras.new('Constant review')
cam.type='ORTHO'
cam.ortho_scale=height*1.35
cam.clip_start=.001
c=bpy.data.objects.new(cam.name,cam)
scene.collection.objects.link(c)
scene.camera=c
for angle,offset in [('front',(0,-2.7,.1)),('quarter',(1.91,-1.91,.1))]:
    c.location=target+Vector(offset)*height
    c.rotation_euler=(target-c.location).to_track_quat('-Z','Y').to_euler()
    for name,frame in [('explain',0),('explain',16),('wave',8),('wave',24),('wave',32)]:
        rig.animation_data.action=next(a for a in bpy.data.actions if 'experimental-'+name in a.name)
        scene.frame_set(frame)
        tag='native' if native else 'glb'
        scene.render.filepath=str(folder/f'{tag}-{angle}-{name}-{frame}.png')
        bpy.ops.render.render(write_still=True)
