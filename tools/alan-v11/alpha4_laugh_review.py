"""Run with Blender --background --python ... -- old.glb new.glb native-cases.json private-dir.

A fixed-camera visual probe on the actual asset, not motion-capture or runtime parity.
"""
import bpy, sys, math, json
from mathutils import Vector
from pathlib import Path
old,new,cases,dest=sys.argv[sys.argv.index('--')+1:]
out=Path(dest).resolve()
out.mkdir(mode=0o700,parents=True,exist_ok=True)
weights=next(x['weights'] for x in json.loads(Path(cases).read_text()) if x['name']=='laugh')
for label,glb in [('original',old),('candidate',new)]:
 bpy.ops.wm.read_factory_settings(use_empty=True)
 bpy.ops.import_scene.gltf(filepath=glb)
 count=0
 for ob in bpy.context.scene.objects:
  if ob.type!='MESH' or not ob.data.shape_keys: continue
  for key in ob.data.shape_keys.key_blocks:
   if key.name in weights:
    maximum=weights[key.name]
    if key.name=='mouthV9Grin':count+=1
    for frame,t in [(1,0),(9,.25),(17,.5),(25,.75),(33,1),(48,1),(72,0)]:
     key.value=t*maximum;key.keyframe_insert(data_path='value',frame=frame)
 if not count:raise RuntimeError('The real native grin key was not imported')
 sc=bpy.context.scene;sc.frame_set(33);sc.frame_end=72;sc.render.fps=30
 sc.render.engine='CYCLES';sc.cycles.device='CPU';sc.cycles.seed=9;sc.cycles.samples=24;sc.cycles.use_denoising=False
 sc.render.threads_mode='FIXED';sc.render.threads=2
 sc.render.resolution_x=540;sc.render.resolution_y=460;sc.render.resolution_percentage=100;sc.render.image_settings.file_format='PNG'
 sc.world=bpy.data.worlds.new('Fixed neutral studio');sc.world.use_nodes=True
 sc.world.node_tree.nodes['Background'].inputs[0].default_value=(.24,.29,.38,1)
 sc.world.node_tree.nodes['Background'].inputs[1].default_value=.35
 focus=Vector((.022,-.095,.700))
 def light(name,d,energy,size):
  l=bpy.data.lights.new(name,'AREA');l.energy=energy;l.shape='DISK';l.size=size
  o=bpy.data.objects.new(name,l);sc.collection.objects.link(o);o.location=focus+Vector(d)
  o.rotation_euler=(focus-o.location).to_track_quat('-Z','Y').to_euler()
 light('key',(.16,-.28,.12),23,.24);light('fill',(-.18,-.22,.06),8,.20);light('rim',(.14,.12,.14),12,.16)
 cam=bpy.data.cameras.new('Matched lower-face macro');cam.type='ORTHO';cam.ortho_scale=.115;cam.clip_start=.01
 co=bpy.data.objects.new('Matched lower-face macro',cam);sc.collection.objects.link(co);sc.camera=co
 for deg in (0,45,80):
  t=math.radians(deg);co.location=focus+Vector((.36*math.sin(t),-.36*math.cos(t),.005))
  co.rotation_euler=(focus-co.location).to_track_quat('-Z','Y').to_euler()
  sc.render.filepath=str(out/f'{label}-{deg:02}.png');bpy.ops.render.render(write_still=True)
 if label=='candidate':
  bpy.ops.file.pack_all()
  bpy.ops.wm.save_as_mainfile(filepath=str(out/'Alan-V11.3-Alpha4-laugh-review.blend'))
