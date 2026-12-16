"""Candidate-only materials for trusted, single-view V3.1 baked static GLBs.

Preserve body mesh bytes and UV. Never remove source ink unless a detachable,
closed accessory can replace it. Does not solve occluded appearance or rigging.
"""
from pathlib import Path
import argparse
import hashlib
import io
import json
import os
import resource
import struct
import time

import numpy as np
from PIL import Image
from scipy import ndimage as ndi
import trimesh

import fidelity_bake as fb
import eyewear_candidate as ew


def check(ok, reason):
    if not ok:
        raise ValueError(reason)


def pack(doc, chunk):
    doc["buffers"][0]["byteLength"] = len(chunk)
    meta = json.dumps(doc, allow_nan=False, separators=(",", ":")).encode()
    meta += b" " * (-len(meta) % 4)
    return (struct.pack("<4sIII4s", b"glTF", 2, len(meta) + len(chunk) + 28, len(meta), b"JSON")
            + meta + struct.pack("<I4s", len(chunk), b"BIN\0") + chunk)


def unpack(data):
    n = struct.unpack_from("<I", data, 12)[0]
    return json.loads(data[20:20+n]), data[28+n:]


def body_hash(doc, chunk):
    """Exact first-primitive geometry/UV/normal digest, ignoring texture offsets."""
    m = doc["meshes"][0]["primitives"][0]
    h = hashlib.sha256()
    for i in [m["indices"], *(m["attributes"][k] for k in sorted(m["attributes"]))]:
        v = doc["bufferViews"][doc["accessors"][i]["bufferView"]]
        h.update(chunk[v["byteOffset"]:v["byteOffset"] + v["byteLength"]])
    return h.hexdigest()


def source_rail(im, box):
    """Locate high-confidence rim ink, and estimate *hidden* substrate from
    nearby samples. Do not threshold an entire face or copy a prior template.
    """
    src = np.asarray(im, dtype="f4")
    a, b, c, d, t, bot, by = box * im.width
    w = ((b-a) + (d-c)) / 2
    check(w >= 12, "Frames below reliable source resolution")
    rails = []
    for lo, hi in [(a, b), (c, d)]:
        for yy in [t, bot]:
            row = src[int(yy), int(lo+.12*w):int(hi-.12*w)]
            rails.append(np.median(row, axis=0))
    ink = np.median(rails, axis=0)
    check(np.max(np.linalg.norm(rails-ink, axis=1)) <= 36, "Inconsistent rail ink")
    y, x = np.ogrid[:im.height, :im.width]
    x = x + .5
    y = y + .5
    width = max(1.25, .075*w)
    near = (x >= b-width) & (x <= c+width) & (abs(y-by) < 1.6*width)
    protect = np.zeros(near.shape, bool)
    interior = protect.copy()
    for lo, hi in [(a, b), (c, d)]:
        dx = abs(x - (lo+hi)/2) - (hi-lo)/2
        dy = abs(y - (bot+t)/2) - (bot-t)/2
        near |= abs(np.maximum(dx, dy)) <= width
        # Guard iris, pupil and eyelid interiors even if a detector overfits.
        protect |= (dx < -width) & (dy < -width)
        interior |= (dx < 0) & (dy < 0)
    arms = (((x < a) & (x >= a-.86*w)) | ((x > d) & (x <= d+.86*w))) & (abs(y-by) < .34*w)
    dist = np.linalg.norm(src-ink, axis=2)
    seeds = near & (dist <= 32)
    check(seeds.sum() >= 3.5*w, "Too little source evidence for frame removal")
    linked = ndi.binary_propagation(seeds, mask=(near | arms) & (dist < 36))
    # Allow only antialias coverage adjacent to the established stroke.
    edge = ndi.binary_dilation(linked, iterations=max(1, round(w*.045))) & (dist < 113)
    remove = (linked | edge) & ~protect
    check(remove.sum() <= 2.1*w*w, "Unexpectedly large print mask")
    # Estimate the occluded surface in source coordinates, across UV seams.
    # Diffuse the neighbouring field only into the ink footprint. Reject
    # fill from pupils and line art; no colour generation on the reverse.
    valid = ~remove & ~interior & (np.linalg.norm(src-ink, axis=2) > 34)
    valid &= ~ndi.binary_dilation(remove, iterations=1)
    blur = lambda a: ndi.gaussian_filter(a.astype("f4"), sigma=max(2.0, .19*w))
    mass = blur(valid)
    estimate = np.stack([blur(valid*src[...,i]) / mass.clip(.0001) for i in range(3)], 2)
    check(mass[remove].min() > .04, "No confident visible neighbouring colour")
    delta = (estimate - src) * remove[...,None]
    return delta, remove, protect, ink


