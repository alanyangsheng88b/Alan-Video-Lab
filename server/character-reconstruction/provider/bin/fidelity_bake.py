#!/usr/bin/env python3
"""V3.1 visible reference baking for the trusted TripoSR CPU provider, not arbitrary GLBs.

The raw material remains the fallback, not an estimate of observed surface
color. This script does not add geometry, remove lighting, or infer a rig.
"""
import argparse
import io
import json
import resource
from pathlib import Path
from time import perf_counter

import numpy as np
from PIL import Image
from scipy import ndimage as ndi
from scipy.spatial.transform import Rotation

import visible_bake as vb

p = vb.provider
SIZES = (1024, 2048, 4096)


def align(v, faces, mask):
    """Constrained weak perspective. Warp the projector, never the mesh or evaluation camera."""
    y, x = np.nonzero(mask)
    if len(y) < 64:
        raise ValueError("Insufficient source mask")
    h, w = mask.shape
    assert h == w
    target = np.array([(x.min()+x.max()+1), (y.min()+y.max()+1)])/(2*h)
    extent = max(x.max()-x.min()+1, y.max()-y.min()+1)/h
    truth = np.asarray(Image.fromarray(mask).resize((128, 128), Image.Resampling.NEAREST))

    def frame(angles):
        R = Rotation.from_euler("yxz", angles, degrees=True).as_matrix().astype('f4')
        view = v @ R.T
        extent3 = float(np.ptp(view[:, :2], axis=0).max())
        if extent3 < 1e-6:
            raise ValueError("Degenerate mesh")
        scale = extent / extent3
        center = (view[:, :2].min(0)+view[:, :2].max(0))*.5
        return R, view, np.array([scale, scale, *(target-center*[scale, -scale])])

    def score(view, camera):
        sil = np.isfinite(vb.zbuffer(view, faces, camera, 128))
        return float((sil & truth).sum() / max(1, (sil | truth).sum()))

    angles = np.zeros(3)
    R, view, cam = frame(angles)
    initial = best = score(view, cam)
    # Prefer TripoSR's native +Z pose. Only accept nudges if the silhouette gain
    # clears the error of the coarse mask; no search over mirrored/rear cameras.
    for axis, delta in enumerate([4., 4., 2.]):
        original = angles.copy()
        for sign in [-1, 1]:
            trial = original.copy()
            trial[axis] += delta*sign
            rot, verts, c = frame(trial)
            val = score(verts, c)
            if val > best+.008:
                best, R, view, cam, angles = val, rot, verts, c, trial

    for step in [.012, .006, .003]:
        for axis in [2, 3, 0]:
            start = cam.copy()
            for sign in [-1, 1]:
                trial = start.copy()
                if axis:
                    trial[axis] += sign*step
                else:
                    trial[:2] *= 1+sign*step
                val = score(view, trial)
                if val > best:
                    best, cam = val, trial
    if best < .55:
        raise ValueError("Insufficient image-to-mesh overlap; raw retained")
    return R, cam, initial, best, angles


def fragments(uv, faces, size, batch=150000):
    """Stream barycentric weights instead of allocating 4K position/normal images."""
    tri = uv[faces].astype('f8')*size-.5
    lo = np.maximum(np.ceil(tri.min(1)).astype(int), 0)
    hi = np.minimum(np.floor(tri.max(1)).astype(int), size-1)
    extent = np.maximum(hi-lo+1, 0)
    count = extent[:, 0]*extent[:, 1]
    end = np.cumsum(count)
    if end[-1] > size*size*60:
        raise ValueError("Excessive UV overlaps")
    a, b, c = tri.transpose(1, 0, 2)
    b, c = b-a, c-a

    def cross(s, t):
        return s[:, 0]*t[:, 1] - s[:, 1]*t[:, 0]

    determinant = cross(b, c)
    for start in range(0, int(end[-1]), batch):
        k = np.arange(start, min(start+batch, int(end[-1])))
        ids = np.searchsorted(end, k, side='right')
        q = k-(end[ids]-count[ids])
        x = lo[ids, 0]+q % extent[ids, 0]
        y = lo[ids, 1]+q // extent[ids, 0]
        delta = np.column_stack((x, y))-a[ids]
        d = determinant[ids]
        with np.errstate(divide='ignore', invalid='ignore'):
            s, t = cross(delta, c[ids])/d, cross(b[ids], delta)/d
            u = 1-s-t
            keep = (s >= -1e-6) & (t >= -1e-6) & (u >= -1e-6)
        if keep.any():
            yield y[keep], x[keep], ids[keep], np.column_stack([u[keep], s[keep], t[keep]]).astype('f4')


