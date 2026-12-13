"""Sample ocular collision and lid-seal invariants in an authorized V9 GLB.

Run in Blender with --factory-startup --disable-autoexec --python-exit-code 1.
Reads raw mesh data only, no scene, URI or animation scripts are executed.
"""
import itertools
import json
from pathlib import Path
import struct
import sys

import numpy as np
from mathutils.bvhtree import BVHTree


def require(value, note):
    if not value:
        raise ValueError(note)


def bvh(v, f):
    return BVHTree.FromPolygons(v.tolist(), f.tolist(), all_triangles=True, epsilon=0.)


def self_hit(tree, f):
    return any(i < j and set(f[i]).isdisjoint(f[j]) for i, j in tree.overlap(tree))


def parse(source):
    raw = Path(source).read_bytes()
    size = struct.unpack_from("<I", raw, 12)[0]
    require(raw[:4] == b"glTF" and raw[16:20] == b"JSON", "expected GLB")
    g = json.loads(raw[20:20+size])
    require(len(g["skins"][0]["joints"]) == 65, "body rig changed")
    meshes = {m["name"]: m for m in g["meshes"]}

    def block(spec, component):
        bv = g["bufferViews"][spec["bufferView"]]
        require(bv.get("buffer") == 0 and not bv.get("byteStride"), "expected local packed buffer")
        offset = spec.get("byteOffset", 0)
        pos = 28 + size + bv.get("byteOffset", 0) + offset
        kind = {5126: "<f4", 5123: "<u2", 5125: "<u4", 5121: "u1"}[component]
        return np.frombuffer(raw[pos:pos+bv["byteLength"]-offset], kind)

    def decode(id_):
        a = g["accessors"][id_]
        kind = a["componentType"]
        cols = {"VEC3": 3, "SCALAR": 1}[a["type"]]
        arr = np.zeros((a["count"], cols))
        if "bufferView" in a:
            arr[:] = block(a, kind)[:arr.size].reshape(arr.shape)
        if "sparse" in a:
            s = a["sparse"]
            rows = block(s["indices"], s["indices"]["componentType"])[:s["count"]]
            arr[rows] = block(s["values"], kind)[:len(rows)*cols].reshape((-1, cols))
        require(np.isfinite(arr).all(), "non-finite field")
        return arr

    def read(name, index=0):
        m = meshes[name]
        p = m["primitives"][index]
        f = decode(p["indices"]).astype(int).reshape(-1, 3)
        v = decode(p["attributes"]["POSITION"])
        require(f.max() < len(v) and f.min() >= 0, "bad index: "+name)
        n = decode(p["attributes"]["NORMAL"])
        require(np.allclose(np.linalg.norm(n, axis=1), 1., atol=.0001), "non-unit rest normal: "+name)
        d = {}
        for channel, slot in zip(m.get("extras", {}).get("targetNames", []), p.get("targets", []), strict=True):
            d[channel] = decode(slot["POSITION"])
            require(d[channel].shape == v.shape and np.max(abs(d[channel])) > 1.e-7, "no movement: "+channel)
            require("NORMAL" in slot, "missing motion normals: "+name)
            updated = n + decode(slot["NORMAL"])
            require(np.allclose(np.linalg.norm(updated, axis=1), 1., atol=.0001), "bad normal delta: "+channel)
        return v, f, d

    def brow(side):
        keys = ("browInnerUp", "browOuterUp"+side, "browDown"+side)
        m = next(m for m in g["meshes"] if all(k in m.get("extras", {}).get("targetNames", []) for k in keys))
        p = m["primitives"][0]
        v = decode(p["attributes"]["POSITION"])
        delta = np.stack([decode(p["targets"][m["extras"]["targetNames"].index(k)]["POSITION"]) for k in keys])
        affected = np.any(delta != 0, axis=(0, 2))
        same_side = v[:, 0]*(1. if side == "Left" else -1.) > 0
        ids = np.flatnonzero(affected & same_side)
        brow_ids = max(np.split(ids, np.flatnonzero(np.diff(ids) != 1)+1), key=len)
        require(len(brow_ids) == 46*16, "missing brow sections: "+side)
        triangles = decode(p["indices"]).astype(int).reshape(-1, 3)
        faces = triangles[np.isin(triangles, brow_ids).all(axis=1)] - brow_ids[0]
        return v[brow_ids], faces, delta[:, brow_ids]

    return read, brow


