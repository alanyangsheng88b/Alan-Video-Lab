"""Operator-only V3.2 hand retopology for V3.1 GLBs with fused mitten tips.

No detector. This changes a copy ONLY after both wrists, thumb directions
and inferred (not measured) topology have been explicitly accepted.
Dependencies: NumPy, Pillow. See infer-hands.md for coordinate conventions.
"""
import argparse
import hashlib
import io
import json
import os
import struct
from pathlib import Path

import numpy as np
from PIL import Image

SIDES = ('Right', 'Left')
DIGITS = ('Pinky', 'Ring', 'Middle', 'Index', 'Thumb')
ROLES = ('POSITION', 'NORMAL', 'TEXCOORD_0', 'JOINTS_0', 'WEIGHTS_0')
CHAN = dict(SCALAR=1, VEC2=2, VEC3=3, VEC4=4, MAT4=16)
DTYPE = {5126: '<f4', 5123: '<u2', 5125: '<u4'}


def require(ok, msg):
    if not ok:
        raise ValueError(msg)


def unit(p):
    n = np.linalg.norm(p)
    require(n > 1e-7, 'degenerate local hand frame')
    return p/n


class Asset:
    def __init__(self, src, sha):
        require(32 <= src.stat().st_size <= 100_000_000, 'unexpected GLB size')
        buf = src.read_bytes()
        require(hashlib.sha256(buf).hexdigest() == sha, 'reviewed GLB hash mismatch')
        tag, v, size, n, kind = struct.unpack_from('<4sIII4s', buf)
        require((tag, v, size, kind) == (b'glTF', 2, len(buf), b'JSON')
                and n <= 2_000_000, 'not a supported GLB')
        self.doc = d = json.loads(buf[20:20+n])
        require(struct.unpack_from('<I4s', buf, n+20) == (len(buf)-28-n, b'BIN\0'),
                'invalid embedded buffer')
        self.data = bytearray(buf[28+n:])
        require(len(d['buffers']) == 1 and len(d['images']) == 1 and
                not any('uri' in v for v in d['buffers'] + d['images']) and
                not d.get('extensionsUsed') and 'alanV31' in d['asset'].get('extras', {}),
                'expected offline embedded V3.1 skin')
        skin, = d['skins']
        mesh, = d['meshes']
        self.body, = mesh['primitives']
        require(set(self.body['attributes']) == set(ROLES) and not self.body.get('targets')
                and self.body.get('mode', 4) == 4 and d['nodes'][1].get('skin') == 0,
                'unsupported primitive; do not discard data')
        self.nodes = {d['nodes'][i]['name']: i for i in skin['joints']}
        require(len(self.nodes) == len(skin['joints']) == 65 and
                not any(set(node) & {'scale', 'rotation', 'matrix'} for node in d['nodes']),
                'require V3.1 65-joint translation-only rest skeleton')
        ibm = self.read(skin['inverseBindMatrices'])
        self.j = {k: -q[12:15].copy() for k, q in zip(self.nodes, ibm)}
        require(len(self.j) == 65, 'incomplete inverse bind data')
        self.ids = {k: i for i, k in enumerate(self.nodes)}
        self.p, self.n, self.uv, j, w = [self.read(self.body['attributes'][r]) for r in ROLES]
        self.tri = self.read(self.body['indices']).astype(int).reshape(-1, 3)
        require(len(self.p) < 160000 and len(self.tri) < 260000 and self.tri.max() < len(self.p)
                and 0 <= j.min() <= j.max() < 65 and w.min() >= 0 and
                np.allclose(w.sum(1), 1., atol=1e-5), 'invalid skin')
        self.w = np.zeros((len(self.p), 65), np.float32)
        np.add.at(self.w, (np.arange(len(j))[:, None], j.astype(int)), w)
        fingers = [k for k in self.ids if k.startswith(('LeftHand', 'RightHand')) and
                   not k.endswith('Hand')]
        require(len(fingers) == 40 and not self.w[:, [self.ids[k] for k in fingers]].any(),
                'finger skin exists or hierarchy incomplete; refuse overwrite')
        animated = {c['target']['node'] for a in d['animations'] for c in a['channels']}
        require(not animated.intersection(self.nodes[k] for k in fingers), 'finger animation present')
        with Image.open(io.BytesIO(self.view(d['images'][0]['bufferView']))) as im:
            require(max(im.size) <= 8192, 'texture too large')
            self.tex = np.asarray(im.convert('RGB'))
        self.h = np.ptp(self.p[:, 1])
        self.original_count = len(self.p)
        self.axes = {}

    def view(self, index):
        v = self.doc['bufferViews'][index]
        start = v.get('byteOffset', 0)
        require(v['buffer'] == 0 and 'byteStride' not in v and
                0 <= start < start + v['byteLength'] <= len(self.data), 'invalid buffer view')
        return self.data[start:start+v['byteLength']]

    def read(self, index):
        a = self.doc['accessors'][index]
        require(not a.get('sparse') and not a.get('normalized'), 'unsupported accessor')
        x = np.frombuffer(self.view(a['bufferView']), DTYPE[a['componentType']],
                          count=a['count']*CHAN[a['type']], offset=a.get('byteOffset', 0))
        require(np.isfinite(x).all(), 'nonfinite accessor')
        return x.reshape(a['count'], -1).astype(float)

    def append(self, vals, kind, component=5126, bounds=False):
        a = np.asarray(vals, DTYPE[component]).reshape(-1, CHAN[kind])
        require(np.isfinite(a).all(), 'invalid geometry')
        self.data.extend(bytes(-len(self.data) % 4))
        views, acc = self.doc['bufferViews'], self.doc['accessors']
        views.append(dict(buffer=0, byteOffset=len(self.data), byteLength=a.nbytes))
        self.data.extend(a.tobytes())
        rec = dict(bufferView=len(views)-1, type=kind, count=len(a), componentType=component)
        if bounds:
            rec.update(min=a.min(0).tolist(), max=a.max(0).tolist())
        acc.append(rec)
        return len(acc)-1

    def primitive(self, p, n, w, tri, material, uv=None, colors=None):
        ids = np.argsort(-w, axis=1)[:, :4]
        w4 = np.take_along_axis(w, ids, axis=1)
        require(w.min() >= -1e-7 and np.min(w4.sum(1)) > .99, 'invalid or lossy hand weights')
        attrs = dict(POSITION=self.append(p, 'VEC3', bounds=True), NORMAL=self.append(n, 'VEC3'),
                     JOINTS_0=self.append(ids, 'VEC4', 5123),
                     WEIGHTS_0=self.append(w4/w4.sum(1)[:, None], 'VEC4'))
        if uv is not None:
            attrs['TEXCOORD_0'] = self.append(uv, 'VEC2')
        if colors is not None:
            attrs['COLOR_0'] = self.append(colors, 'VEC3')
        return dict(attributes=attrs, material=material, mode=4, indices=self.append(tri, 'SCALAR', 5125))

    def finish(self, sha):
        d = self.doc
        ids, idx = np.unique(self.tri, return_inverse=True)
        d['meshes'][0]['primitives'][0] = self.primitive(
            self.p[ids], self.n[ids], self.w[ids], idx.reshape(-1, 3), self.body['material'], self.uv[ids])
        ibm = []
        for key, node in self.nodes.items():
            parent = next((k for k, i in self.nodes.items() if node in d['nodes'][i].get('children', [])), None)
            d['nodes'][node]['translation'] = (self.j[key] - (self.j[parent] if parent else 0)).tolist()
            a = np.eye(4)
            a[3, :3] = -self.j[key]
            ibm.append(a.ravel())
        d['skins'][0]['inverseBindMatrices'] = self.append(ibm, 'MAT4')
        # Different per-digit envelopes make leakage measurable on re-import.
        # Endpoints are reference points only, not deform joints.
        keys = self.append([0., .55, .95, 1.53, 1.95, 2.50, 3.05, 3.65, 4.], 'SCALAR', bounds=True)
        clip = dict(name='inferred-digit-study', samplers=[], channels=[])
        for key, axis in self.axes.items():
            thumb = 'Thumb' in key
            bend = ([15, 18, 13] if thumb else [52, 65, 38])[int(key[-1])-1]
            scale = [0, 1, 1, 0 if 'Index' in key else 1, 0 if 'Index' in key else 1, 0,
                     .85 if 'Index' in key else 0, 0, 0]
            a = np.radians(np.asarray(scale)*bend)*.5
            q = np.column_stack((np.sin(a)[:, None]*axis, np.cos(a)))
            clip['channels'].append(dict(sampler=len(clip['samplers']),
                                         target=dict(node=self.nodes[key], path='rotation')))
            clip['samplers'].append(dict(input=keys, output=self.append(q, 'VEC4'), interpolation='LINEAR'))
        d['animations'].append(clip)
        d['asset']['extras']['alanV32Hands'] = dict(sourceSha256=sha, status='inferred-not-detected',
                                                     observedDigits=0, candidateOnly=True)
        self.data.extend(bytes(-len(self.data) % 4))
        d['buffers'][0]['byteLength'] = len(self.data)
        meta = json.dumps(d, ensure_ascii=False, allow_nan=False, separators=(',', ':')).encode()
        meta += b' '*(-len(meta) % 4)
        return (struct.pack('<4sIII4s', b'glTF', 2, 28+len(meta)+len(self.data), len(meta), b'JSON') +
                meta + struct.pack('<I4s', len(self.data), b'BIN\0') + self.data)