def projectors(sources, v, normals, faces, depth_size):
    """Optional extra references require known yaw and a shared pose. No inferred photos."""
    for source, matte, degrees, sha, method in sources:
        base = Rotation.from_euler('y', -degrees, degrees=True).as_matrix().astype('f4')
        mask = np.asarray(matte) >= 160
        R, cam, initial, best, angles = align(v @ base.T, faces, mask)
        R = R @ base
        verts = v @ R.T
        a, b, c = verts[faces].transpose(1, 0, 2)
        fn = np.cross(b-a, c-a)
        fn /= np.linalg.norm(fn, axis=1, keepdims=True).clip(1.e-12)
        dist = ndi.distance_transform_edt(mask).astype('f4')
        # Avoid the gray composite at matte edges. Scale feather to source pixels.
        alpha = np.asarray(matte, dtype='f4')/255
        fade = np.clip((dist-1)/max(2, len(dist)*.006), 0, 1)*np.clip((alpha-.68)/.29, 0, 1)
        yield dict(verts=verts, normals=normals @ R.T, faces=faces, fn=fn, cam=cam,
                   depth=vb.zbuffer(verts, faces, cam, depth_size),
                   source=np.asarray(source), fade=fade,
                   info=dict(yawDegrees=degrees, inputSha256=sha, imageConditioning=method,
                             size=list(source.size), correctionYXZDegrees=angles.tolist(),
                             camera=cam.tolist(), worldToCamera=R.tolist(),
                             silhouetteFitIoU128=dict(initial=initial, fitted=best)))


def sample(P, ids, bary):
    """Compare the *facet plane* at the depth-buffer pixel, not two different rays."""
    fn = P['fn'][ids]
    keep = np.flatnonzero(fn[:, 2] > .055)
    faces = P['faces'][ids[keep]]
    points = np.einsum('ij,ijk->ik', bary[keep], P['verts'][faces])
    facing = np.einsum('ij,ij->i', bary[keep], P['normals'][faces, 2])
    confidence = np.clip((facing-.12)/.48, 0, 1)
    confidence *= np.clip((fn[keep, 2]-.055)/.16, 0, 1)
    projected = vb.project(points, P['cam'])
    d = len(P['depth'])
    pixel = np.floor(projected*d).astype(int).clip(0, d-1)
    delta = ((pixel+.5)/d-projected) / (P['cam'][:2]*[1., -1.])
    reference = points[:, 2] - np.sum(delta*fn[keep, :2], axis=1)/fn[keep, 2]
    nearest = P['depth'][pixel[:, 1], pixel[:, 0]]
    # Up to 2e-5 model units of roundoff at a 1-unit scale. Do not let thin
    # layers leak the reference to hidden geometry via a broad soft z threshold.
    confidence *= (np.abs(reference-nearest) < 2.e-5)
    xy = (projected * len(P['fade']) - .5).T[::-1]
    confidence *= ndi.map_coordinates(P['fade'], xy, order=1)
    valid = confidence > .002
    # Sample the native conditioned source, not the encoder's reduced image.
    clr = np.column_stack([ndi.map_coordinates(P['source'][:, :, c], xy[:, valid],
                                              order=1, output=np.float32) for c in range(3)])
    return keep[valid], confidence[valid], clr


def extend(rgb, valid, radius):
    """Fill only UV gutters. Bound peak working memory on a 4096-pixel atlas."""
    for y in range(0, len(valid), 512):
        for x in range(0, len(valid), 512):
            y0, x0 = max(0, y-radius), max(0, x-radius)
            yy, xx = slice(y0, y+512+radius), slice(x0, x+512+radius)
            tile = valid[yy, xx]
            if tile.all() or not tile.any():
                continue
            dist, indices = ndi.distance_transform_edt(~tile, return_indices=True)
            needs = (dist > 0) & (dist <= radius)
            rgb[yy, xx][needs] = rgb[yy, xx][tuple(indices[:, needs])]


