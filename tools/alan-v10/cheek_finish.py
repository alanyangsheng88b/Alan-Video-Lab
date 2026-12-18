#!/usr/bin/env python3
"""Join the lighting across smooth two-chart cheek seams on the licensed V10.

Input is immutable. Only paired, previously split normal entries in an
external, exclusive output file are changed. No skin, GLB or art is bundled.
"""
import argparse
from collections import defaultdict
import hashlib
import json
import os
from pathlib import Path
import struct
import sys

import numpy as np

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'alan-v9'))
from sculpt_contours import Binary, classify, require, unit

OWNER_V10 = '43a36af72a8f85b20aeda972daa6e8ad5759493c7ce5a01bf597e285a6a1841a'
digest = lambda data: hashlib.sha256(data).hexdigest()


def split_pairs(xyz, triangles, normals, uv, joints, weights, motion, mask):
    """Prove the two copies share a smooth edge, skinning and all shape paths."""
    unique, inverse = np.unique(xyz, axis=0, return_inverse=True)
    inverse = inverse.reshape(-1)
    groups = defaultdict(list)
    for i in np.flatnonzero(mask):
        groups[inverse[i]].append(i)
    edges = defaultdict(set)
    for a, b in zip(triangles.ravel(), np.roll(triangles, -1, axis=1).ravel()):
        if mask[a]:
            edges[a].add(inverse[b])
        if mask[b]:
            edges[b].add(inverse[a])
    pairs = []
    sizes = np.bincount(inverse, minlength=len(unique))
    for key, copies in groups.items():
        # Leave triple chart junctions, open ends, corners and hard edges alone.
        if len(copies) != 2 or sizes[key] != 2:
            continue
        i, j = copies
        if len(edges[i] & edges[j]) != 2 or np.linalg.norm(uv[i] - uv[j]) < .015:
            continue
        if any(not np.array_equal(f[i], f[j]) for f in (joints, weights, *motion.values())):
            continue
        n = unit(normals[copies])
        angle = np.degrees(np.arccos(np.clip(n[0] @ n[1], -1., 1.)))
        if .15 < angle <= 10.:
            pairs.append((i, j))
    return np.asarray(pairs, dtype=int).reshape(-1, 2)


def angle(a, b):
    return np.degrees(np.arccos(np.clip((unit(a) * unit(b)).sum(axis=1), -1., 1.)))


def finish(raw):
    require(digest(raw) == OWNER_V10, 'Expected exact licensed Alan V10 input')
    model = Binary(raw)
    mesh = model.g['meshes'][0]
    p = mesh['primitives'][0]
    attrs = p['attributes']
    xyz, normals, uv, joints, weights = (model.get(attrs[k]).astype(float) for k in
        ('POSITION', 'NORMAL', 'TEXCOORD_0', 'JOINTS_0', 'WEIGHTS_0'))
    faces = model.get(p['indices']).reshape(-1, 3)
    deltas = {k: model.get(t['POSITION']) for k, t in
              zip(mesh['extras']['targetNames'], p['targets'], strict=True)}
    head, _ = classify(xyz, faces, deltas)
    x, y, z = xyz.T
    cheek = head & (abs(x) >= .040) & (abs(x) < .115) & (y > .645) & (y < .745) & (z > .045)
    pairs = split_pairs(xyz, faces, normals, uv, joints, weights, deltas, cheek)
    require(len(pairs) > 0, 'No verified smooth cheek seams')
    i, j = pairs.T
    before = angle(normals[i], normals[j])
    # Spherical midpoint minimises maximum angular change and is independent
    # of the tessellation density on either side of the UV discontinuity.
    common = unit(unit(normals[i]) + unit(normals[j])).astype('<f4')
    a = model.g['accessors'][attrs['NORMAL']]
    view = model.g['bufferViews'][a['bufferView']]
    require(a['type'] == 'VEC3' and a['componentType'] == 5126 and
            not a.get('sparse') and not view.get('byteStride'), 'Unpacked NORMAL required')
    start = 28 + struct.unpack_from('<I', raw, 12)[0] + view.get('byteOffset', 0) + a.get('byteOffset', 0)
    out = bytearray(raw)
    normals_out = np.frombuffer(out, dtype='<f4', count=len(normals)*3, offset=start).reshape(-1, 3)
    require(np.array_equal(normals_out, normals), 'Wrong byte offset')
    normals_out[i] = normals_out[j] = common
    after = Binary(out).get(attrs['NORMAL']).astype(float)
    require(np.array_equal(after[i], after[j]), 'Edited seam is not continuous')
    changed = np.flatnonzero(np.any(after != normals, axis=1))
    require(np.array_equal(changed, np.sort(pairs.ravel())), 'Unexpected normal edits')
    turn = angle(normals[changed], after[changed])
    require(turn.max() <= 5.0001, 'Normal rotation exceeds the budget')
    return out, dict(sha256=digest(out), bytes=len(out), pairs=len(pairs), updatedNormals=len(changed),
                     beforeMaxDegrees=float(before.max()), afterMaxDegrees=0.,
                     maximumCorrectionDegrees=float(turn.max()))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', type=Path)
    parser.add_argument('destination', type=Path)
    args = parser.parse_args()
    require(args.source.stat().st_size == 5690392, 'Unexpected V10 file size')
    asset, metrics = finish(args.source.read_bytes())
    with os.fdopen(os.open(args.destination, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), 'wb') as handle:
        handle.write(asset)
    print(json.dumps(metrics, sort_keys=True))


if __name__ == '__main__':
    main()