def ring(a):
    return list(zip(a, a[1:] + a[:1]))


def subdivide(points, faces, seam):
    """Catmull-Clark on a connected all-quad palm + digits cage; one open cuff."""
    edges, vf, ve = {}, [[] for _ in points], [set() for _ in points]
    for i, face in enumerate(faces):
        for a, b in ring(face):
            edges.setdefault(tuple(sorted((a, b))), []).append(i)
            vf[a].append(i)
            ve[a].add(b)
            ve[b].add(a)
    boundary = {tuple(sorted(e)) for e in ring(seam)}
    require(all(len(f) == (1 if e in boundary else 2) for e, f in edges.items()), 'nonmanifold cage')
    m = len(points)
    fp = points[np.asarray(faces)].mean(1)
    ep, idx = [], {}
    for (a, b), f in edges.items():
        idx[a, b] = idx[b, a] = m+len(fp)+len(ep)
        ep.append((points[a]+points[b]+fp[f].sum(0))/(2+len(f)))
    new = points.copy()
    for i, neighbors in enumerate(ve):
        if i not in seam:
            n = len(neighbors)
            new[i] = (fp[vf[i]].mean(0) + points[list(neighbors)].mean(0) + (n-2)*points[i])/n
    quads = [[a, idx[a, b], m+i, idx[face[k-1], a]]
             for i, face in enumerate(faces) for k, (a, b) in enumerate(ring(face))]
    return (np.concatenate((new, fp, np.asarray(ep))), quads,
            [x for a, b in ring(seam) for x in (a, idx[a, b])])


