"""Offline front-view dark rectangular rim hypothesis. Requires the visible-bake receipt.
No face recognition, added lenses, automatic rig or replacement of the raw character.
"""
import argparse
import json
from pathlib import Path
import struct

import numpy as np
from scipy.spatial import cKDTree
from skimage.measure import marching_cubes
import trimesh
import fidelity_bake as fb


def detect(source, matte):
    """Require a mirrored pair of bottom rails, uprights, top rails, bridge and interior ink.
    Fail closed on round rims, occluded faces, clutter, or an ambiguous second pair.
    """
    im = source.convert("L")
    size = min(source.width, 720)
    gray = np.asarray(im.resize((size, size)))
    fg = np.asarray(matte.resize((size, size))) > 160
    yy, xx = np.nonzero(fg)
    if not len(yy):
        return None
    height = int(np.ptp(yy))
    y0 = int(yy.min()+height*.035)
    y1 = int(yy.min()+height*.45)
    upper = gray[y0:y1][fg[y0:y1]]
    if upper.size < 256:
        return None
    ink = (gray < np.clip(np.percentile(upper, 85)*.72, 74, 124)) & fg
    hyps = []
    for y in range(y0, y1):
        row = np.where(np.diff(np.r_[False, ink[y], False]))[0].reshape(-1, 2)
        rails = [(int(x0), int(x1-1)) for x0, x1 in row if max(10, height*.022) <= x1-x0 <= height*.24]
        for left, right in zip(rails, rails[1:]):
            a, b = left
            c, d = right
            span = d-a
            w = (b-a+d-c)*.5
            if abs((b-a)-(d-c)) > .12*w or not .08*w <= c-b <= .58*w:
                continue
            region = np.flatnonzero(fg[y])
            if not len(region) or not .30 < span / max(1, np.ptp(region)) < .85:
                continue
            if abs(a+d - (int(region.max())+int(region.min()))) > .27*span:
                continue
            for h in range(max(7, round(.46*w)), min(y-y0, round(.95*w))+1):
                t = y-h
                # A bridge at eye level, not a single connected dark patch.
                bridge = ink[t+2:y-1, b+1:c]
                if (not bridge.size or not bridge.all(1).any() or bridge.mean() > .55):
                    continue
                corners = max(1, int(.08*w))
                top = min(ink[t, x0+corners:x1-corners+1].mean() for x0, x1 in [left, right])
                sides = min(ink[t+1:y, x-corners:x+corners+1].any(1).mean() for x in [a,b,c,d])
                if top < .91 or sides < .86:
                    continue
                middle = [ink[t+2:y-1, x0+2:x1-1].mean() for x0, x1 in [left, right]]
                if not all(.09 < v < .69 for v in middle):
                    continue
                bright = min((gray[t+2:y-1, x0+2:x1-1] > 150).mean() for x0, x1 in [left, right])
                if bright < .14:
                    continue
                bridge_y = np.flatnonzero(bridge.all(1)).mean()+t+2
                fit = np.array([a, b, c, d, t, y, bridge_y]) + .5
                hyps.append((top+sides+bright*.2 + h/w*.1, fit))
    if not hyps:
        return None
    best = max(hyps, key=lambda z:z[0])[1]
    if any(np.max(np.abs(c-best)) > .15*(best[3]-best[0]) for _, c in hyps):
        return None
    return best / size


