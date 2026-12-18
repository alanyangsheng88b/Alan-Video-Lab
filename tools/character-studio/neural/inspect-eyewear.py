"""Render trusted self-contained exports with one height-normalized camera rig.
Run with Blender 4.3.2 -b --factory-startup --disable-autoexec -t 2 --python-exit-code 1 -P compare_v31_blender.py -- --helper inspect-v3.py --source image.png --input asset.glb --sha256 EXPECTED --out proof
A packed Blender review file is written in a new directory. Verify source/asset correspondence with provider receipts.
"""
import argparse,sys,os,math,json,hashlib,runpy,time
from pathlib import Path
import bpy
import numpy as np
from mathutils import Vector
os.umask(0o077)
p=argparse.ArgumentParser()
for k in ('helper','source','input','out'):p.add_argument('--'+k,type=Path,required=True)
p.add_argument('--sha256',required=True)
p.add_argument('--source-sha256',required=True)
p.add_argument('--samples',type=int,default=4)
p.add_argument('--size',type=int,default=512)
p.add_argument('--angles',default='0,45,90,180')
p.add_argument('--albedo',action='store_true')
a=p.parse_args(sys.argv[sys.argv.index('--')+1:])
lib=runpy.run_path(str(a.helper))
sha=lib['digest']; require=lib['require']
require(sha(a.source)==a.source_sha256,'Different source bytes')
g=lib['parse_glb'](a.input,a.sha256)
s=lib['reset']()
require('FINISHED' in bpy.ops.import_scene.gltf(filepath=str(a.input.resolve())),'Import failed')
for o in s.objects:
    if o.type=='ARMATURE': o.data.pose_position='REST'
    for ad in [o.animation_data,getattr(getattr(o.data,'shape_keys',None),'animation_data',None)]:
        if ad:
            ad.action=None
            for n in ad.nla_tracks:n.mute=True
s.frame_set(0);bpy.context.view_layer.update()
lo,hi=lib['evaluated_bounds'](s)
h=hi.z-lo.z
require(math.isfinite(h) and h>1e-8,'invalid height')
origin=(hi+lo)*.5
def world(p):return origin+Vector(p)*h
s.world=bpy.data.worlds.new('Evaluation ambient')
s.world.use_nodes=True
bg=s.world.node_tree.nodes['Background']
bg.inputs[0].default_value=(.7,.74,.82,1)
bg.inputs[1].default_value=.7
lights=[['key',[-1.4,-1.6,1.1],71,1.75,[1,.92,.88]],['fill',[1.4,-1.5,.42],38,1.8,[.89,.93,1]],['rim',[1.25,1.1,1.1],76,1.2,[.87,.91,1]]]
for name,pos,power,radius,color in lights:
    ld=bpy.data.lights.new(name,'AREA');ld.shape='DISK';ld.energy=power*h*h;ld.size=radius*h;ld.color=color
    o=bpy.data.objects.new(name,ld);s.collection.objects.link(o);o.location=world(pos)
    o.rotation_euler=(origin-o.location).to_track_quat('-Z','Y').to_euler()
cam=bpy.data.cameras.new('Orthographic review')
cam.type='ORTHO';cam.ortho_scale=1.20*h;cam.clip_start=.01*h;cam.clip_end=100*h
c=bpy.data.objects.new('Review',cam);s.collection.objects.link(c);s.camera=c
s.render.resolution_x=s.render.resolution_y=a.size
s.render.film_transparent=True;s.render.image_settings.color_mode='RGBA'
s.cycles.samples=a.samples;s.cycles.max_bounces=1;s.cycles.use_denoising=False
s.cycles.diffuse_bounces=1;s.cycles.glossy_bounces=1
s.render.use_persistent_data=True
a.out.mkdir(mode=0o700,parents=True,exist_ok=False)
outputs=[]
def capture(deg,label):
    rad=math.radians(deg)
    c.location=world((math.sin(rad)*3,-math.cos(rad)*3,0))
    c.rotation_euler=(origin-c.location).to_track_quat('-Z','Y').to_euler()
    bpy.context.view_layer.update()
    target=a.out/(label+'.png')
    s.render.filepath=str(target.resolve())
    t=time.perf_counter()
    require('FINISHED' in bpy.ops.render.render(write_still=True) and target.stat().st_size>0,'Render failed')
    outputs.append(dict(file=target.name,sha256=sha(target),seconds=round(time.perf_counter()-t,2),azimuth=deg))
angles=[int(v) for v in a.angles.split(',')]
for deg in angles:capture(deg,'view'+str(deg))
bpy.ops.file.pack_all()
bpy.ops.wm.save_as_mainfile(filepath=str((a.out/"frame-review.blend").resolve()))
cam.ortho_scale=.395*h
basecenter=origin.copy()
frameobj=next(o for o in s.objects if o.type=='MESH' and 'Eyewear' in o.name)
framecenter=sum((frameobj.matrix_world @ Vector(c) for c in frameobj.bound_box), Vector((0,0,0)))/8
origin=Vector((framecenter.x,framecenter.y + h*.024,framecenter.z - h*.035))
for deg in (0,45,90):capture(deg,"head"+str(deg))
if a.albedo:
    # Diagnostic only: read the actual Principled shader's base-color input,
    # not an atlas crop or source photograph. Reject unsupported shaders.
    for m in {m for o in lib['render_meshes'](s) for m in o.data.materials if m}:
        require(m.use_nodes,'No material nodes')
        nt=m.node_tree; out=next(n for n in nt.nodes if n.type=='OUTPUT_MATERIAL' and n.is_active_output)
        shader=out.inputs['Surface'].links[0].from_node
        require(shader.type=='BSDF_PRINCIPLED','Unsupported base color')
        src=shader.inputs['Base Color']
        em=nt.nodes.new('ShaderNodeEmission')
        if src.is_linked:nt.links.new(src.links[0].from_socket,em.inputs[0])
        else:em.inputs[0].default_value=src.default_value
        nt.links.new(em.outputs[0],out.inputs['Surface'])
    s.view_settings.look='None';s.view_settings.view_transform='Standard';s.cycles.samples=1
    capture(0,'albedo')
proof=dict(schema='alan-v31-visual/1',blender=bpy.app.version_string,sha256=g['sha256'],sourceSha256=sha(a.source),glb=g,outputs=outputs,
           recipe=dict(angles=angles,projection='orthographic',upright='glTF +Y up, front +Z',elevation=0,orthoHeights=1.2,illumination=lights,
           samples=a.samples,canvas=a.size,shader='Imported GLB materials/AgX medium-high contrast; albedo diagnostic emission/Standard',stance='Imported rest mesh. NOT matching different poses.'),
           height=h,center=list(basecenter),headCenter=list(origin),headOrthoHeights=.395,bounds=[list(lo),list(hi)])
lib['report'](a.out/'renders.json',proof)
