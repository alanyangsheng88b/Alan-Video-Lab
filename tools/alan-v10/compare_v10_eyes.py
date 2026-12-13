"""Quantify ocular depth over the head skin, in the asset's rest space.

Compare approved V9 with an authorized assembled V10. A projected offset is
NOT distance to the closest point, an anatomical target, or a collision test.
"""
import argparse
import hashlib
import json
from pathlib import Path
import sys

import numpy as np

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "alan-v9"))
from sculpt_contours import Binary, classify, require  # noqa: E402


def surface_height(points, skin_triangles):
    # Cast a parallel front-to-back ray; reject edge-on and back layers.
    a, b, c = skin_triangles.transpose(1, 0, 2)

    def cross(u, v):
        return u[:, 0]*v[:, 1]-u[:, 1]*v[:, 0]

    denom = cross(b-a, c-a)
    usable = abs(denom) > 1.e-14
    denom[~usable] = 1.
    result = []
    for xy in points[:, :2]:
        alpha = cross(b[:, :2]-xy, c[:, :2]-xy)/denom
        beta = cross(c[:, :2]-xy, a[:, :2]-xy)/denom
        gamma = 1.-alpha-beta
        inside = usable & (alpha >= 0.) & (beta >= 0.) & (gamma >= 0.)
        require(inside.any(), "Rest skin does not cover a sample")
        result.append(np.max((a[:, 2]*alpha+b[:, 2]*beta+c[:, 2]*gamma)[inside]))
    return np.asarray(result)


def measure(path):
    raw = path.read_bytes()
    model = Binary(raw)
    mesh = model.g["meshes"][0]
    p = mesh["primitives"][0]
    xyz = model.get(p["attributes"]["POSITION"]).astype(float)
    faces = model.get(p["indices"]).reshape(-1, 3)
    slots = dict(zip(mesh["extras"]["targetNames"], p["targets"], strict=True))
    ids = ("jawOpen", "noseSneerLeft", "noseSneerRight", "browDownLeft", "browDownRight")
    deltas = {k: model.get(slots[k]["POSITION"]) for k in ids}
    head, _ = classify(xyz, faces, deltas)
    skin = xyz[faces[np.all(head[faces], axis=1)]]
    metrics = {}
    for tag, side, sign in (("_L", "Left", 1), ("_R", "Right", -1)):
        def read(part):
            m = next(m for m in model.g["meshes"] if m["name"] == "Alan_"+part+tag)
            return model.get(m["primitives"][0]["attributes"]["POSITION"]).astype(float)
        brow_ids = np.flatnonzero(np.any(deltas["browDown"+side] != 0., axis=1) & (sign*xyz[:, 0]>0.))
        brow = max(np.split(brow_ids, np.flatnonzero(np.diff(brow_ids)!=1)+1), key=len)
        require(len(brow) == 46*16, "Expected isolated brow sections")
        front = {}
        for name, points in (("pupilCenter", read("Pupil")[:1]),
                             ("upperMarginMean9", read("LidUpper")[:65:8]),
                             ("lowerMarginMean9", read("LidLower")[:65:8]),
                             ("browAxisMean46", xyz[brow].reshape(46, 16, 3).mean(1))):
            front[name] = float(np.mean(points[:, 2]-surface_height(points, skin)))
        count = sum(len(read(k)) for k in ("Iris", "IrisRing", "Pupil"))
        metrics[side] = {"projectionM": front, "opticalVertices": count}
    return {"sha256": hashlib.sha256(raw).hexdigest(), "eyes": metrics}


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("baseline", type=Path)
    ap.add_argument("candidate", type=Path)
    args = ap.parse_args()
    baseline = measure(args.baseline)
    candidate = measure(args.candidate)
    for side in ("Left", "Right"):
        prior = baseline["eyes"][side]
        now = candidate["eyes"][side]
        require(now["opticalVertices"] > prior["opticalVertices"], "No optical retopology")
        for k, v in now["projectionM"].items():
            require(0. < v < prior["projectionM"][k], "Unexpected projection: "+side+" "+k)
    print(json.dumps({"baseline": baseline, "candidate": candidate}, sort_keys=True))