def check(source):
    read, brow = parse(source)
    projected_min = 1.
    brow_cases = 0
    poses = views = 0
    limits = []
    for tag, side in (("_L", "Left"), ("_R", "Right")):
        vertices, triangles, delta = brow(side)
        def area(points):
            a, b, c = points[triangles].transpose(1, 0, 2)
            return np.cross(b-a, c-a)
        neutral = area(vertices)
        for combination in itertools.product((0., 1.), repeat=3):
            candidate = vertices + np.einsum("i,ijk->jk", combination, delta)
            ratio = (area(candidate)*neutral).sum(1)/(neutral*neutral).sum(1)
            require(np.min(ratio)>0., "inverted brow patch: "+side)
            require(not self_hit(bvh(candidate, triangles), triangles), "brow self-intersection: "+side)
            projected_min = min(projected_min, float(np.min(ratio)))
            brow_cases += 1
        white = bvh(*read("Alan_EyeSclera"+tag)[:2])
        optical = [read("Alan_"+part+tag) for part in ("Iris", "IrisRing", "Pupil")]
        optical += [read("Alan_Pupil"+tag, j) for j in (1, 2)]
        vertices = np.concatenate([v for v, _, _ in optical])
        offsets = np.cumsum([0]+[len(v) for v, _, _ in optical])
        triangles = np.concatenate([f+offsets[j] for j, (_, f, _) in enumerate(optical)])
        gazes = []
        for x, y in itertools.product((-.004, 0., .004), (-.002, 0., .002)):
            iris = bvh(vertices+[x, y, 0.], triangles)
            require(not iris.overlap(white), f"{side} optics intersect sclera at {x},{y}")
            gazes.append(iris)
        surfaces = {item: read("Alan_"+item+tag) for item in ("LidUpper", "LidLower", "LashUpper", "LashLower")}
        for name, (v, _, motions) in surfaces.items():
            rows = 27 if name.startswith("Lid") else 5
            require(len(v) == rows*65, "unexpected strip topology: "+name)
            for key in ("eyeBlink", "eyeWide", "eyeSquint"):
                require(key+side in motions, "unbound side: "+name)
        # Match presenter antagonism: the eye closes *from* its current
        # aperture. Cheek pull remains independent through a blink.
        for blink, amount, lift in itertools.product((0., .35, .7, 1.), (-1., -.5, 0., .5, 1.), (0., .5, 1.)):
            weights = {"eyeBlink"+side: blink, "eyeWide"+side: max(amount, 0.)*(1-blink),
                       "eyeSquint"+side: max(-amount, 0.)*(1-blink), "cheekSquint"+side: lift}
            ref = (side, blink, amount, lift)
            points = {}
            shells = {}
            for name, (v, f, motions) in surfaces.items():
                p = v+sum(weights[k]*d for k, d in motions.items())
                tree = bvh(p, f)
                a, b, c = p[f].transpose(1, 0, 2)
                require(np.min(np.cross(b-a, c-a)[:, 2]) >= -1.e-11, f"{name} fold {ref}")
                require(not self_hit(tree, f), f"{name} self-crossing {ref}")
                require(not white.overlap(tree), f"{name} through sclera {ref}")
                for j, iris in enumerate(gazes):
                    require(not iris.overlap(tree), f"{name} through optics {ref}/{j}")
                shells[name] = tree
                points[name] = p[:65]
            for part in ("Upper", "Lower"):
                require(not shells["Lid"+part].overlap(shells["Lash"+part]), f"lash through {part} lid {ref}")
            for pair in ("Lid", "Lash"):
                up, down = points[pair+"Upper"], points[pair+"Lower"]
                require(np.min(up[:, 1]-down[:, 1]) >= -1.e-7, f"crossed {pair} margin {ref}")
                if blink == 1 or amount == -1:
                    gap = np.max(abs(up-down))
                    require(gap <= 1.e-7, f"open {pair} seal {ref}")
                    limits.append(float(gap))
            poses += 1
            views += len(gazes)
    return {"eyeSamples": poses, "poseGazePairs": views, "maxSealErrorM": max(limits),
            "browSamples": brow_cases, "minBrowAreaRatio": projected_min}


if __name__ == "__main__":
    print(json.dumps(check(sys.argv[sys.argv.index("--")+1]), sort_keys=True))
