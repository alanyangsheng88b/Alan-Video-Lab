"""Audit actual armature skinning on the same GLB, actions, frames and camera.

Only for trusted one-shell candidates from dual-layer.py; never serve as an
arbitrary GLB conversion endpoint. Blender's Preserve Volume is DQ skinning;
the GLB itself and a standard glTF client continue to use linear blending.
"""
import argparse
import hashlib
import math
import os
from pathlib import Path
import runpy
import sys

import bpy
from mathutils import Vector
import numpy as np

tools = Path(__file__).resolve().parents[1]
lib = runpy.run_path(str(tools/'inspect-v3.py'))
read = runpy.run_path(str(tools/'dual-layer.py'))['read_evaluated']
require = lib['require']


def signature(array):
    return hashlib.sha256(np.asarray(array,dtype='<f4').tobytes()).hexdigest()


def review_camera(scene, height, center):
    origin = Vector(center)
    def world(p):
        return origin + Vector(p)*height
    scene.world = bpy.data.worlds.new('Evaluation ambient')
    scene.world.use_nodes = True
    bg = scene.world.node_tree.nodes['Background']
    bg.inputs[0].default_value = (.7,.74,.82,1)
    bg.inputs[1].default_value = .7
    # Identical to V3.1 compare_v31_blender.py: same rest-bounds camera even
    # at peak motion. No per-frame reframing, material or exposure changes.
    for name, pos, power, radius, color in [
        ('key', (-1.4,-1.6,1.1),71,1.75,(1,.92,.88)),
        ('fill',(1.4,-1.5,.42),38,1.8,(.89,.93,1)),
        ('rim',(1.25,1.1,1.1),76,1.2,(.87,.91,1)),
    ]:
        lamp = bpy.data.lights.new(name,'AREA')
        lamp.shape = 'DISK'
        lamp.energy = power*height**2
        lamp.size = radius*height
        lamp.color = color
        o = bpy.data.objects.new(name,lamp)
        scene.collection.objects.link(o)
        o.location = world(pos)
        o.rotation_euler = (origin-o.location).to_track_quat('-Z','Y').to_euler()
    lens = bpy.data.cameras.new('Orthographic matched review')
    lens.type = 'ORTHO'
    lens.ortho_scale = 1.20*height
    lens.clip_start = .01*height
    lens.clip_end = 100.*height
    cam = bpy.data.objects.new('Camera',lens)
    scene.collection.objects.link(cam)
    scene.camera = cam
    scene.render.resolution_x = scene.render.resolution_y = 512
    scene.render.film_transparent = True
    scene.render.image_settings.color_mode = 'RGBA'
    scene.cycles.samples = 6
    scene.cycles.max_bounces = 1
    scene.cycles.use_denoising = False
    scene.cycles.diffuse_bounces = scene.cycles.glossy_bounces = 1

    def capture(path, angle):
        r = math.radians(angle)
        cam.location = world((math.sin(r)*3.,-math.cos(r)*3.,0))
        cam.rotation_euler = (origin-cam.location).to_track_quat('-Z','Y').to_euler()
        bpy.context.view_layer.update()
        scene.render.filepath = str(path.resolve())
        require('FINISHED' in bpy.ops.render.render(write_still=True),'Render failed')
        return dict(file=path.name,sha256=lib['digest'](path),angle=angle)
    return capture


def frame_signature(rig):
    return np.asarray([np.asarray(b.matrix) for b in rig.pose.bones], dtype='<f4')