def palm(model, base, center, frame, r, span):
    """Create one side's connected hand. Local +X to thumb, +Y volar, +Z distal."""
    points, faces, stack = [], [], []
    def add(xyz, joint=base, prev=None, ratio=1.):
        q = np.zeros(68)
        q[:3] = center + frame @ (np.array(xyz)*[r, r, span])
        q[3+model.ids[joint]] = ratio
        if prev:
            q[3+model.ids[prev]] += 1-ratio
        points.append(q)
        return len(points)-1
    def bridge(a, b):
        for (u, v), (x, y) in zip(ring(a), ring(b)):
            faces.append([u, v, y, x])
    def border(start=0, stop=8):
        return ([(x, -1) for x in range(start, stop+1)] + [(stop, 0)] +
                [(x, 1) for x in range(stop, start-1, -1)] + [(start, 0)])
    outline = border()
    for k, (z, width, thickness) in enumerate([
            (.067, .94, .87), (.13, .93, .71), (.207, .97, .58),
            (.30, 1.016, .49), (.385, 1.025, .43), (.465, 1., .36)]):
        layer = {}
        for i, (x, y) in enumerate(outline):
            if k == 2 and (x, y) == (8, 0):
                continue
            u = (x-4)/4
            t = (i-4)*np.pi/10
            arc = min(1., k*.35)
            xx = np.sin(t)*(1-arc) + u*arc
            yy = -np.cos(t)*(1-arc) + y*arc*(1-.24*u*u)
            layer[x, y] = add((xx*width, yy*thickness+.045*max(0, u), z-.027*u*u*arc))
        if k:
            for a, b in ring(outline):
                if k in (2, 3) and a[0] == b[0] == 8:
                    continue
                faces.append([stack[-1][a], stack[-1][b], layer[b], layer[a]])
        stack.append(layer)
    seam = list(stack[0].values())
    for i in (2, 4, 6):
        u = (i-4)/4
        stack[-1][i, 0] = add((u, 0, .446-.027*u*u))

    for i, digit in enumerate(DIGITS):
        thumb = i == 4
        if thumb:
            # Circumference looking along thumb axis, from proximal outside corner.
            root = [stack[z][8, y] for z, y in [(1, -1), (1, 0), (1, 1), (2, 1),
                                                   (3, 1), (3, 0), (3, -1), (2, -1)]]
            start = np.array([1.135, .09, .216])
            end = np.array([1.78, .69, .541])
            radius = .234
        else:
            root = [stack[-1][xy] for xy in border(2*i, 2*i+2)]
            u = -.75+.50*i
            start = np.array([u, .02*u*u, .465-.027*u*u])
            end = np.array([u*1.35, .115+u*u*.07, (.850, .970, 1., .936)[i]])
            radius = [.193, .217, .234, .221][i]
        scale = np.array([r, r, span])
        axis = unit((end-start)*scale)
        # Cross sections are approximately elliptical; flesh is fuller on the palm side.
        major = unit(np.cross(axis, [1, 0, 0]) if thumb else np.cross([0, 1, 0], axis))
        minor = np.cross(axis, major)
        direction = unit(np.cross(frame @ axis, frame @ ([-1, .62, 0] if thumb else [0, 1, 0])))
        joints = [base+digit+str(k) for k in range(1, 5)]
        for joint, t in zip(joints, (0., .438, .750, .993)):
            model.j[joint] = center + frame @ ((start+(end-start)*t)*scale + (np.array([0., .12, .042 if t == 0 else 0])*r if not thumb and t < .9 else 0))
            if joint != joints[-1]:
                model.axes[joint] = direction
        for t, width, previous, current, ratio in [
                (.128, 1.04, base, joints[0], .71), (.22, 1., base, joints[0], .96),
                (.336, .95, joints[0], joints[1], .065), (.438, 1.03, joints[0], joints[1], .5),
                (.54, .955, joints[0], joints[1], .94), (.67, .887, None, joints[1], 1),
                (.75, .947, joints[1], joints[2], .5), (.83, .835, None, joints[2], 1),
                (.923, .823, None, joints[2], 1), (.978, .567, None, joints[2], 1),
                (1., .262, None, joints[2], 1)]:
            section = []
            for a in np.pi*np.arange(-3, 5)/4:
                local = (np.cos(a)*major + np.sin(a)*minor*1.05)*radius*width*r
                if thumb:
                    t0 = np.clip((t-.08)/.32, 0, 1)
                    local = local*t0 + (1-t0)*np.array([0, np.cos(a), np.sin(a)])*radius*r
                section.append(add(start+(end-start)*t+local/scale, current, previous, ratio))
            bridge(root, section)
            root = section
        tip = add(end+(axis*.009), joints[2])
        for k in (0, 2, 4, 6):
            faces.append([root[k], root[k+1], root[(k+2) % 8], tip])
    x, f, seam = subdivide(np.asarray(points), faces, seam)
    f = np.asarray(f)
    tris = np.vstack((f[:, [0, 1, 2]], f[:, [0, 2, 3]]))
    if np.linalg.det(frame) < 0:
        tris = tris[:, [0, 2, 1]]
    return x, tris, seam