def bake(inp, raw, receipt, output, size=1024, *, views=()):
    """Produce a distinct .glb plus .visibility.png confidence and .json receipt."""
    start = perf_counter()
    if size not in SIZES or len(views) > 3:
        raise ValueError("Use 1024, 2048 or 4096; at most three optional views")
    extra = [float(deg) for deg, path in views]
    if not all(-180 <= deg < 180 for deg in extra) or len(set([0, *extra])) != 1+len(extra):
        raise ValueError("Additional yaw must be unique and in [-180,180)")
    png = output.with_suffix('.visibility.png')
    record = output.with_suffix('.json')
    if output.suffix != '.glb':
        raise ValueError("Expected .glb")
    if any(f.exists() or f.is_symlink() for f in [png, output, record]):
        raise FileExistsError("Choose a new output name")
    prev = json.loads(receipt.read_text())
    if (prev["provider"] != "TripoSR-CPU" or prev["checkpoint"] != p.WEIGHT_SHA
        or prev["sourceCommit"] != p.SOURCE or prev["glbSha256"] != p.digest(raw)
        or prev["inputSha256"] != p.digest(inp)):
        raise ValueError("Input, model or mesh provenance mismatch")
    sources = []
    seen = set()
    for yaw, path in [(0., inp), *views]:
        sha = p.digest(path)
        if sha in seen:
            raise ValueError("Duplicate input")
        seen.add(sha)
        source, method, matte = p.prepare(path, with_alpha=True, occupancy=prev.get("foregroundRatio", .85))
        if not yaw and method != prev["imageConditioning"]:
            raise ValueError("Conditioning mismatch")
        sources.append((source, matte, float(yaw), sha, method))
    doc, chunk, faces, v, uv, normals, texture = vb.parse_raw(raw.read_bytes())
    depth_size = min(2048, max(1024, size))
    cameras = list(projectors(sources, v, normals, faces, depth_size))
    rgb = np.array(texture.resize((size, size), Image.Resampling.BILINEAR))
    valid = np.zeros((size, size), bool)
    visibility = np.zeros((size, size), 'u1')
    for y, x, ids, bary in fragments(uv, faces, size):
        valid[y, x] = True
        colors = np.zeros((len(x), 3), 'f4')
        weights = np.zeros(len(x), 'f4')
        # Favor the least-oblique view; fuse in linear light where cameras overlap.
        alpha = np.zeros(len(x), 'f4')
        for camera in cameras:
            i, strength, reference = sample(camera, ids, bary)
            weight = strength**4
            weights[i] += weight
            colors[i] += (reference/255)**2.2 * weight[:, None]
            alpha[i] = np.maximum(alpha[i], strength)
        i = weights > 0
        mix = alpha[i, None]
        new = colors[i]/weights[i, None]
        old = (rgb[y[i], x[i]].astype('f4')/255)**2.2
        rgb[y[i], x[i]] = np.rint(255*((1-mix)*old + mix*new).clip(0, 1)**(1/2.2)).astype('u1')
        visibility[y, x] = np.rint(alpha*255).astype('u1')
    visible = int((visibility > 12).sum())
    if not visible:
        raise ValueError("No visible source texels; raw retained")
    extend(rgb, valid, max(4, size//128))
    rendered = vb.replace_png(doc, chunk, Image.fromarray(rgb))
    check = vb.parse_raw(rendered)
    if not all(np.array_equal(a, b) for a, b in zip((faces, v, uv, normals), check[2:6])):
        raise RuntimeError("Unexpected geometric change")
    with output.open('xb') as f:
        f.write(rendered)
    with png.open('xb') as f:
        Image.fromarray(visibility).save(f, format='PNG')
    views_meta = [x['info'] for x in cameras]
    result = dict(provider="TripoSR-CPU + V3.1 visible reference texture", rawGLB=prev["glbSha256"],
                  inputSha256=prev["inputSha256"], glbSha256=p.digest(output), textureSize=size,
                  cameraFit="bounded orthographic extrinsics, isotropic scale, translation",
                  silhouetteFitIoU128=views_meta[0]['silhouetteFitIoU128'], views=views_meta,
                  depthSize=depth_size, visibleTexels=visible, validTexels=int(valid.sum()),
                  visibilitySha256=p.digest(png), visibility="UV-space source weight 0..255. 0 means inferred or gutter.",
                  seconds=perf_counter()-start, rssPeakKiB=resource.getrusage(resource.RUSAGE_SELF).ru_maxrss,
                  faces=len(faces), rigged=False, geometryAndUVUnchanged=True,
                  limitations="Texture only, retains source lighting. Occluded/back surfaces remain learned estimates unless covered by a supplied view. Not geometry, a rig or an identity score.")
    with record.open('x') as f:
        json.dump(result, f, indent=2)
        f.write('\n')
    return result


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    for arg in ('input', 'raw', 'receipt', 'output'):
        parser.add_argument('--'+arg, type=Path, required=True)
    parser.add_argument('--size', type=int, choices=SIZES, default=1024)
    parser.add_argument('--view', action="append", nargs=2, default=[], metavar=("YAW", "IMAGE"))
    args = parser.parse_args()
    print(json.dumps(bake(args.input, args.raw, args.receipt, args.output, args.size,
                          views=[(float(angle), Path(path)) for angle, path in args.view])))
