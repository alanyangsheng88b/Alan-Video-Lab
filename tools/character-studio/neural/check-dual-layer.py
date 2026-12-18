"""Postflight on real animation samples after native import; no generic pass-by-count."""
from pathlib import Path
import hashlib
import json
import sys

def require(ok, message):
    if not ok:
        raise ValueError(message)

def check(r):
    require(r['candidateOnly'] and not r['defaultEngine'], 'Experimental outputs only')
    require(r['joints']==65 and 0<r['directlyWeighted']<65, 'Skeleton or weights')
    require(r['morphs']==0, 'Unexpected morphs in raw surface')
    require(r['rawUvTriangleCount']==r['reloadedUvTriangleCount']>0, 'Triangle drift')
    require(r['sourceTextureSha256']==r['reloadedTextureSha256'], 'Embedded texture changed')
    require(r['maxWeightError']<1e-5 and r['sourceVertexDrift']<1e-5, 'Rest pose or weights')
    require(r['surfaceBound'] and 0<r['controlTriangles']<r['rawUvTriangleCount'], 'Missing cage')
    require(set(r['animations'])==set(r['motionMeasurements'])==
            {'experimental-explain','experimental-wave'},'Unexpected clips')
    for name, row in r['motionMeasurements'].items():
        require(row['frames']>=10 and min(row['nativeMotionMax'],row['glbMotionMax'])>.005,
                name+' static')
        require(row['nativeVsGLBMax']<min(.03,.03*r['height']) and row['seamMax']<.0001,
                name+' native/GLB divergence or seam split')
        require(max(row['maxRestDrift'], row['nativeLoopError'], row['portableLoopError'])<1e-5,
                name+' rest or loop drift')
    require(not any(r[k+'Validated'] for k in ['handFingers','face','cloth']),'False coverage')

if __name__=='__main__':
    if len(sys.argv)==1: raise SystemExit('Provide one or more audit.json paths')
    for arg in sys.argv[1:]:
        p=Path(arg)
        r=json.loads(p.read_text())
        check(r)
        for key, ext in [('glbSha256','glb'),('blendSha256','blend')]:
            with (p.parent/('animated.'+ext)).open('rb') as fd:
                require(hashlib.file_digest(fd,'sha256').hexdigest()==r[key], 'Output hash mismatch')
        print('dual-layer motion transfer verified',p)