def conform(obj, camera, faces, vertices, box):
    """Bend the flat V3.1 rim around local head depth, preserving both loops.
    The temples outside the face remain estimates, not observed anatomy.
    """
    n = 1600
    R = np.array(camera["worldToCamera"])
    cam = np.array(camera["camera"])
    depth = fb.vb.zbuffer(vertices @ R.T, faces, cam, n)*n*cam[0]
    p = obj.vertices @ R.T
    x, y = (fb.vb.project(p, cam)*n-.5).T
    z = p[:,2]*n*cam[0]
    check(min(x.min(), y.min()) >= 1 and max(x.max(), y.max()) < n-1, "Accessory clipped")
    a,b,c,d,_,_,_ = box*n
    width = ((b-a) + (d-c))/2
    radius = .043*width
    # Exact accessory silhouette + neighbouring radius, not max nose depth.
    nearest = ndi.maximum_filter(depth, size=3)[y.round().astype(int), x.round().astype(int)]
    finite = np.isfinite(nearest)
    check(finite.mean() > .4, "No reliable face surface")
    room = z-nearest
    col = x.round().astype(int)
    slack = np.full(n, np.inf)
    np.minimum.at(slack, col[finite], room[finite])
    limit = .36*width
    slack = np.clip(slack-.8*radius, 0, limit)
    # Lower envelope with a slope cap. A clipped nearest-column offset
    # introduces discontinuous folds on compact or tilted heads.
    local = ndi.minimum_filter1d(slack, 3)
    for i in range(1, n):
        local[i] = min(local[i], local[i-1]+.54)
    for i in range(n-2, -1, -1):
        local[i] = min(local[i], local[i+1]+.54)
    # C1 depth field: interpolate smooth coefficients instead of hard
    # per-column clipping, which flips thin marching-cubes triangles.
    local = ndi.gaussian_filter1d(local, 1.6*radius)
    # Keep a continuous contour at the hinge; do not move the ear stems.
    amt = ndi.map_coordinates(local, [x], order=3).clip(0)
    amt *= np.clip(1 - np.maximum.reduce([a-x, x-d, x*0])/(.36*width), 0, 1)
    # A smooth limiter applies the same clearance correction to the
    # surrounding rail. Never allow a reduction past the sampled head.
    for _ in range(8):
        excess = np.maximum(amt-slack[col], 0)
        if excess.max() < 1e-7:
            break
        i = excess.argmax()
        amt *= 1 - (excess[i]/amt[i])*np.exp(-.5*((x-x[i])/(2*radius))**2)
    check((amt <= slack[col] + 1e-6).all(), "Unsafe column displacement")
    # Backtrack if a thin marching-cubes triangle would turn over. Check
    # face directions *after* the float32 quantization used by glTF.
    for fraction in (1., .8, .6, .4, .2):
        moved = obj.vertices - (amt*fraction/(n*cam[0]))[:,None]*R[2]
        result = trimesh.Trimesh(vertices=moved.astype("f4"), faces=obj.faces, process=False)
        if np.min(np.einsum("ij,ij->i", obj.face_normals, result.face_normals)) > .001:
            result = trimesh.Trimesh(vertices=moved, faces=obj.faces, process=False)
            amt *= fraction
            break
    else:
        raise ValueError("Folded frame")
    check(result.is_volume and result.euler_number == -2 and result.body_count == 1, "Bad rim topology")
    front = finite & (x >= a) & (x <= d)
    scale = n*cam[0]
    return result, dict(sampleCount=int(front.sum()), acceptedFraction=fraction,
                        oldMedianClearance=float(np.median(room[front])/scale),
                        newMedianClearance=float(np.median((room-amt)[front])/scale),
                        minClearance=float((room-amt)[finite].min()/scale),
                        units="glTF units, projected vertex sample against 3x3 front depth; not a collision proof")


def attach_material(doc, chunk, roughness):
    """Core glTF metallicRoughness + optional reduced dielectric highlight."""
    # glTF G = roughness, B = metal. Non-colour texture, separate from albedo.
    pix = np.zeros((*roughness.shape, 3), dtype="u1")
    pix[...,1] = roughness
    buf = io.BytesIO()
    Image.fromarray(pix).save(buf, format="PNG")
    png = buf.getvalue()
    doc["bufferViews"].append(dict(buffer=0, byteLength=len(png), byteOffset=len(chunk)))
    doc["images"].append(dict(mimeType="image/png", bufferView=len(doc["bufferViews"])-1))
    doc["textures"].append(dict(source=len(doc["images"])-1))
    body = doc["materials"][0]
    body["name"] = "Source appearance | estimated regional roughness"
    body["pbrMetallicRoughness"].update(roughnessFactor=1., metallicFactor=0.,
                                        metallicRoughnessTexture=dict(index=len(doc["textures"])-1))
    extension = "KHR_materials_specular"
    doc["extensionsUsed"] = list(dict.fromkeys([*doc.get("extensionsUsed", []), extension]))
    body.setdefault("extensions", {})[extension] = dict(specularFactor=.25)
    return chunk + png + b"\0"*(-len(png)%4)