def make_frames(box, doc, faces, vertices):
    """SDF union of two rounded rims, bridge and side arms; all in camera-local units."""
    R = np.array(doc["worldToCamera"])
    cam = np.array(doc["camera"])
    if not np.isclose(cam[0], cam[1]):
        raise ValueError("Requires isotropic camera")
    zoom = 1200
    depth = fb.vb.zbuffer(vertices @ R.T, faces, cam, zoom)*cam[0]*zoom
    a, b, c, d, t, bot, by = box * zoom
    w = (b-a+d-c)/2
    rad = w*.043
    band = depth[int(t-2*rad):int(bot+2*rad)]
    head = np.nonzero(np.isfinite(band))[1]
    lenses = band[:,int(a-2*rad):int(d+2*rad)]
    if not len(head) or np.isfinite(lenses).mean() < .97 or np.ptp(head) > 3.1*(d-a):
        raise ValueError("Insufficient facial depth support")
    z = float(np.max(lenses))+rad*1.7
    def flat(x, y):
        return [x, y, z]
    samples = []
    def sweep(path):
        for p, q in zip(path[:-1], path[1:]):
            n = max(2, int(np.ceil(np.linalg.norm(np.subtract(p,q))/(rad*.2))))
            samples.extend(np.linspace(p, q, n+1))

    for x0, x1 in [(a,b), (c,d)]:
        radius = min((bot-t)*.23, w*.16)
        path = []
        for j, (x,y) in enumerate([(x1-radius,bot-radius), (x0+radius,bot-radius),
                                    (x0+radius,t+radius), (x1-radius,t+radius)]):
            for angle in np.linspace(j*np.pi/2, (j+1)*np.pi/2, 10):
                path.append(flat(x+radius*np.cos(angle), y+radius*np.sin(angle)))
        sweep(path+[path[0]])
    sweep([flat(b, by), flat((b+c)/2, by-.6*rad), flat(c, by)])
    # Unseen hinges / ear stems are estimates. Keep them strictly outside
    # the measured head envelope instead of tunnelling into the face.
    for x, sign, side in [(a, -1, head.min()), (d, 1, head.max())]:
        stop = float(side+sign*2.4*rad)
        if not .05*w < (stop-x)*sign < 1.6*w:
            raise ValueError("Ambiguous temple width")
        contour = []
        for px in np.linspace(x, stop, 24):
            near = band[:, max(0,int(px-2*rad)):int(px+2*rad)+1]
            nearest = float(near.max()) if near.size else -np.inf
            col = max(z-.50*abs(px-x), nearest+rad*1.7)
            contour.append([px, by, col])
        if abs(contour[0][2]-z) > .8*rad:
            raise ValueError("Misaligned rim depth")
        sweep([flat(x, by)]+contour+[[stop, by, z-1.48*w], [stop, by+.20*w, z-1.74*w]])
    pts = np.asarray(samples)
    spacing = .77*rad
    start = pts.min(0)-2.5*rad
    dims = np.ceil((pts.max(0)+2.5*rad-start)/spacing).astype(int)+1
    if np.prod(dims) > 4_000_000:
        raise ValueError("Frame field over budget")
    tree = cKDTree(pts)
    field = np.empty(dims, dtype='f4')
    for i in range(0, len(field), 16):
        block = field[i:i+16]
        xyz = np.indices(block.shape).reshape(3,-1).T
        xyz[:,0] += i
        distance = tree.query(xyz*spacing+start, distance_upper_bound=rad*3)[0]
        block[:] = np.minimum(distance,rad*3).reshape(block.shape)-rad
    pos, idx, _, _ = marching_cubes(field, level=0., allow_degenerate=False)
    p = (pos*spacing+start) / zoom
    # Convert normalized projection coordinates to the original glTF local frame.
    p[:, 0] = (p[:, 0]-cam[2])/cam[0]
    p[:, 1] = (cam[3]-p[:, 1])/cam[1]
    p[:, 2] /= cam[0]
    obj = trimesh.Trimesh(vertices=p @ R, faces=idx, process=False)
    if obj.volume < 0:
        obj.invert()
    if not (obj.is_volume and obj.body_count == 1 and obj.euler_number == -2):
        raise ValueError("Accessory does not form one closed double-loop solid")
    return obj