def cut(model, base, thumb, regional_skin=False):
    wrist = model.j[base]
    arm = wrist-model.j[base[:-4]+'ForeArm']
    tip = model.j[base+'Middle4']-wrist
    length = np.linalg.norm(tip)
    require(.024 < length/model.h < .092 and .24 < length / np.linalg.norm(arm) < .64
            and unit(arm) @ unit(tip) > .74, 'wrist/arm fitting uncertain')
    z = unit(unit(tip)+unit(arm))
    x = unit(thumb - z*np.dot(z, thumb))
    y = np.cross(z, x)*(1 if base.startswith('Right') else -1)
    frame = np.column_stack([x, y, z])
    origin = wrist-.3*length*z
    local = (model.p-origin)@frame
    h = local[:, 2]
    radial = np.linalg.norm(local[:, :2], axis=1)
    mask = (h > 0) & (h < length*2.8) & (radial < length*1.42)
    take = mask[model.tri]
    mixed = model.tri[take.any(1) & ~take.all(1)]
    hand = model.w[:, model.ids[base]]
    # V3.2 arm partition may feather the hand influence proximally onto
    # the forearm. Accept a narrow proximal collar only: never a far-away
    # high-weight island or a second terminal region. No clip plane moves.
    reject = ~mask & (hand > .61)
    require(mask.any(), "no wrist region")
    if regional_skin:
        collar = (h <= 0) & (h >= -.5*length) & (radial < .88*length)
        require(hand[mask].min() > .5, 'regional hand not dominant')
        reject &= ~collar
    require(len(mixed) >= 10 and h[mixed[~mask[mixed]]].max() <= 0 and
            hand[mask].min() > .12 and hand[mask].max() > .52 and
            not reject.any(), 'ambiguous or merged wrist')
    cutpos = {}
    new, kept, edges = [], [], set()
    def split(i, j):
        if i > j:
            i, j = j, i
        if (i, j) not in cutpos:
            alpha = h[i]/(h[i]-h[j])
            require(.00002 < alpha < .99998, 'wrist plane too near a source vertex')
            pt, normal, tex, weights = [(1-alpha)*a[i]+alpha*a[j]
                                       for a in (model.p, model.n, model.uv, model.w)]
            cutpos[i, j] = len(model.p)+len(new)
            new.append((pt, unit(normal), tex, weights))
        return cutpos[i, j]
    for face in mixed.tolist():
        row, line = [], []
        for i, j in ring(face):
            if not mask[i]:
                row.append(i)
            if mask[i] != mask[j]:
                row.append(split(i, j))
                line.append(row[-1])
        kept.extend([[row[0], row[k], row[k+1]] for k in range(1, len(row)-1)])
        edges.add(tuple(line))
    model.tri = np.concatenate([model.tri[~take.any(1)], np.array(kept)])
    def extend(a, i):
        return np.concatenate((a, np.array([entry[i] for entry in new])))
    model.p, model.n, model.uv, model.w = [extend(a, i) for i, a in
                                          enumerate((model.p, model.n, model.uv, model.w))]
    cuff = np.array(list(cutpos.values()))
    _, reps, remap = np.unique(model.p[cuff].astype('<f4'), axis=0, return_index=True, return_inverse=True)
    lookup = dict(zip(cuff, remap.reshape(-1).tolist()))
    cuff = cuff[reps]
    center = (model.p[cuff].min(0)+model.p[cuff].max(0))*.5
    center -= z*np.dot(center-origin, z)
    q = (model.p[cuff]-center)@frame
    circular = np.argsort(np.arctan2(q[:, 1], q[:, 0])).tolist()
    require({tuple(sorted((lookup[a], lookup[b]))) for a, b in edges} ==
            {tuple(sorted(e)) for e in ring(circular)}, 'wrist is not one unambiguous convex rim')
    radius = np.median(np.linalg.norm(q, axis=1))
    span = h[mask].max()
    require(.218 < radius/span < .395 and .064 < span/model.h < .146 and
            np.min(np.linalg.norm(q, axis=1)) > .68*radius, 'wrist outside fitted hand envelope')
    center_end = model.p[:len(mask)][mask & (h > .87*span)].mean(0)
    new_z = unit(center_end-center)
    require(new_z @ z > .93, 'hand tip inconsistent with wrist direction')
    # Follow the terminal silhouette without changing the arm above the cut.
    pframe = np.column_stack((unit(x-new_z*np.dot(new_z, x)), y, new_z))
    pframe[:, 1] = np.cross(new_z, pframe[:, 0])*np.sign(np.linalg.det(frame))
    x, tri, seam = palm(model, base, center, pframe, radius, span)
    p, w = x[:, :3], x[:, 3:]
    # Piecewise alignment between the real clipped cuff and the newly sculpted palm.
    def angles(verts):
        q = (verts-center)@frame
        return np.arctan2(q[:, 1], q[:, 0])
    start, end = angles(model.p[cuff]), angles(p[seam])
    events = sorted([(t, 0, k+len(p)) for k, t in enumerate(start)] +
                    [(t, 1, k) for k, t in zip(seam, end)])
    a = len(p)+int(np.argmax(start))
    b = seam[int(np.argmax(end))]
    stitch = []
    for _, which, vertex in events:
        if which:
            stitch.append((a, vertex, b))
            b = vertex
        else:
            stitch.append((a, vertex, b))
            a = vertex
    # Preserve the exact UV-seam positions and weights on the source side.
    p = np.concatenate((p, model.p[cuff]))
    w = np.concatenate((w, model.w[cuff]))
    tri = np.concatenate((tri, np.asarray(stitch) if np.linalg.det(frame) > 0 else np.asarray(stitch)[:, [0, 2, 1]]))
    normals = np.zeros_like(p)
    v = p[tri]
    nf = np.cross(v[:, 1]-v[:, 0], v[:, 2]-v[:, 0])
    require(np.min(np.linalg.norm(nf, axis=1)) > 1e-11, 'collapsed hand triangle')
    for col in tri.T:
        np.add.at(normals, col, nf)
    normals[-len(cuff):] = model.n[cuff]
    normals /= np.linalg.norm(normals, axis=1)[:, None]
    uv = np.clip(model.uv[cuff], 0, 1)
    pixels = np.rint(uv * (np.array(model.tex.shape[1::-1])-1)).astype(int)
    rgb = model.tex[pixels[:, 1], pixels[:, 0]].astype(float)/255
    linear = np.where(rgb < .04045, rgb/12.92, ((rgb+.055)/1.055)**2.4)
    # Orthogonal source lighting and outline strokes cannot be reconstructed
    # as intrinsic skin color. Blend angular samples toward robust wrist hue.
    dist = angles(p)[:, None]-start
    blend = np.exp(6*(np.cos(dist)-1))
    avg = (blend@linear)/blend.sum(1)[:, None]
    basecolor = np.quantile(linear, .65, axis=0)
    amount = np.clip(((p-center)@z)/(.27*span), 0, 1)[:, None]
    color = avg*(1-amount)+amount*basecolor
    color[-len(cuff):] = linear
    mi = len(model.doc['materials'])
    model.doc['materials'].append(dict(name=base+' · inferred', pbrMetallicRoughness=dict(
        roughnessFactor=.72, metallicFactor=0.)))
    model.doc['meshes'][0]['primitives'].append(model.primitive(p, normals, w, tri, mi, colors=color))
    return dict(wristSeamVertices=len(cuff), inferredTriangles=len(tri),
                sourceTrianglesRemoved=int(take.any(1).sum()), span=float(span),
                handToHeight=float(span/model.h), radius=float(radius),
                observedDigits=0, inferredDigits=5, frame=pframe.tolist(), center=center.tolist())


