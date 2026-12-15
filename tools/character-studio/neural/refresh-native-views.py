"""Rerender already reopened native GLB-derived asset without modifying its file."""
import argparse,json,sys
from pathlib import Path
import bpy
sys.dont_write_bytecode=True
sys.path.insert(0,str(Path(__file__).parent))
from runpy import run_path
fn=run_path(str(Path(__file__).parent/'inspect-v3.py'))
p=argparse.ArgumentParser()
p.add_argument('--inspection',type=Path,required=True)
p.add_argument('--out',type=Path,required=True)
p.add_argument('--size',type=int,default=512)
p.add_argument('--samples',type=int,default=12)
p.add_argument('--denoise',action='store_true')
p.add_argument('--mask',action='store_true')
p.add_argument('--front-turn',type=int,default=0)
a=p.parse_args(sys.argv[sys.argv.index('--')+1:])
r=json.loads(a.inspection.read_bytes())
assert r['nativeBlend']['passedReopen']
source=a.inspection.parent/r['nativeBlend']['file']
assert fn['digest'](source)==r['nativeBlend']['sha256']
assert 'FINISHED' in bpy.ops.wm.open_mainfile(filepath=str(source),load_ui=False,use_scripts=False)
a.out.mkdir(mode=0o700,exist_ok=False)
r['views']=fn['setup_render'](bpy.context.scene,r['blenderImport'],a)
fn['report'](a.out/'inspection.json',r)
