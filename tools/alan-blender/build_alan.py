"""Run with Blender --background --factory-startup --disable-autoexec --python-exit-code 1."""
import argparse
import json
import os
from pathlib import Path
import platform
import shutil
import subprocess
import sys
import tempfile
import time

import bpy
sys.dont_write_bytecode = True
HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
sys.path.insert(0, str(HERE))
import cloth_reference
import g4
from studio import reset, sha, write_report


def api_probe():
    """Isolated native capability probe. Never inserted into the character."""
    scene = reset('Discarded skinning capability probe')
    mesh = bpy.data.meshes.new('Probe')
    mesh.from_pydata([(0,0,0),(.1,0,0),(.1,.1,0),(0,.1,0)],[],[(0,1,2,3)])
    mesh.update()
    ob = bpy.data.objects.new('Probe',mesh)
    scene.collection.objects.link(ob)
    ob.shape_key_add(name='Basis')
    key = ob.shape_key_add(name='Lift')
    key.data[2].co.z = .01
    key.value = 1
    bpy.ops.object.armature_add()
    rig = bpy.context.object
    bone = rig.pose.bones[0]
    ob.vertex_groups.new(name=bone.name).add([0,1,2,3],1,'REPLACE')
    ob.modifiers.new('Skin','ARMATURE').object = rig
    bone.rotation_mode = 'XYZ'
    bone.rotation_euler.x = .3
    bpy.context.view_layer.update()
    co = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).data.vertices[2].co
    if abs(co.z-.01)<.001 or abs(co.z)<.001:
        raise RuntimeError('Native skin plus shape key did not move the probe')
    return {'skinnedProbeZ':co.z,'units':'m'}


def run():
    os.umask(0o077)
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('--source', type=Path, required=True)
    p.add_argument('--out', type=Path, required=True)
    p.add_argument('--tier', choices=['low','medium','closeup'], nargs='+', default=['medium'])
    p.add_argument('--cloth',action='store_true')
    p.add_argument('--skip-views',action='store_true')
    p.add_argument('--no-denoise',action='store_true')
    p.add_argument('--owner-only',action='store_true',required=True)
    args = p.parse_args(sys.argv[sys.argv.index('--')+1:])
    if not bpy.app.background or tuple(bpy.app.version)!=(4,3,2):
        raise RuntimeError('This build is pinned to background Blender 4.3.2')
    src = args.source.resolve(strict=True)
    out = args.out.resolve()
    if src.is_relative_to(ROOT) or out.is_relative_to(ROOT) or out.is_relative_to(src):
        raise RuntimeError('Keep inputs and outputs outside source control and separate')
    out.mkdir(mode=0o700, exist_ok=False)
    t0 = time.perf_counter()
    report = {'blender':bpy.app.version_string,'build':bpy.app.build_hash.decode(),
         'binarySha256':sha(Path(bpy.app.binary_path)),'python':platform.python_version(),
         'os':platform.system(),'arch':platform.machine(),'visibleCpus':os.cpu_count(),
         'renderDevice':'CPU','background':bpy.app.background,'ffmpeg':bpy.app.build_options.codec_ffmpeg,
         'freeBytes':shutil.disk_usage(out).free,'denoise':not args.no_denoise,'completed':[]}
    log = out/'run.json'
    write_report(log,report)
    try:
        report['probe'] = api_probe()
        if args.cloth:
            cloth_reference.bake(out, not args.skip_views)
            report['completed'].append('cloth')
            write_report(log,report)
        for tier in args.tier:
            work = out/(tier+'.partial')
            work.mkdir(mode=0o700)
            with tempfile.TemporaryDirectory(dir=out) as temp:
                sample = Path(temp)/'take.json'
                subprocess.run(['node',HERE/'capture.mjs',src,tier,sample],cwd=ROOT,
                               check=True,timeout=120)
                g4.run(src,tier,sample,work,not args.skip_views,not args.no_denoise)
            work.rename(out/tier)
            report['completed'].append(tier)
            write_report(log,report)
    except Exception as exc:
        report['failed'] = type(exc).__name__
        raise
    finally:
        report['elapsedSeconds'] = time.perf_counter()-t0
        write_report(log,report)


if __name__=='__main__':
    run()