def main():
    os.umask(0o077)
    ap = argparse.ArgumentParser()
    ap.add_argument('--input', type=Path, required=True)
    ap.add_argument('--sha256', required=True)
    ap.add_argument('--infer-mittens', action='store_true', required=True)
    ap.add_argument('--thumb-right', type=float, nargs=3, required=True)
    ap.add_argument('--thumb-left', type=float, nargs=3, required=True)
    ap.add_argument('--regional-skin', action='store_true', help='Only for reviewed V3.2 arm partition weights')
    ap.add_argument('--out', type=Path, required=True)
    args = ap.parse_args()
    model = Asset(args.input, args.sha256)
    result = dict(sourceSha256=args.sha256, candidateOnly=True, defaultEngine=False,
                  status='inferred-not-detected', regionalSkin=args.regional_skin, sourceUnits='GLB units, not measured meters',
                  faceSolved=False, graspSolved=False, clothSolved=False, hands={})
    for side, thumb in zip(SIDES, (args.thumb_right, args.thumb_left)):
        result['hands'][side] = cut(model, side+'Hand', unit(np.array(thumb)), args.regional_skin)
    raw = model.finish(args.sha256)
    result['glbSha256'] = hashlib.sha256(raw).hexdigest()
    args.out.mkdir(parents=True, exist_ok=False)
    (args.out/'inferred-hands.glb').write_bytes(raw)
    (args.out/'hands.json').write_text(json.dumps(result, indent=2, allow_nan=False)+'\n')
    print(json.dumps(result))


if __name__ == '__main__':
    main()
