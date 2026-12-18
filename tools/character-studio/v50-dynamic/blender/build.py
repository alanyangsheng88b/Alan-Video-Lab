import bpy, math, sys
from pathlib import Path
from mathutils import Vector
p=Path(sys.argv[sys.argv.index('--')+1]).resolve()
bpy.ops.wm.read_factory_settings(use_empty=True)
def mat(name,rgb):
 m=bpy.data.materials.new(name);m.diffuse_color=(*rgb,1);return m
skin=mat('Synthetic warm clay',(.49,.24,.15)); fabric=mat('Graphite blue textile',(.035,.20,.27)); mouth=mat('Lips',(.30,.049,.06)); white=mat('Sclera',(.88,.86,.79)); pupil=mat('Pupils',(.025,.055,.06)); hair=mat('Hair',(.047,.032,.024)); floor=mat('Floor',(.072,.094,.119))
def ell(name,loc,scale,material):
 bpy.ops.mesh.primitive_uv_sphere_add(segments=28,ring_count=16,location=loc)
 obj=bpy.context.object;obj.name=name;obj.scale=scale
 bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
 obj.data.materials.append(material)
 for f in obj.data.polygons:f.use_smooth=True
 return obj
head=ell('Head',(0,0,1.76),(.37,.275,.44),skin)
torso=ell('Torso',(0,0,.97),(.55,.26,.50),fabric)
for side in [-1,1]:
 ell('Ear',(.355*side,.012,1.78),(.080,.064,.119),skin)
 ell('Eye',(.136*side,-.233,1.843),(.083,.065,.058),white)
 ell('Iris',(.136*side,-.286,1.841),(.036,.016,.037),pupil)
ell('Nose',(0,-.245,1.73),(.070,.091,.093),skin)
ell('Hair cap',(0,.049,2.047),(.382,.249,.168),hair)
lips=ell('Expression_Mouth',(0,-.224,1.584),(.143,.037,.026),mouth)
lips.shape_key_add(name='Basis')
smile=lips.shape_key_add(name='Smile')
for i,v in enumerate(smile.data):
 x=v.co.x; q=min(1.,abs(x)/.143); v.co.z+=.059*q*q;v.co.y+=.016*q
arm_mesh=ell('Stress_Arm',(0.78,0,.98),(.13,.13,.39),fabric)
arm_data=bpy.data.armatures.new('V50SyntheticSkeleton')
rig=bpy.data.objects.new('V50SyntheticRig',arm_data);bpy.context.collection.objects.link(rig)
bpy.context.view_layer.objects.active=rig; bpy.ops.object.select_all(action='DESELECT');rig.select_set(True);bpy.ops.object.mode_set(mode='EDIT')
base=arm_data.edit_bones.new('Root');base.head=(0,0,.50);base.tail=(0,0,1.2)
arm=arm_data.edit_bones.new('TestArm');arm.head=(.78,0,1.32);arm.tail=(.78,0,.64);arm.parent=base
bpy.ops.object.mode_set(mode='OBJECT')
group=arm_mesh.vertex_groups.new(name='TestArm');group.add(range(len(arm_mesh.data.vertices)),1.,'REPLACE')
arm_mesh.parent=rig; mod=arm_mesh.modifiers.new('Rig proof','ARMATURE');mod.object=rig
b=rig.pose.bones['TestArm'];b.rotation_mode='XYZ'
scene=bpy.context.scene;scene.frame_start=1;scene.frame_end=61;scene.render.fps=30
for f,bend,face in [(1,0.,0.),(21,-.84,0.),(41,-.84,1.),(61,0.,1.)]:
 b.rotation_euler.z=bend;b.keyframe_insert('rotation_euler',frame=f,group=b.name)
 smile.value=face;smile.keyframe_insert('value',frame=f)
def aim(o,target):
 o.rotation_euler=(Vector(target)-o.location).to_track_quat('-Z','Y').to_euler()
bpy.ops.object.camera_add(location=(2.35,-6,2.38)); scene.camera=bpy.context.object;scene.camera.data.type='ORTHO';scene.camera.data.ortho_scale=2.28;aim(scene.camera,(.15,0,1.36))
bpy.ops.mesh.primitive_plane_add(size=200,location=(0,0,.47));ground=bpy.context.object;ground.name='Presentation_floor';ground.data.materials.append(floor)
for name,loc,power,size,color in [('Key',(1,-4,5),460,4,(1.,.82,.72)),('Fill',(-3,-2,2.5),245,3,(.63,.80,1.)),('Rim',(2,2,3.6),520,2,(.32,.78,1.))]:
 d=bpy.data.lights.new(name,'AREA');d.energy=power;d.shape='DISK';d.size=size;d.color=color
 o=bpy.data.objects.new(name,d);bpy.context.collection.objects.link(o);o.location=loc;aim(o,(0,0,1.4))
world=bpy.data.worlds.new('Low key');world.use_nodes=True;scene.world=world;world.node_tree.nodes['Background'].inputs['Color'].default_value=(.11,.14,.18,1); world.node_tree.nodes['Background'].inputs['Strength'].default_value=.40
scene.render.engine='CYCLES';scene.cycles.device='CPU';scene.cycles.samples=32;scene.cycles.use_denoising=False
scene.render.resolution_x=520;scene.render.resolution_y=520;scene.render.resolution_percentage=100
scene.frame_set(1)
bpy.ops.wm.save_as_mainfile(filepath=str(p/'Synthetic-Rig.blend'))
bpy.ops.object.select_all(action='DESELECT')
for o in scene.objects:
 if o==rig or (o.type=='MESH' and o!=ground): o.select_set(True)
bpy.ops.export_scene.gltf(filepath=str(p/'Synthetic-Rig.glb'),export_format='GLB',use_selection=True,export_animation_mode='SCENE',export_anim_scene_split_object=False,export_frame_range=True)
scene.render.image_settings.file_format='PNG'
for f in ([] if '--skip-render' in sys.argv else [1,21,41,61]):
 scene.frame_set(f);scene.render.filepath=str(p/f'frame-{f:02d}.png');bpy.ops.render.render(write_still=True)
