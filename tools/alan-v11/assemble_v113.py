"""Assemble a verified private V11.3 tier without putting sources in the repo."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import struct
import subprocess
import sys
import tempfile

ROOT=Path(__file__).resolve().parents[2]
LIDS={'Alan_LidUpper_L','Alan_LidUpper_R','Alan_LidLower_L','Alan_LidLower_R'}

def sha(p):
    return hashlib.sha256(p.read_bytes()).hexdigest()

def apply_lid_material_tag(source, dest):
    b=source.read_bytes()
    size=struct.unpack_from('<I',b,12)[0]
    if b[:4]!=b'glTF' or b[16:20]!=b'JSON' or len(b)>20<<20:
        raise ValueError('Expected the qualified self-contained GLB')
    j=json.loads(b[20:20+size])
    if j['asset']['extras']['alanSculptRevision']!=113 or len(j['skins'][0]['joints'])!=65:
        raise ValueError('Unexpected model lineage')
    for i,m in enumerate(j['meshes']):
        if m.get('name') in LIDS:
            m.setdefault('extras',{})['alanSculptRevision']=113
            for n in j['nodes']:
                if n.get('mesh')==i:
                    n.setdefault('extras',{})['alanSculptRevision']=113
    data=json.dumps(j,separators=(',',':'),ensure_ascii=False).encode()
    data+=b' '*((-len(data))%4)
    rest=b[20+size:]
    out=b[:8]+struct.pack('<II',20+len(data)+len(rest),len(data))+b'JSON'+data+rest
    if len(out)>20<<20:
        raise ValueError('Actor exceeds the verified browser import budget')
    with dest.open('xb') as handle:
        handle.write(out)

def build(source, target, digest):
    os.umask(0o077)
    source=source.resolve(strict=True)
    if target.exists() or target.is_symlink() or source.is_relative_to(ROOT) or target.resolve().is_relative_to(ROOT):
        raise ValueError('Read the owner source and write a new file outside the public checkout')
    if source.stat().st_size>20<<20 or sha(source)!=digest:
        raise ValueError('Source digest mismatch')
    with tempfile.TemporaryDirectory(prefix='.v113-',dir=target.resolve().parent) as temp:
        folder=Path(temp)
        f,g,s,b=(folder/(part+'.glb') for part in ['face','groom','soles','bound'])
        tools=ROOT/'tools'/'alan-v11'
        for command in [
            [sys.executable,'-B',tools/'sculpt_expression.py',source,f,'--sha256',digest],
            [sys.executable,'-B',tools/'sculpt_brows.py',f,g,'--sha256'],
            ['node',tools/'bind-boot-soles.mjs',g,s,'--sha256'],
            ['node',tools/'bake-cap.mjs',s,b],
        ]:
            if command[-1]=='--sha256':
                command.append(sha(command[-3]))
            subprocess.run(command,check=True,cwd=ROOT,timeout=180)
        apply_lid_material_tag(b,target)
    return dict(bytes=target.stat().st_size,sha256=sha(target))

if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--owner-only',action='store_true',required=True)
    p.add_argument('source',type=Path)
    p.add_argument('target',type=Path)
    p.add_argument('--sha256',required=True)
    args=p.parse_args()
    print(json.dumps(build(args.source,args.target,args.sha256)))
