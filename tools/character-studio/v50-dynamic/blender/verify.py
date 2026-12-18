import bpy,sys,json,struct,math
from pathlib import Path
p=Path(sys.argv[sys.argv.index('--')+1])
file=(p/'Synthetic-Rig.glb').read_bytes()
magic,version,length,size,kind=struct.unpack_from('<4sIIII',file)
assert (magic,version,length,kind)==(b'glTF',2,len(file),0x4e4f534a)
g=json.loads(file[20:20+size])
paths={c['target']['path'] for a in g['animations'] for c in a['channels']}
assert {'rotation','weights'} <= paths and len(g['skins'])==1
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.scene.render.fps=30
bpy.ops.import_scene.gltf(filepath=str(p/'Synthetic-Rig.glb'))
scene=bpy.context.scene
scene.render.fps=30
arm=bpy.data.objects['Stress_Arm']; face=bpy.data.objects['Expression_Mouth']
rig=next(o for o in scene.objects if o.type=='ARMATURE')
assert 'TestArm' in rig.pose.bones and 'Smile' in face.data.shape_keys.key_blocks
def points(o):
 dg=bpy.context.evaluated_depsgraph_get()
 ev=o.evaluated_get(dg)
 return [list(ev.matrix_world@v.co) for v in ev.data.vertices]
def max_delta(a,b):return max(math.dist(x,y) for x,y in zip(a,b))
s=[]; spans=[]
for f in range(1,81):
 scene.frame_set(f)
 s.append((f,points(arm),points(face),float(face.data.shape_keys.key_blocks['Smile'].value)))
a=s[0]
b=max((row for row in s if row[3]<.001),key=lambda row:max_delta(a[1],row[1])); assert max_delta(a[1],b[1])>.5
c=min((row for row in s if row[3]>.999),key=lambda row:max_delta(b[1],row[1])); assert max_delta(b[1],c[1])<1e-4
dr={'bone_only_arm_displacement_m':max_delta(a[1],b[1]),'bone_only_face_displacement_m':max_delta(a[2],b[2]),'expression_face_displacement_m':max_delta(b[2],c[2]),'expression_arm_displacement_m':max_delta(b[1],c[1])}
assert dr['bone_only_face_displacement_m']<1e-5 and dr['expression_face_displacement_m']>.05
report={'method':'fresh Blender import from emitted GLB; evaluated world-space vertices','synthetic':True,'frames_for_independent_change':[a[0],b[0],c[0]],'channels':sorted(paths),'joints':len(g['skins'][0]['joints']),'shape_keys':['Smile'],'metrics':dr,'blender':bpy.app.version_string,'bytes':len(file)}
print(json.dumps(report,indent=2)); (p/'verification.json').write_text(json.dumps(report,indent=2)+'\n')