def add(doc, chunk, obj, rgb):
    def append(data, kind):
        nonlocal chunk
        index = kind == "SCALAR"
        arr = np.ascontiguousarray(data, dtype="<u4" if index else "<f4")
        view = dict(buffer=0, byteOffset=len(chunk), byteLength=arr.nbytes,
                    target=34963 if index else 34962)
        acc = dict(bufferView=len(doc["bufferViews"]), componentType=5125 if index else 5126,
                   count=len(arr), type=kind, min=np.atleast_1d(arr.min(0)).tolist(),
                   max=np.atleast_1d(arr.max(0)).tolist())
        chunk += arr.tobytes()
        doc["bufferViews"].append(view)
        doc["accessors"].append(acc)
        return len(doc["accessors"])-1

    attrs = dict(POSITION=append(obj.vertices, "VEC3"), NORMAL=append(obj.vertex_normals, "VEC3"))
    prim = dict(attributes=attrs, indices=append(obj.faces.ravel(), "SCALAR"), material=len(doc["materials"]))
    doc["materials"].append(dict(name="Frame finish (inferred)",
        pbrMetallicRoughness=dict(baseColorFactor=[*rgb, 1], metallicFactor=.15, roughnessFactor=.34)))
    doc["meshes"].append(dict(name="Eyewear rim", primitives=[prim]))
    doc["scenes"][doc.get("scene",0)]["nodes"].append(len(doc["nodes"]))
    doc["nodes"].append(dict(name="Eyewear | inferred", mesh=len(doc["meshes"])-1,
        extras=dict(inferred=True, detachable=True, rigged=False)))
    doc["buffers"][0]["byteLength"] = len(chunk)
    meta = json.dumps(doc, separators=(",",":")).encode()
    meta += b" "*(-len(meta)%4)
    return (struct.pack("<4sIII4s", b"glTF", 2, 28+len(meta)+len(chunk), len(meta), b"JSON")
            +meta + struct.pack("<I4s", len(chunk), b"BIN\0")+chunk)


def candidate(inp, baked, output, occupancy=.85):
    p = fb.p
    receipt = json.loads(baked.with_suffix('.json').read_text())
    if receipt["inputSha256"] != p.digest(inp) or receipt["glbSha256"] != p.digest(baked):
        raise ValueError("Wrong image or projected GLB")
    report = output.with_suffix('.json')
    if output.suffix != '.glb' or output.exists() or report.exists():
        raise FileExistsError("Choose a new GLB output")
    camera = receipt['views'][0]
    im, method, matte = p.prepare(inp, with_alpha=True, occupancy=occupancy)
    if list(im.size) != camera['size'] or method != camera['imageConditioning']:
        raise ValueError("Wrong conditioning")
    box = detect(im, matte)
    if box is None:
        return {"emitted":False, "reason":"No unambiguous frontal rectangular frame pair"}
    doc, chunk, faces, vertices, *_ = fb.vb.parse_raw(baked.read_bytes())
    obj = make_frames(box, camera, faces, vertices)
    # Estimate material color from the actual dark front lower rails.
    a,b,c,d,t,y,bridge = (box*im.width).astype(int)
    arr = np.asarray(im)
    rail = np.concatenate([arr[y,a:b],arr[y,c:d]])
    rgb = (np.median(rail, axis=0)/255.)**2.2
    result = add(doc, chunk, obj, rgb.tolist())
    with output.open("xb") as dest:
        dest.write(result)
    outcome = dict(emitted=True, inputSha256=receipt['inputSha256'], projectedSha256=p.digest(baked),
        glbSha256=p.digest(output), sourceRails=box.tolist(), accessoryTriangles=len(obj.faces),
        connectedComponents=int(obj.body_count), closed=bool(obj.is_watertight), euler=int(obj.euler_number),
        signedVolume=float(obj.volume), rigged=False, originalBinaryPrefixUnchanged=
        result[28+struct.unpack_from("<I",result,12)[0]:][:len(chunk)] == chunk,
        scope="Unrigged geometry hypothesis. Front rim shape inferred from image evidence. Depth/temples inferred; no lenses, texture cleanup or print qualification.")
    with report.open("x") as file:
        json.dump(outcome, file, indent=2)
    return outcome


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    for key in ("input","baked","output"):
        parser.add_argument("--"+key, type=Path, required=True)
    parser.add_argument("--occupancy", type=float, default=.85)
    args = parser.parse_args()
    print(json.dumps(candidate(args.input, args.baked, args.output, args.occupancy)))
