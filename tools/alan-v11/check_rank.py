#!/usr/bin/env python3
"""Independent numerical rank of V11 GLB position fields; no rendering or uploads.

Uses the editor's 52-channel list. A linear combination of several fields
can defeat an equality-or-gain-only duplicate test. Accumulate the Gram
matrix in float64 over every primitive so e.g. eye, dental and tongue
motions retain their proper support. Ignore normals, materials and labels
without physical displacement. This is not an anatomical signoff.
"""
import argparse
import hashlib
import json
from pathlib import Path
import subprocess
import sys
import numpy as np

sys.dont_write_bytecode = True
ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0,str(ROOT/'tools'/'alan-v9'))
from sculpt_oral import Model
from sculpt_contours import require


def measure(channels,blocks):
    gram=np.zeros((len(channels),len(channels)),dtype=np.float64)
    peak=np.zeros(len(channels))
    for fields in blocks:
        keys=[k for k in fields if k in channels]
        if not keys:
            continue
        values=np.stack([fields[k].ravel() for k in keys]).astype(np.float64)
        require(np.isfinite(values).all(),'Non-finite displacement')
        ids=[channels.index(k) for k in keys]
        gram[np.ix_(ids,ids)]+=values@values.T
        peak[ids]=np.maximum(peak[ids],np.max(abs(values),axis=1))
    require(np.all(peak>1.e-6),'Empty or missing physical channel')
    scale=np.sqrt(np.diag(gram))
    corr=gram/scale[:,None]/scale[None,:]
    eigen=np.linalg.eigvalsh(corr)
    require(eigen[0]>1.e-10*eigen[-1],'Rank deficient or near-duplicate fields')
    i,j=np.unravel_index(np.argmax(np.abs(corr-np.eye(len(channels)))),corr.shape)
    return dict(rank=int(np.linalg.matrix_rank(corr)),channels=len(channels),
                smallestEigenvalue=float(eigen[0]),condition=float(np.sqrt(eigen[-1]/eigen[0])),
                closest=[channels[i],channels[j]],signedCosine=float(corr[i,j]))


def audit(source,sha):
    path=Path(source).resolve(strict=True)
    require(path.is_file() and not path.is_relative_to(ROOT) and
            path.stat().st_size<=20*1024*1024 and hashlib.sha256(path.read_bytes()).hexdigest()==sha,
            'Expected SHA-matched private input outside this checkout')
    m=Model(path)
    require(m.g['asset'].get('extras',{}).get('alanFaceStudy')==11 and
            sum(a['count'] for a in m.access)<5000000,
            'Expected a V11 development character')
    script="import {ARKIT_CHANNELS} from './src/face-channels.mjs'; console.log(JSON.stringify(ARKIT_CHANNELS));"
    channels=json.loads(subprocess.check_output(['node','--input-type=module','--eval',script],cwd=ROOT,timeout=30))
    require(len(channels)==len(set(channels))==52,'Unexpected control vocabulary')
    blocks=(m.fields(mesh,i) for mesh in m.g['meshes'] for i,_ in enumerate(mesh['primitives']))
    return measure(channels,blocks)


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source')
    parser.add_argument('--sha256',required=True)
    opts=parser.parse_args()
    print(json.dumps(audit(opts.source,opts.sha256)))
