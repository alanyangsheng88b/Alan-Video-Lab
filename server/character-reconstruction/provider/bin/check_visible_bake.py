"""Independent, offline verification of a trusted visible_bake.py GLB/receipt pair.

Usage: python bin/check_visible_bake.py --input subject.png --raw raw.glb \
      --receipt raw.json --baked projected.glb
"""
import argparse
import hashlib
import json
from pathlib import Path
import struct

import numpy as np
import visible_bake as vb


def require(condition, message):
    if not condition:
        raise ValueError(message)


def digest(data):
    return hashlib.sha256(data).hexdigest()


def read(path):
    data = path.read_bytes()
    require(len(data) == struct.unpack_from("<I", data, 8)[0], "GLB length mismatch")
    n, kind = struct.unpack_from("<I4s", data, 12)
    require(kind == b"JSON", "JSON chunk required")
    j = json.loads(data[20:20+n])
    d, kind = struct.unpack_from("<I4s", data, 20+n)
    b = data[28+n:]
    require(kind == b"BIN\0" and len(b) == d, "BAD binary data length")
    require(len(j["buffers"]) == 1 and j["buffers"][0].get("uri") is None, "Not self-contained")
    require(len(j["images"]) == 1 and j["images"][0]["mimeType"] == "image/png", "PNG required")
    require(len(j["meshes"]) == 1 and len(j["meshes"][0]["primitives"]) == 1, "One mesh required")
    p = j["meshes"][0]["primitives"][0]
    require(set(p["attributes"]) == {"POSITION","NORMAL","TEXCOORD_0"}, "Missing vertex channels")
    require(j["textures"][0]["source"] == 0, "Image not bound to texture")
    mat = j["materials"][p["material"]]["pbrMetallicRoughness"]
    require(mat["baseColorTexture"]["index"] == 0, "Texture not bound to base color")

    def view(i):
        v = j["bufferViews"][i]
        begin = v.get("byteOffset", 0)
        end = begin + v["byteLength"]
        require(v["buffer"] == 0 and 0 <= begin < end <= len(b), "Bad buffer range")
        return b[begin:end]

    attrs = dict(p["attributes"], indices=p["indices"])
    geometry = {k:digest(view(j["accessors"][i]["bufferView"])) for k,i in attrs.items()}
    png = view(j["images"][0]["bufferView"])
    require(png[:8] == b"\x89PNG\r\n\x1a\n", "Invalid PNG")
    return {"sha":digest(data), "geometry":geometry, "png":digest(png),
            "dimensions":list(struct.unpack_from(">II",png,16)),
            "topology":{k:j.get(k) for k in ["accessors","meshes","nodes","scenes","skins","animations"]}}


def check(inp, raw, receipt, baked):
    original, corrected = read(raw), read(baked)
    src = json.loads(receipt.read_text())
    dst = json.loads(baked.with_suffix(".json").read_text())
    require(src["provider"] == "TripoSR-CPU", "Not the raw provider")
    require(src["checkpoint"] == vb.provider.WEIGHT_SHA, "Unexpected checkpoint")
    require(src["sourceCommit"] == vb.provider.SOURCE, "Unexpected source revision")
    require(src["inputSha256"] == dst["inputSha256"] == digest(inp.read_bytes()), "Wrong input")
    require(src["glbSha256"] == dst["rawGLB"] == original["sha"], "Wrong raw GLB")
    require(dst["glbSha256"] == corrected["sha"], "Wrong derivative")
    require(original["geometry"] == corrected["geometry"], "Changed geometry accessor bytes")
    require(original["topology"] == corrected["topology"], "Changed mesh, accessor or node definitions")
    require(original["png"] != corrected["png"], "No new PNG")
    require(corrected["dimensions"] == [dst["textureSize"]]*2, "PNG size mismatch")
    require(0 < dst["visibleTexels"] < dst["validTexels"], "Expected only partial visibility")
    require(dst["silhouetteFitIoU128"]["fitted"] >= .55, "Silhouette threshold failed")

    # Two overlapping triangles. The front triangle must win regardless of face order.
    v = np.array([[0,0,-.7],[1,0,-.7],[0,1,-.7],[0,0,.4],[1,0,.4],[0,1,.4]])
    f = np.arange(6).reshape(2,3)
    for faces in (f,f[::-1]):
        z = vb.zbuffer(v,faces,[1,1,0,1],32)
        require(abs(z[16,3]-.4) < 1e-6 and np.isneginf(z[0,31]), "Occlusion test failed")

    return {"provenanceVerified": True, "unchangedAccessorSHA256":original["geometry"],
            "sourcePNG":original["png"], "updatedPNG":corrected["png"], "depthOrderTest":True,
            "scope":"Artifact integrity only. This is not an independent identity or geometry evaluation."}


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    for key in ["input", "raw", "receipt", "baked"]:
        p.add_argument("--" + key, required=True, type=Path)
    args = p.parse_args()
    print(json.dumps(check(args.input,args.raw,args.receipt,args.baked),indent=2))

