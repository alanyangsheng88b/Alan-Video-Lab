import bpy, sys, math
from mathutils import Vector
from pathlib import Path
old,new,out=sys.argv[sys.argv.index('--')+1:]
Path(out).mkdir(mode=0o700, parents=True, exist_ok=True)
for variant,path in [('baseline',old),('probe',new)]:
 bpy.ops.wm.read_factory_settings(use_empty=True)
 bpy.ops.import_scene.gltf(filepath=path)
 hair=bpy.data.objects['Alan_V113_SweptLocks']
 brows=bpy.data.objects['Alan_V113_BrowFibres']
 # Fixed isolated hair+brow material test: no hat or scene geometry to occlude hair.
 for o in bpy.context.scene.objects:
  if o.type=='MESH' and o not in (hair,brows):o.hide_render=True
 deps=bpy.context.evaluated_depsgraph_get()
 box=[hair.matrix_world@Vector(v) for v in hair.bound_box]
 middle=sum(box,Vector())/len(box)
 scale=max((v-middle).length for v in box)
 sc=bpy.context.scene
 sc.render.engine='CYCLES';sc.cycles.device='CPU';sc.cycles.samples=12;sc.cycles.use_denoising=False;sc.cycles.seed=9
 sc.render.threads_mode='FIXED';sc.render.threads=2
 sc.render.resolution_x=440;sc.render.resolution_y=390;sc.render.resolution_percentage=100
 sc.render.image_settings.file_format='PNG';sc.world=bpy.data.worlds.new('Fixed neutral studio')
 sc.world.use_nodes=True;sc.world.node_tree.nodes['Background'].inputs[0].default_value=(.18,.22,.3,1)
 sc.world.node_tree.nodes['Background'].inputs[1].default_value=.25
 def light(n,d,energy,size):
  l=bpy.data.lights.new(n,'AREA');l.energy=energy*scale**2;l.shape='DISK';l.size=size*scale
  o=bpy.data.objects.new(n,l);sc.collection.objects.link(o);o.location=middle+scale*Vector(d);o.rotation_euler=(middle-o.location).to_track_quat('-Z','Y').to_euler()
 light('key',(1.8,-2.5,2.1),400,1.8);light('fill',(-2,-2,.7),160,2.4);light('rim',(-.5,2,2.2),200,1.2)
 cam=bpy.data.cameras.new('Matched camera');cam.type='ORTHO';cam.ortho_scale=3.2*scale
 co=bpy.data.objects.new('Matched camera',cam);sc.collection.objects.link(co);sc.camera=co
 for angle in (0,45,90):
  t=math.radians(angle)
  co.location=middle+scale*Vector((3*math.sin(t),-3*math.cos(t),1))
  co.rotation_euler=(middle-co.location).to_track_quat('-Z','Y').to_euler()
  sc.render.filepath=str(Path(out)/f'{variant}-{angle:02}.png')
  bpy.ops.render.render(write_still=True)
