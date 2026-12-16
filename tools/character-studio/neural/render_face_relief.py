"""Blender CPU matched frontal facial review. Imported and clay materials, not image sprites."""
import argparse
import json
import math
import os
from pathlib import Path
import runpy
import sys
import time

import bpy
from mathutils import Vector
import numpy as np

os.umask(0o077)
parser=argparse.ArgumentParser()
for name in ('helper','raw','candidate','out'):
    parser.add_argument('--'+name,type=Path,required=True)
parser.add_argument('--size',type=int,default=384)
parser.add_argument('--samples',type=int,default=8)
args=parser.parse_args(sys.argv[sys.argv.index('--')+1:])
lib=runpy.run_path(str(args.helper))
require=lib['require']
digest=lib['digest']
receipt=json.loads(args.candidate.with_suffix('.json').read_bytes())
raw=lib['parse_glb'](args.raw,receipt['sourceGlbSha256'])
edited=lib['parse_glb'](args.candidate,receipt['glbSha256'])
require(raw['embeddedImages']==edited['embeddedImages'],'Material changed')
manifest={'source':raw,'candidate':edited,'renders':[], 'blender':bpy.app.version_string}
args.out.mkdir(mode=0o700,parents=True,exist_ok=False)
view=receipt['views'][0]
sx,sy,ox,oy=view['camera']
eu,ev=np.mean(receipt['mesh']['eyeCentersCrop'],axis=0)
R=np.array(view['worldToCamera'])
unit=receipt['mesh']['interocularModelUnits']
for name,path in [('before',args.raw),('after',args.candidate)]:
    scene=lib['reset']()
    require('FINISHED' in bpy.ops.import_scene.gltf(filepath=str(path.resolve())),'Failed import')
    scene.frame_set(0)
    bpy.context.view_layer.update()
    info=lib['imported_info']()
    manifest[name]=info
    if name=='before':
        obj=lib['render_meshes'](scene)[0]
        verts,_,_=lib['mesh_arrays'](obj)
        xyz=(verts[:,[0,2,1]]*[1,1,-1])@R.T
        x,y=(eu-ox)/sx,(oy-ev)/sy
        near=xyz[np.hypot(xyz[:,0]-x,xyz[:,1]-y)<unit]
        z=np.quantile(near[:,2],.92)
        center=(np.array([x,y-.05*unit,z-.7*unit]) @ R)[[0,2,1]]*[1,-1,1]
        manifest['centerBlenderUnits']=center.tolist()
        manifest['scale']=4.55*unit
    focus=Vector(center)
    def local(p):
        return focus+Vector(p)*unit
    scene.world=bpy.data.worlds.new('Neutral')
    scene.world.use_nodes=True
    scene.world.node_tree.nodes['Background'].inputs[1].default_value=.27
    for key,pos,energy,size in [('Key',(-4,-4,5),700,4),('Fill',(5,-2,2),190,5),('Edge',(3,3,2),250,3)]:
        lamp=bpy.data.lights.new(key,'AREA')
        lamp.energy=energy*unit*unit
        lamp.shape='DISK'
        lamp.size=size*unit
        node=bpy.data.objects.new(key,lamp)
        scene.collection.objects.link(node)
        node.location=local(pos)
        node.rotation_euler=(focus-node.location).to_track_quat('-Z','Y').to_euler()
    cam=bpy.data.cameras.new('Matched face')
    cam.type='ORTHO'
    cam.ortho_scale=manifest['scale']
    cam.clip_start=.02*unit
    cam.clip_end=100*unit
    node=bpy.data.objects.new('Matched',cam)
    scene.collection.objects.link(node)
    scene.camera=node
    scene.render.resolution_x=scene.render.resolution_y=args.size
    scene.render.film_transparent=False
    scene.cycles.samples=args.samples
    scene.cycles.max_bounces=1
    scene.cycles.use_denoising=False
    scene.render.use_persistent_data=True
    for material in ('texture','clay'):
        if material=='clay':
            clay=bpy.data.materials.new('Same clay')
            clay.use_nodes=True
            clay.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value=(.53,.49,.44,1)
            for obj in lib['render_meshes'](scene):
                obj.data.materials.clear()
                obj.data.materials.append(clay)
        for angle in (0,45,90):
            a=math.radians(angle)
            node.location=local((12*math.sin(a),-12*math.cos(a),0))
            node.rotation_euler=(focus-node.location).to_track_quat('-Z','Y').to_euler()
            bpy.context.view_layer.update()
            target=args.out/f'{name}-{material}-{angle}.png'
            scene.render.filepath=str(target.resolve())
            t=time.perf_counter()
            require('FINISHED' in bpy.ops.render.render(write_still=True) and target.stat().st_size>0,'Render failed')
            manifest['renders'].append(dict(file=target.name,sha256=digest(target),seconds=round(time.perf_counter()-t,2)))
lib['report'](args.out/'renders.json',manifest)
