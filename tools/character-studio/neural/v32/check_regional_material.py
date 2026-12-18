"""Check core GLB invariants; measure relit MAE on matched opaque outlined render fixtures only."""
import argparse
import io
import json
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage as ndi

import regional_material as rm


def reference(path, size):
    raw = np.asarray(Image.open(path).convert('RGBA'), dtype='f4')
    fg = raw[...,3] > 127
    if fg.all():
        ink = raw[...,:3].min(2) < 120
        rm.check(not any([ink[0].any(),ink[-1].any(),ink[:,0].any(),ink[:,-1].any()]),
                 'Use transparent cutouts or outline figures on a light solid background')
        fg = ndi.binary_fill_holes(ink)
    y, x = np.nonzero(fg)
    scale = (np.ptp(y)+1)*1.20/size
    ij = (np.indices((size,size),dtype="f4")+.5-size/2)*scale
    ij[0] += (y.min()+y.max())*.5
    ij[1] += (x.min()+x.max())*.5
    color = np.stack([ndi.map_coordinates(raw[...,k],ij,order=1) for k in range(3)],2)
    mask = ndi.map_coordinates(fg.astype('f4'),ij,order=1) >= .95
    return color, mask


def measure(src, views, note):
    ref, fg = reference(src, note['size'])
    files = {f["file"]: f["sha256"] for f in note["frames"]}
    values = {}
    for key in ["studio", "reverse"]:
        sample = {}
        for point in ["before","after"]:
            frame = views/f'{point}-{key}-0.png'
            rm.check(rm.fb.p.digest(frame) == files[frame.name], "Altered render")
            p = np.asarray(Image.open(frame).convert('RGBA'))
            if point == 'before':
                mask = p[...,3]
                region = fg & (mask>=250)
                rm.check(region.sum()>512, "Insufficient pixels")
                sample["n"] = int(region.sum())
            rm.check(np.array_equal(mask,p[...,3]),"Changed silhouette")
            sample[point] = round(float(np.abs(ref[region]-p[region,:3]).mean()),3)
        values[key] = sample
    return values


def inspect(path):
    doc, chunk = rm.unpack(path.read_bytes())
    view = doc['bufferViews'][doc['images'][0]['bufferView']]
    start = view['byteOffset']
    color = np.asarray(Image.open(io.BytesIO(chunk[start:start+view['byteLength']])).convert('RGB'))
    return doc, rm.body_hash(doc,chunk), color


def verify(src, baked, pbr, frame, light, rims):
    sha = rm.fb.p.digest
    light_receipt, rim_receipt = [json.loads((d/'renders.json').read_text()) for d in [light,rims]]
    for receipt in [light_receipt,rim_receipt]:
        rm.check(sha(src) == receipt['inputSha256'], "Wrong input")
    rm.check(sha(baked) == light_receipt['before']['sha256'], "Wrong baseline")
    rm.check(sha(pbr) == light_receipt['after']['sha256'], "Wrong PBR")
    rm.check(sha(frame) == rim_receipt['after']['sha256'], "Wrong eyewear")
    _, base, tex = inspect(baked)
    doc, newer, ptex = inspect(pbr)
    asset, final, ftex = inspect(frame)
    rm.check(base == newer == final, "Different geometry")
    rm.check(np.array_equal(tex,ptex), "PBR changed base color")
    rm.check(len(asset['meshes'])==2 and len(doc['meshes'])==1, "Wrong mesh count")
    visible = np.asarray(Image.open(baked.with_suffix(".visibility.png"))) > 1
    changed = visible & (tex != ftex).any(2)
    rim = json.loads(frame.with_suffix('.json').read_text())['frame']
    ink = np.array(rim['inkRGB'])
    def dark(a):
        return int(np.sum(np.linalg.norm(a[changed]-ink,axis=1) <= 35))
    rm.check(dark(tex)>0 and dark(ftex) < dark(tex), "No evidence of printed rim reduction")
    return dict(inputSha256=sha(src), bodySHA256=base, baseline=sha(baked), pbrOnly=sha(pbr), frames=sha(frame),
                renderer="Blender "+light_receipt["blender"]+" Cycles CPU AgX",
                glossTest=dict(resolution=light_receipt["size"],samples=light_receipt["samples"],
                               rgbMAE255=measure(src, light, light_receipt),baseColorBytePixelsIdentical=True,
                               note="Single outlined development figure. These are image colour errors, not identity or material truth."),
                eyewear=dict(**rim, changedVisibleUVTexels=int(changed.sum()),
                             inkNearBefore=dark(tex), inkNearAfter=dark(ftex),
                             note="Euclidean RGB distance <=35 to inferred ink, measured only on changed visible atlas samples; not a measure of all residual lines."),
                verdict="Local double rail reduced at 45 degrees. Faint print residue, broad temples, boxy profile and unresolved underlying anatomy remain. Not a general release pass.")


if __name__=="__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    for key in ["src","baked","pbr","frame","light","rims"]:
        parser.add_argument("--"+key, type=Path, required=True)
    print(json.dumps(verify(**vars(parser.parse_args())),indent=2, allow_nan=False))