def reduce_shading(src, matte):
    """Estimate only a coherent, low-frequency gradient inside similar hues.
    Single-image heuristic, not physical intrinsic decomposition.
    """
    s = np.asarray(src, dtype="f4")
    y = np.maximum(12, s @ np.array([.213, .715, .072], "f4"))
    h = len(y)
    ok = (np.asarray(matte) > 239) & (y > 75) & (y < 236)
    chroma = s / y[...,None]
    # Within-material, horizontal paired observations, not all foreground pixels.
    d = max(5, int(.04*h))
    same = ok[:,d:] & ok[:,:-d]
    same &= np.linalg.norm(chroma[:,d:]-chroma[:,:-d],axis=2) < .042
    diff = np.log(y[:,d:]/y[:,:-d])[same]
    if len(diff) < 256:
        return np.zeros_like(y), 0.
    slope = np.median(diff)*h/d
    consistent = np.mean(diff*np.sign(slope) > .008)
    if consistent < .6:
        return np.zeros_like(y), 0.
    # Preserve edges and linework; smooth roll-off rather than a clipping step.
    mix = np.clip((y-68)/55,0,1)*np.clip((248-y)/46,0,1)
    correction = -.055*np.tanh(slope*(np.arange(h)/h-.5)/.22)[None,:]*mix
    return correction.astype("f4"), float(slope)