def main():
    os.umask(0o077)
    parser = argparse.ArgumentParser()
    parser.add_argument('--input',type=Path,required=True)
    parser.add_argument('--sha256',required=True)
    parser.add_argument('--out',type=Path,required=True)
    parser.add_argument('--stills',action='store_true')
    args = parser.parse_args(sys.argv[sys.argv.index('--')+1:])
    args.out.mkdir(mode=0o700, parents=True, exist_ok=False)
    src = lib['parse_glb'](args.input,args.sha256)
    scene = lib['reset']()
    scene.render.fps = 20
    bpy.ops.import_scene.gltf(filepath=str(args.input.resolve()),merge_vertices=False)
    rig, = [o for o in scene.objects if o.type=='ARMATURE']
    shell, = [o for o in lib['render_meshes'](scene) if o.data.uv_layers]
    mod, = [m for m in shell.modifiers if m.type=='ARMATURE']
    require(mod.object==rig and len(rig.data.bones)==65,'Invalid armature')
    for t in rig.animation_data.nla_tracks:
        t.mute = True
    rig.animation_data.action = None
    rig.data.pose_position = 'REST'
    scene.frame_set(0)
    # Raw coordinates, not the modifier's near-identical rest result:
    # Blender can leave <1e-7 rounding differences across skin profiles.
    transform = np.asarray(shell.matrix_world,dtype=float)
    raw = np.asarray([tuple(v.co) for v in shell.data.vertices])
    rest = raw@transform[:3,:3].T+transform[:3,3]
    require(np.linalg.norm(read(shell)-rest,axis=1).max()<1e-5,'Unexpected bind shape')
    lo, hi = rest.min(0), rest.max(0)
    height = float(hi[2]-lo[2])
    require(height>.001,'Invalid height')
    capture = review_camera(scene,height,(lo+hi)*.5)
    # Use welded, unique rest edges. Duplicated UV seams must not change
    # the result, and no region may depend on either method's skin weights.
    _,first,inv = np.unique(rest,axis=0,return_index=True,return_inverse=True)
    inv = inv.reshape(-1)
    edges = np.asarray([e.vertices[:] for e in shell.data.edges])
    edges = first[np.unique(np.sort(inv[edges],axis=1),axis=0)]
    ref = np.linalg.norm(rest[edges[:,0]]-rest[edges[:,1]],axis=1)
    require(ref.min()>1.e-9,'Zero-length edge')
    mid = rest[edges].mean(1)
    def joint(name):
        return np.asarray(rig.matrix_world @ rig.data.bones[name].head_local)
    arm, elbow, hand, tip = [joint('Left'+suffix) for suffix in ('Arm','ForeArm','Hand','HandMiddle4')]
    spine = joint('Spine')
    def near(anchor,r):
        return np.linalg.norm(mid-anchor,axis=1) < r*height
    masks = dict(whole=np.ones(len(ref),bool),elbow=near(elbow,.07),
                 shoulder=near(arm,.085),palm=near(.4*hand+.6*tip,.038),
                 trunk=(np.abs(mid[:,0]-spine[0]) < .108*height)
                       & (mid[:,2]>spine[2]-.055*height)
                       & (mid[:,2]<spine[2]+.08*height))
    require(all(m.sum()>=6 for m in masks.values()),'Too few edges in an inspection region')
    result = dict(schema='alan-armature-comparison/1',glbSha256=src['sha256'],
                  blender=bpy.app.version_string,restHash=signature(rest),
                  textureSha256=src['embeddedImages'][0]['sha256'],
                  height=height,center=((hi+lo)*.5).tolist(),fps=20,
                  metric='For each unique edge take peak |log(length / rest length)| over all frames, then aggregate within fixed rest regions. Not anatomical or identity validation.',
                  regionNote='Blender +Z up. Left arm (image right). Radius/height elbow .07, shoulder .085, palm .038. Trunk is a waist-proximal coordinate window, not a segmentation.',
                  stillsRecipe='V3.1 orthographic AgX review settings, 512², six samples, rest-bounds at all frames',
                  scope='Same GLB on Blender ARMATURE modifier only, not the Surface Deform cage. DQ is diagnostic only; portable GLB uses LBS.',
                  clips={},renders=[])
    rig.data.pose_position = 'POSE'
    for name in ('explain','wave'):
        action = next(a for a in bpy.data.actions if 'experimental-'+name in a.name)
        rig.animation_data.action = action
        end = int(round(action.frame_range[1]))
        require(8 <= end <= 240,'Unexpected action duration')
        row = result['clips'][name] = dict(frames=end+1)
        poses = set()
        for mode in ('lbs','dq'):
            mod.use_deform_preserve_volume = mode=='dq'
            peak = np.zeros(len(ref))
            stretch = shrink = 1.
            seam = delta = 0.
            transforms = []
            for frame in range(end+1):
                scene.frame_set(frame)
                bpy.context.view_layer.update()
                transforms.append(frame_signature(rig))
                pos = read(shell)
                require(np.isfinite(pos).all(),'Non-finite vertices')
                drift = float(np.linalg.norm(pos-rest,axis=1).max())
                if frame in (0,end):
                    require(drift<1.e-5,'Rest or loop mismatch')
                delta = max(delta,drift)
                seam = max(seam,float(np.linalg.norm(pos-pos[first[inv]],axis=1).max()))
                ratio = np.linalg.norm(pos[edges[:,0]]-pos[edges[:,1]],axis=1)/ref
                require(ratio.min()>1.e-8,'Collapsed edge')
                peak = np.maximum(peak,np.abs(np.log(ratio)))
                shrink = min(shrink,float(ratio.min()))
                stretch = max(stretch,float(ratio.max()))
                if args.stills and name=='wave' and (frame==end//2 or (frame==0 and mode=='lbs')):
                    for angle in [0,45,90]:
                        filename=f'{mode}-{name}-{frame}-view{angle}.png'
                        result['renders'].append(capture(args.out/filename,angle))
            poses.add(signature(transforms))
            require(delta>.005 and seam<1.e-4,'Stationary clip or split seam')
            measurements = dict()
            for label,mask in masks.items():
                values = peak[mask]
                measurements[label] = dict(edges=len(values),
                    p95=float(np.quantile(values,.95)),p99=float(np.quantile(values,.99)),
                    max=float(values.max()),
                    outsideFactor1p2=int(np.count_nonzero(values>np.log(1.2))))
            row[mode] = dict(minRatio=shrink,maxRatio=stretch,regions=measurements,
                             motionMax=delta,seamMax=seam)
        require(len(poses)==1,'Bone matrices differed across methods')
        row['poseHash'] = poses.pop()
    lib['report'](args.out/'skin.json',result)


if __name__=='__main__':
    main()
