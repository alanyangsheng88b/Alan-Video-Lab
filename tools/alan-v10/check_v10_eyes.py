"""Projection and seam tests on a real owner model, plus unchanged V9 BVH sweeps.

Use Blender --factory-startup --disable-autoexec --python-exit-code 1.
"""
import json
from pathlib import Path
import sys

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "alan-v9"))
from check_v9_eyes import check, parse, require  # noqa: E402


def verify(source):
    read, brow = parse(source)
    metrics = []
    for tag, side in (("_L", "Left"), ("_R", "Right")):
        def get(part, j=0):
            return read("Alan_" + part + tag, j)
        lid, _, shapes = get("LidUpper")
        lower, _, pulls = get("LidLower")
        radius = abs(lid[64, 0]-lid[0, 0]) / 2
        cy = (lid[0, 1]+lid[64, 1]) / 2
        pupil = get("Pupil")[0]
        eye = get("Iris")[0]
        rim = get("IrisRing")[0]
        require(len(eye) >= 9 * 96 and len(pupil) >= 7 * 96 + 1, "low optical tessellation")
        for inner, outer in ((pupil, eye), (eye, rim)):
            require(np.max(np.abs(inner[-96:]-outer[:96])) < 1.e-7, "disconnected optical seam")
        require(("cheekSquint"+side) in shapes, "cheek does not move upper lid")
        paths = [get(k)[2]["cheekSquint"+side][:65] for k in ("LidUpper", "LidLower")]
        require(np.max(abs(paths[0]-paths[1]))<1.e-7, "cheek separates closed lid")
        require(paths[0][32, 1] > radius * .025, "missing coupled cheek lift")
        pitch = (lid[32, 1]-cy)/radius
        require(.13 < pitch < .26, "neutral lid is not seated")
        q = brow(side)[0].reshape(46, 16, 3).mean(1)
        arc = (q[:,1].max()-q[-1,1])/radius
        require(arc > .07, "brow tail lacks a descending arc")
        ratio = (lid[32, 1] - lower[32, 1])/radius
        full = ((lid + shapes["eyeWide"+side])[32, 1] -
                (lower + pulls["eyeWide"+side])[32, 1])/radius
        require(full > 1.55*ratio, "wide and neutral openings are too similar")
        metrics.append(dict(side=side, opticalVertices=len(pupil)+len(eye)+len(rim),
                            cheekRise=float(paths[0][32,1]/radius), browArc=float(arc),
                            aperture=float(ratio), wide=float(full)))
    return {"projection": metrics, "bvh": check(source)}


if __name__ == "__main__":
    print(json.dumps(verify(sys.argv[sys.argv.index("--")+1]), sort_keys=True))