def build(inp, baked, output, *, occupancy=.85, frames=False, delight=False, pbr=True, base_bake=None):
    start = time.monotonic()
    digest = fb.p.digest
    note = output.with_suffix(".json")
    check(output.suffix == ".glb" and not any(p.exists() or p.is_symlink() for p in [output, note]),
          "New output GLB and report paths required")
    prior = json.loads(baked.with_suffix(".json").read_text())
    visibility = (base_bake or baked).with_suffix(".visibility.png")
    if base_bake is not None:
        parent_path = base_bake.with_suffix(".json")
        parent = json.loads(parent_path.read_text())
        check(prior["sourceReceiptSha256"] == digest(parent_path)
              and prior["sourceGlbSha256"] == parent["glbSha256"] == digest(base_bake)
              and prior["textureUnchanged"] and prior["views"] == parent["views"],
              "Incompatible base UV receipt")
        prior["visibilitySha256"] = parent["visibilitySha256"]
    check(prior["glbSha256"] == digest(baked) and prior["inputSha256"] == digest(inp)
          and prior["visibilitySha256"] == digest(visibility), "Wrong source, baked GLB or mask")
    view = prior["views"][0]
    check(len(prior["views"]) == 1 and view["yawDegrees"] == 0
          and view["inputSha256"] == prior["inputSha256"], "Require single front source")
    im, method, matte = fb.p.prepare(inp, with_alpha=True, occupancy=occupancy)
    check(list(im.size) == view["size"] and method == view["imageConditioning"], "Wrong conditioning")
    doc, chunk, faces, vertices, uv, normals, texture = fb.vb.parse_raw(baked.read_bytes())
    before_hash = body_hash(doc, chunk)
    size = texture.width
    check(size in fb.SIZES and texture.height == size and prior["textureSize"] == size, "Invalid texture size")
    with Image.open(visibility) as mask:
        check(mask.mode == "L" and mask.size == texture.size, "Invalid visibility map")
        visible = np.array(mask)
    report = dict(version="v3.2-material/1", inputSha256=prior["inputSha256"], baseGLBSha256=prior["glbSha256"],
                  visibilitySha256=prior["visibilitySha256"], geometrySHA256=before_hash,
                  rigged=False, inferred="Occluded colours, accessory depth, PBR and hidden surfaces")
    accessory = None
    box = ew.detect(im, matte) if frames else None
    if frames:
        check(box is not None, "No reliable paired rectangular frame evidence; keep original")
        delta, remove, protect, ink = source_rail(im, box)
        accessory, detail = conform(ew.make_frames(box, view, faces, vertices), view, faces, vertices, box)
        report["frame"] = dict(rails=box.tolist(), depth=detail, inkRGB=ink.tolist(), inferredPixels=int(remove.sum()),
                               protectedPixelChanges=int(np.count_nonzero(remove & protect)),
                               triangles=len(accessory.faces), closed=bool(accessory.is_watertight),
                               loops=int(1-accessory.euler_number//2))
    correction, slope = reduce_shading(im, matte) if delight else (None, None)
    report["estimatedHorizontalGradient"] = slope
    R = np.array(view["worldToCamera"])
    cam = np.array(view["camera"])
    v = vertices @ R.T
    rgb = np.array(texture)
    valid = np.zeros((size, size), bool)
    roughness = np.full((size, size), 218, "u1")
    n_ink = n_delight = 0
    yy, xx = np.nonzero(np.asarray(matte) > 160)
    top, bottom = yy.min(), yy.max()
    for y, x, ids, bary in fb.fragments(uv, faces, size):
        valid[y, x] = True
        ok = visible[y,x] > 1
        if not ok.any():
            continue
        y, x = y[ok], x[ok]
        points = np.einsum("ij,ijk->ik", bary[ok], v[faces[ids[ok]]])
        xy = (fb.vb.project(points,cam)*im.width - .5).T[::-1]
        def project(arr):
            return ndi.map_coordinates(arr,xy,order=1,mode="constant")
        weight = visible[y,x].astype("f4")/255.
        color = rgb[y,x].astype("f4")
        if accessory is not None:
            diff = np.stack([project(delta[...,k]) for k in range(3)], axis=-1)
            amount = weight * (ndi.map_coordinates(protect,xy,order=0) == 0)
            n_ink += int(np.sum((np.abs(diff).max(axis=1) > .5) & (amount > 0)))
            color = np.clip(color + diff*amount[:,None], 0, 255)
        if delight:
            amount = project(correction) * weight
            n_delight += int(np.sum(np.abs(amount)>.002))
            color = np.clip(color * (1+amount[:,None]), 0, 255)
        rgb[y,x] = np.rint(color)
        if pbr:
            # Heuristic zones only; no claim of garment or skin segmentation.
            yfrac = (xy[0]-top)/(bottom-top)
            warm = np.clip((color[:,0]-color[:,2]-16)/29,0,1)
            head = np.clip((.34-yfrac)/.17,0,1)
            dark = np.clip((118-color.mean(1))/72,0,1)
            smooth = 235 - 45*warm - 60*head*dark
            if box is not None:
                a,b,c,d,t,bot,_ = box
                eyes = np.maximum.reduce([np.hypot((xy[1]/im.width-(lo+hi)/2)/((hi-lo)*.38),
                                              (xy[0]/im.width-(bot+t)/2)/((bot-t)*.42)) < 1
                                          for lo,hi in [(a,b),(c,d)]])
                smooth[eyes] = 112
            roughness[y,x] = np.rint(218+(smooth-218)*weight)
    if n_ink or n_delight:
        fb.extend(rgb, valid, max(4,size//128))
        doc, chunk = unpack(fb.vb.replace_png(doc, chunk, Image.fromarray(rgb)))
    if accessory is not None:
        check(n_ink > 0, "No visible source print to replace")
        report["frame"]["affectedAtlasSamples"] = n_ink
        doc, chunk = unpack(ew.add(doc, chunk, accessory, ((ink/255.)**2.2).tolist()))
    if pbr:
        fb.extend(roughness, valid, max(4,size//128))
        chunk = attach_material(doc, chunk, roughness)
        report["pbr"] = dict(roughnessRange=[int(roughness.min()),int(roughness.max())], specularFactor=.25,
                             body="Estimated source zones, not observed physical BRDF")
    report["shadingAffectedSamples"] = n_delight
    data = pack(doc, chunk)
    check(body_hash(*unpack(data)) == before_hash, "Body geometry, normals or UV changed")
    with output.open("xb") as file:
        file.write(data)
    report.update(glbSha256=digest(output), seconds=round(time.monotonic()-start,3),
                  peakKiB=resource.getrusage(resource.RUSAGE_SELF).ru_maxrss)
    with note.open("x") as file:
        json.dump(report,file,allow_nan=False,indent=2)
    return report


if __name__ == "__main__":
    os.umask(0o077)
    parser = argparse.ArgumentParser(description=__doc__)
    for k in ["input", "baked", "output"]:
        parser.add_argument("--"+k, type=Path, required=True)
    parser.add_argument("--base-bake", type=Path, help="Original V3.1 GLB for a V3.2 face relief derivative")
    parser.add_argument("--occupancy", type=float, default=.85)
    parser.add_argument("--frames", action="store_true", help="Require high-confidence dark rectangular rims")
    parser.add_argument("--delight", action="store_true", help="Try a bounded single-image shade prior")
    parser.add_argument("--no-pbr", action="store_true", help="Keep existing material for an ablation")
    a = parser.parse_args()
    print(json.dumps(build(a.input, a.baked, a.output, occupancy=a.occupancy,
                           frames=a.frames, delight=a.delight, pbr=not a.no_pbr, base_bake=a.base_bake)))
