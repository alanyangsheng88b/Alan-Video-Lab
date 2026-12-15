"""Synthetic Blender exchange regression; no source or delivered character is included.

blender -b --factory-startup --disable-autoexec -t 2 --python-exit-code 1 \
  -P tools/alan-blender/test_image_avatar_v21.py --
"""
import argparse
import json
import sys
import tempfile
from pathlib import Path

import bpy

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from image_avatar_v21 import run, sha


def fixture(folder):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s=bpy.context.scene
    s.render.fps=60
    rig=bpy.data.objects.new('Dummy',bpy.data.armatures.new('Dummy'))
    s.collection.objects.link(rig)
    bpy.context.view_layer.objects.active=rig
    rig.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT')
    root=rig.data.edit_bones.new('Hips');root.head=(0,0,.2);root.tail=(0,0,.5)
    head=rig.data.edit_bones.new('Head');head.parent=root;head.head=root.tail;head.tail=(0,0,.85)
    bpy.ops.object.mode_set(mode='OBJECT')
    def add(name,offset):
     bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2,radius=.16)
     obj=bpy.context.object; obj.name=name
     for v in obj.data.vertices:v.co.z+=offset
     return obj
    body=add('Body',.23);body.parent=rig
    g=body.vertex_groups.new(name='Hips');g.add(list(range(len(body.data.vertices))),1.,'REPLACE')
    body.modifiers.new('Deform','ARMATURE').object=rig
    shirt=add('Cloth',.33);shirt.parent=rig
    g=shirt.vertex_groups.new(name='Hips');g.add(list(range(len(shirt.data.vertices))),1.,'REPLACE')
    shirt.modifiers.new('Deform','ARMATURE').object=rig
    face=add('Face',-.175);face.parent=rig;face.parent_type='BONE';face.parent_bone='Head'
    base=face.shape_key_add(name='Basis')
    smile=face.shape_key_add(name='mouthSmileLeft')
    blink=face.shape_key_add(name='eyeBlinkLeft')
    for v in smile.data:
     if v.co.x>0:
      v.co.x+=.022*v.co.x
    for v in blink.data:
     if v.co.z>-.12:
      v.co.z-=.02
    def take(datablock,name):
     ad=datablock.animation_data
     action=ad.action
     action.name=str(datablock.name)+name
     strip=ad.nla_tracks.new();strip.name=name
     strip.strips.new(action.name,0,action)
     ad.action=None
    for n,bias in [('wave',1.),('look',-.5)]:
     for f,k in [(0,0),(30,1),(60,0)]:
      bone=rig.pose.bones['Head'];bone.rotation_mode='XYZ';bone.rotation_euler.x=bias*.25*k
      bone.keyframe_insert('rotation_euler',frame=f)
      bone=rig.pose.bones['Hips'];bone.location.x=bias*.04*k;bone.keyframe_insert('location',frame=f)
      smile.value=abs(bias*k);smile.keyframe_insert('value',frame=f)
      blink.value=.8*abs(bias*k);blink.keyframe_insert('value',frame=f)
     take(rig,n);take(face.data.shape_keys,n)
    s.frame_set(0)
    p=folder/"fixture.glb"
    bpy.ops.export_scene.gltf(filepath=str(p),export_format='GLB',export_animation_mode='NLA_TRACKS',export_morph=True,export_frame_range=False,export_skins=True,export_force_sampling=True,export_animations=True)
    return p


def test_native():
    with tempfile.TemporaryDirectory(prefix='alan-native-v21-test-') as tmp:
        folder = Path(tmp)
        source = fixture(folder)
        front = folder/'front-source.bin'
        side = folder/'side-source.bin'
        front.write_bytes(b'deterministic approved local fixture hash input')
        side.write_bytes(b'different fixture hash input')
        receipt = folder/'receipt.json'
        info = dict(spec='alan-image-avatar/2', provider='identity-cpu-mesh',
                    glbSha256=sha(source), imageSha256=sha(front), sideImageSha256=sha(side),
                    stats=dict(bones=2, morphs=2, animations=2),
                    channels=['mouthSmileLeft', 'eyeBlinkLeft'])
        receipt.write_text(json.dumps(info), encoding='utf-8')
        args = argparse.Namespace(input=source, out=folder/'out', receipt=receipt, image=front,
                                  side_image=side, fbx_active=True, strict_fbx=True, expect_bones=2,
                                  expect_controls=2, skip_views=True, turntable=False, motion_name=None, closeup=False,
                                  denoise=False, size=256, samples=1)
        run(args)
        report = json.loads((args.out/'audit.json').read_text())
        assert report['status'] == 'passed'
        assert report['inputImageHashVerified'] and report['sideImageHashVerified']
        assert report['formats']['fbx'] == 'passed-active-take'
        assert report['source']['positionRank'] == 2
        assert report['source']['meshes']['Face']['boneParent'] == 'Head'
        assert report['source']['meshes']['Cloth']['maxWeightError'] == 0.
        for clip in report['roundtripClips'].values():
            assert clip['maxSampledJointDriftMm'] < .001
            assert clip['maxAttachmentTranslationDriftMm'] < .001
            assert clip['maxSampledMorphWeightDifference'] < .001
            assert clip['animatedFaceChannels'] == ['eyeBlinkLeft', 'mouthSmileLeft']
        args.out = folder/'rejected'
        info['sideImageSha256'] = '0'*64
        receipt.write_text(json.dumps(info), encoding='utf-8')
        try:
            run(args)
        except ValueError as error:
            assert 'sideImage does not match receipt' in str(error)
        else:
            raise AssertionError('A stale side reference was accepted')
        assert not args.out.exists()
    print('PASS: armature, skin, rigid facial child, named actions, animated morphs, GLB, FBX, stale side receipt')


if __name__ == '__main__':
    test_native()
