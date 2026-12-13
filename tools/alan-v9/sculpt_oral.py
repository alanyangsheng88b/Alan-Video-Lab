#!/usr/bin/env python3
"""Build the V9 oral rig over an authorized V8 ExpressionPro (or eye pass).

The source mesh is not distributed here. Positions use the source's 1 m rest
space, +X subject-left, +Y up, +Z forward. Correctives are pose-specific mesh
fields, NOT Apple channels. They are applied only to silent expression poses.
"""
from pathlib import Path
import argparse
import hashlib
import json
import struct

import numpy as np
from scipy.spatial import cKDTree

TYPE = {5126: '<f4', 5125: '<u4', 5123: '<u2', 5121: 'u1'}
WIDTH = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}
SPEECH = ['viseme_aa', 'viseme_ee', 'viseme_oh', 'viseme_ou', 'viseme_mbp', 'viseme_fv']
GRIN, ROUND = 'mouthV9Grin', 'mouthV9Round'


class Model:
    """Single-bin uncompressed glTF with packed accessors, including sparse deltas."""
    def __init__(self, source):
        b = Path(source).read_bytes()
        magic, version, total, size, kind = struct.unpack_from('<4sIIII', b)
        if (magic, version, total, kind) != (b'glTF', 2, len(b), 0x4e4f534a):
            raise ValueError('Expected an uncompressed binary glTF 2.0')
        self.g = json.loads(b[20:20 + size])
        if len(self.g['buffers']) != 1 or struct.unpack_from('<I', b, size + 24)[0] != 0x004e4942:
            raise ValueError('Expected one local bin chunk')
        raw = b[size + 28:]
        self.chunks = []
        for v in self.g['bufferViews']:
            start = v.get('byteOffset', 0)
            self.chunks.append(raw[start:start + v['byteLength']])
        self.access = self.g['accessors']
        self.mesh = {m['name']: m for m in self.g['meshes']}

    def raw(self, ref, typ):
        view = self.g['bufferViews'][ref['bufferView']]
        if ref.get('byteOffset', 0) or view.get('byteStride') or view['buffer']:
            raise ValueError('Only tightly packed attributes are supported')
        return np.frombuffer(self.chunks[ref['bufferView']], TYPE[typ])

    def array(self, index):
        ref = self.access[index]
        cols = WIDTH[ref['type']]
        typ = ref['componentType']
        if 'bufferView' in ref:
            out = self.raw(ref, typ).reshape(ref['count'], cols).copy()
        else:
            out = np.zeros((ref['count'], cols), dtype=TYPE[typ])
        if 'sparse' in ref:
            sp = ref['sparse']
            idx = self.raw(sp['indices'], sp['indices']['componentType'])
            out[idx] = self.raw(sp['values'], typ).reshape(-1, cols)
        return out.astype('f8' if typ == 5126 else 'i8')

    def write(self, index, values, bounds=False):
        ref = self.access[index]
        data = np.asarray(values, dtype=TYPE[ref['componentType']]).reshape(-1, WIDTH[ref['type']])
        if not np.isfinite(data).all() or not len(data):
            raise ValueError('Invalid geometry')
        ref['count'] = len(data)
        if 'min' in ref or bounds:
            ref.update(min=data.min(0).tolist(), max=data.max(0).tolist())
        if 'sparse' in ref:
            if 'bufferView' in ref:
                raise ValueError('Sparse targets must have no dense base')
            sp = ref['sparse']
            ids = np.flatnonzero(np.any(data != 0, axis=1))
            dt = TYPE[sp['indices']['componentType']]
            if not len(ids) or ids[-1] > np.iinfo(dt).max:
                raise ValueError('Not a representable sparse field')
            sp['count'] = len(ids)
            self.chunks[sp['indices']['bufferView']] = ids.astype(dt).tobytes()
            self.chunks[sp['values']['bufferView']] = data[ids].tobytes()
        else:
            self.chunks[ref['bufferView']] = data.tobytes()

    def add(self, values, sparse=False):
        def alloc():
            self.g['bufferViews'].append({'buffer': 0})
            self.chunks.append(b'')
            return len(self.chunks) - 1
        entry = {'componentType': 5126, 'type': 'VEC3'}
        if sparse:
            entry['sparse'] = {'indices': {'componentType': 5123, 'bufferView': alloc()},
                               'values': {'bufferView': alloc()}}
        else:
            entry['bufferView'] = alloc()
        self.access.append(entry)
        self.write(len(self.access) - 1, values, True)
        return len(self.access) - 1

    def dump(self, dest):
        data = bytearray()
        for ref, chunk in zip(self.g['bufferViews'], self.chunks):
            data.extend(b'\0' * (-len(data) % 4))
            ref.update(byteOffset=len(data), byteLength=len(chunk))
            data.extend(chunk)
        data.extend(b'\0' * (-len(data) % 4))
        self.g['buffers'][0]['byteLength'] = len(data)
        body = json.dumps(self.g, separators=(',', ':')).encode()
        body += b' ' * (-len(body) % 4)
        header = struct.pack('<4sIIII', b'glTF', 2, 28+len(body)+len(data), len(body), 0x4e4f534a)
        payload = header + body + struct.pack('<II', len(data), 0x004e4942) + data
        Path(dest).write_bytes(payload)
        return hashlib.sha256(payload).hexdigest()

    def fields(self, mesh, part=0):
        prim = mesh['primitives'][part]
        return {name: self.array(t['POSITION']) for name, t in
                zip(mesh.get('extras', {}).get('targetNames', []), prim.get('targets', []))}

    def add_correctives(self, mesh, deltas):
        for key in (GRIN, ROUND):
            for prim, fields in zip(mesh['primitives'], deltas, strict=True):
                prim['targets'].append({'POSITION': self.add(fields[key], sparse=True)})
            mesh['extras']['targetNames'].append(key)
            mesh['weights'].append(0.)


def unit(x):
    return x / np.maximum(1e-18, np.linalg.norm(x, axis=-1, keepdims=True))


def normals(points, faces):
    a, b, c = points[faces].transpose(1, 0, 2)
    v = np.cross(b-a, c-a)
    result = np.zeros_like(points)
    for i in range(3):
        np.add.at(result, faces[:, i], v)
    return unit(result)


def smooth(lo, hi, value):
    t = np.clip((value-lo) / (hi-lo), 0., 1.)
    return t*t*(3.-2.*t)


def rim_indices(xyz, cavity, speech, interior):
    # Corresponding opening edges, NOT nearest arbitrary skin: lips touch in
    # the rest pose, but one edge follows the jaw while the other stays up.
    if len(cavity) != 467:
        raise ValueError('Unsupported interior topology')
    grid = np.zeros((33, 15), int)
    grid[1:-1] = np.arange(1, 466).reshape(31, 15)
    grid[-1] = 466
    def lookup(bank):
        ids = []
        for ix in grid[:, bank]:
            matches = np.flatnonzero((np.max(abs(xyz-cavity[ix]), axis=1) < 1e-7)
                                  & (np.max(abs(speech-interior[ix]), axis=1) < 1e-7))
            if not len(matches):
                raise ValueError('Opening is not welded')
            ids.append(matches[0])
        return np.asarray(ids)
    return grid, lookup(0), lookup(-1)


def lip_support(tris, xyz, indices):
    """Conforming subdivision, leaving the original cavity seam unsplit.

    Split only edges shared by adjacent vermilion faces. The two-ring band
    receives a continuous intermediate roll; a missing midpoint on boundary
    faces is resolved by an interior fan, never by a T-junction.
    """
    faces = tris.copy()
    region = tris[indices]
    edges = np.sort(np.stack([region, np.roll(region, -1, axis=1)], axis=2), axis=2)
    unique, counts = np.unique(edges.reshape(-1, 2), axis=0, return_counts=True)
    inner = unique[counts == 2]
    lut = {tuple(pair): len(xyz) + i for i, pair in enumerate(inner)}
    centers, extra = [], []
    for ix, face, boundary in zip(indices, region, edges):
        a, b, c = face
        mid = [lut.get(tuple(edge)) for edge in boundary]
        if all(k is None for k in mid):
            continue
        if None not in mid:
            i, j, k = mid
            pieces = [(a, i, k), (i, b, j), (k, j, c), (i, j, k)]
        else:
            center = len(xyz) + len(inner) + len(centers)
            centers.append(face)
            loop = [k for pair in zip(face, mid) for k in pair if k is not None]
            pieces = [(u, v, center) for u, v in zip(loop, loop[1:]+loop[:1])]
        faces[ix] = pieces[0]
        extra.extend(pieces[1:])
    def extend(arr):
        return np.vstack((arr, arr[inner].mean(1), arr[np.asarray(centers)].mean(1)))
    return np.vstack([faces, extra]), extend


def signed_pow(x, k):
    return np.sign(x) * np.abs(x)**k


def closed_shell(meridians, bands, shape):
    """Stitched, indexed closed loft (no duplicated UV seam or polar slivers)."""
    phi = np.arange(meridians)*2*np.pi / meridians
    rows = np.linspace(-np.pi/2, np.pi/2, bands+1)
    points = [shape(0., 0., -1.)]
    faces = []
    for i, angle in enumerate(rows[1:-1]):
        y = np.sin(angle)
        r = np.cos(angle)
        for j, a in enumerate(phi):
            points.append(shape(r*np.cos(a), r*np.sin(a), y))
            k = 1 + i*meridians + j
            l = 1 + i*meridians + (j+1) % meridians
            if not i:
                faces.append((0, k, l))
            else:
                faces.extend([(k-meridians, k, l), (k-meridians, l, l-meridians)])
            if i == bands-2:
                faces.append((1 + (bands-1)*meridians, l, k))
    points.append(shape(0., 0., 1.))
    return np.asarray(points), np.asarray(faces)


def dental_arch(upper):
    """Eight anatomical crowns; varying incisors, lateral bevels, cuspid tip."""
    points, tris, colors = [], [], []
    stops = np.asarray([0, 6.25, 11.55, 16.10, 20.1] if upper else [0, 4.7, 9.1, 13.25, 16.7])
    for side in (-1, 1):
        for k, (lo, hi) in enumerate(zip(stops[:-1], stops[1:])):
            center = side*(hi+lo)/2
            half = (hi-lo)/2 - .026
            def crown(u, v, w):
                # An incisor is gently flatter at the cutting edge, not a
                # sphere. Cervical shoulders taper into the gingival margin.
                t = signed_pow(w, .365)
                root = (.5 + .5*t) if upper else (.5 - .5*t)
                tooth = signed_pow(u, .42)
                x = center + half * tooth * (1.-.065*root**3)
                z = (94.65 if upper else 92.68) - x*x*.012 + signed_pow(v, .56)*(1.72 if upper else 1.57)
                z += .27 * (1.-tooth*tooth) - .22 * t*t
                if upper:
                    bite = 686.16 + [0., .10, .0, .14][k] + .0062*x*x
                    if k == 2:
                        bite -= .37*(1.-tooth*tooth)
                    y = bite + root*[8.67, 8.67, 8.15, 5.80][k]
                else:
                    y = 685.40 - .0037*x*x - root*[3.82, 3.98, 3.95, 3.73][k]
                return [x, y, z]
            verts, faces = closed_shell(24, 11, crown)
            # Subtle falloff into the mouth. No painted inter-tooth outlines.
            depth = np.clip((verts[:, 2] - (94.65 if upper else 92.68) + .012*verts[:, 0]**2) / 1.9, -1, 1)
            shade = (.86+.12*depth) * (1.-.38*(np.abs(verts[:, 0])/20.)**2)
            colors.extend(shade[:, None]*np.array([[1., .986, .962]]))
            tris.extend(faces + len(points))
            points.extend(verts)
    return np.asarray(points)/1000, np.asarray(tris), np.asarray(colors)


def articulate_tongue():
    """Broad spoon-shaped tongue, tapered tip, dorsal midline and side rolls."""
    def surface(u, v, w):
        x = 15.35 * signed_pow(u, .85)*(1.-.14*v)
        z = 80.85 + 6.05 * signed_pow(v, .80)
        crown = np.clip((w+.2)/1.2, 0., 1.)
        cleft = .53 * np.exp(-(x/2.1)**2) * (1.-v**2)
        ridge = .43 * np.exp(-((abs(x)-6.1)/3.9)**2)
        y = 683.14 + 4.21*signed_pow(w, .79) + crown*(ridge-cleft) + .79*v
        return [x, y, z]
    verts, faces = closed_shell(40, 20, surface)
    light = .64+.32*smooth(680.4, 686.1, verts[:, 1])+.03*(verts[:, 2]-81.)/6.
    return verts/1000, faces, light[:, None]*np.array([[1., .96, .94]])


def mouth_parts(model):
    for part in ('UpperTeeth', 'LowerTeeth', 'Tongue'):
        mesh = model.mesh['Alan_'+part]
        prim = mesh['primitives'][0]
        attrs = prim['attributes']
        old = model.array(attrs['POSITION'])
        joint = model.array(attrs['JOINTS_0'])
        skin = model.array(attrs['WEIGHTS_0'])
        fields = model.fields(mesh)
        upper = part == 'UpperTeeth'
        tongue = part == 'Tongue'
        pos, faces, color = articulate_tongue() if tongue else dental_arch(upper)
        dist, near = cKDTree(old).query(pos, k=8)
        weight = 1./np.maximum(dist, .0001)**2
        weight /= weight.sum(1, keepdims=True)
        def transfer(values):
            return np.einsum('ij,ijk->ik', weight, values[near])
        if not (joint == joint[0]).all():
            raise ValueError('Unexpected dental skin')
        for key, data in [('POSITION', pos), ('NORMAL', normals(pos, faces)),
                          ('WEIGHTS_0', transfer(skin)), ('JOINTS_0', joint[near[:, 0]]),
                          ('COLOR_0', color)]:
            model.write(attrs[key], data, key == 'POSITION')
        model.write(prim['indices'], faces)
        mat = model.g['materials'][prim['material']]['pbrMetallicRoughness']
        rgb = [.53, .090, .103] if tongue else ([.75, .70, .635] if upper else [.164, .119, .112])
        mat.update(baseColorFactor=rgb + [1.], roughnessFactor=.5 if tongue else .49)
        if upper:
            continue
        for target, delta in zip(prim['targets'], fields.values()):
            if tongue:
                motion = transfer(delta)
            else:
                # Recover the original mandible's rotation/translation field
                # instead of embedding another copy of the artist's jaw rig.
                transform, *_ = np.linalg.lstsq(np.c_[old, np.ones(len(old))], delta, rcond=None)
                motion = np.c_[pos, np.ones(len(pos))] @ transform
            model.write(target['POSITION'], motion, True)
            if 'NORMAL' in target:
                model.write(target['NORMAL'], normals(pos+motion, faces)-normals(pos, faces))
        d = {}
        for key in (GRIN, ROUND):
            theta = .210 if key == GRIN else .182
            # Follow a hinge behind and above the incisal edge, including
            # the backwards component. Tongue body follows less than teeth.
            y, z = pos[:, 1] - .715, pos[:, 2] - .021
            dy = (np.cos(theta)-1)*y - np.sin(theta)*z
            dz = np.sin(theta)*y + (np.cos(theta)-1)*z
            if tongue:
                dy = dy*.875 + .0018*smooth(.078, .087, pos[:, 2])
                dz *= .72
            d[key] = np.c_[np.zeros(len(pos)), dy, dz]
        model.add_correctives(mesh, [d])
        for key, target in zip((GRIN, ROUND), prim['targets'][-2:]):
            target['NORMAL'] = model.add(normals(pos+d[key], faces)-normals(pos, faces))


def opening_corrective(xyz, fields, seam, key):
    """Orbicularis and modiolus travel; not an alias of a speech vowel."""
    x, y, z = xyz.T
    center = (seam[-1, 0] + seam[0, 0]) * .5
    radius = (seam[-1, 0] - seam[0, 0]) * .5
    p = (x-center)/radius
    u = np.minimum(np.abs(p), 1.)
    d = y - np.interp(x, seam[:, 0], seam[:, 1])
    lower = np.where(np.abs(d) < .000001, fields['viseme_aa'][:, 1] < -.004, d < 0)
    active = (np.abs(fields['viseme_aa']).sum(1) + np.abs(fields['jawOpen']).sum(1)) > 0
    mask = active*smooth(.040, .088, z)*(1.-smooth(.031, .078, abs(x-center)))
    bottom = (1.-smooth(.012, .084, abs(d)))
    top = (1.-smooth(.005, .041, abs(d)))
    shallow = (1.-smooth(.005, .045, abs(d)))
    if key == GRIN:
        # An open laugh carries the corners high and laterally while the
        # central stretched mucosa moves down and the jaw rolls back.
        width = .0119*np.clip(p, -1., 1.)
        top_lip = -.0005 + .0074*u*u
        low_lip = top_lip - .01835 * np.maximum(0., 1.-u**2.03)**.95
        depth = np.where(lower, -.0045*(1.-u*u), .0002) - .0024*u*u
    else:
        # A startled O needs a vertical oval and a projected lip roll, not
        # just a narrower copy of a smile.
        width = -.00875*np.clip(p, -1., 1.)
        top_lip = -.0057 + .0069*np.maximum(0., 1.-u*u)**.68
        low_lip = -.0057 - .0105*np.maximum(0., 1.-u*u)**.76
        depth = np.where(lower, .0019*(1.-u*u), .0043*(1.-u*u)) + .0025
    dx = width*shallow
    # Spread the mandible drop over the chin, not a pinched cone under
    # the lower lip. Blend away the corner differential with distance.
    jaw_weight = smooth(.0005, .011, abs(d))
    jaw_sink = -.0155*(1.-smooth(.014, .056, abs(x-center)))
    low_lip += jaw_weight*(jaw_sink-low_lip)
    if key == GRIN:
        low_lip -= .00315*smooth(.006, .015, abs(d))*(1.-smooth(.016, .051, abs(d)))*(1.-smooth(.003, .032, abs(x-center)))
    dy = np.where(lower, low_lip*bottom, top_lip*top)
    dz = depth*shallow
    return np.c_[dx, dy, dz]*mask[:, None]


def run(src, dst):
    if Path(src).resolve() == Path(dst).resolve():
        raise ValueError('Original models must not be overwritten')
    model = Model(src)
    head = model.g['meshes'][0]
    if len(model.g['skins'][0]['joints']) != 65 or len(head['primitives']) != 2:
        raise ValueError('Expected original 65-joint Alan with a separate oral cavity')
    body, bowl = head['primitives']
    skin, lining = body['attributes'], bowl['attributes']
    xyz = model.array(skin['POSITION'])
    cavity = model.array(lining['POSITION'])
    tris = model.array(body['indices']).reshape(-1, 3)
    chamber = model.array(bowl['indices']).reshape(-1, 3)
    fields = model.fields(head)
    inner = model.fields(head, 1)
    if any(k not in fields for k in [*SPEECH, 'jawOpen', 'mouthUpperUpLeft', 'mouthShrugUpper']) or GRIN in fields:
        raise ValueError('V8 ExpressionPro or compatible eye pass required')
    grid, hi, lo = rim_indices(xyz, cavity, fields['viseme_aa'], inner['viseme_aa'])
    seam = xyz[hi]
    if not (len(xyz) >= 12071 and np.all(np.diff(seam[:, 0]) > 0)):
        raise ValueError('Unexpected lip chart')
    # Stable slots from the ExpressionPro skin chart: preserve all existing
    # vertices and faces outside the mobile oral tissue.
    slots = np.arange(10029, 10267)
    if not np.isin(np.r_[hi, lo], tris[slots]).all():
        raise ValueError('Unexpected lip triangle map')
    faces, extend = lip_support(tris, xyz, slots)
    positions = extend(xyz)
    n0 = unit(extend(model.array(skin['NORMAL'])))
    joint = extend(model.array(skin['JOINTS_0']))
    if np.any(joint != np.round(joint)):
        raise ValueError('Different joint charts cannot be interpolated')
    for name in ('TEXCOORD_0', 'WEIGHTS_0'):
        model.write(skin[name], extend(model.array(skin[name])))
    model.write(skin['JOINTS_0'], joint)
    model.write(body['indices'], faces)
    # A true roll, labial tubercle and rounded return into the mouth.
    # Keep both banks coincident at neutral and in the bilabial pose.
    x, y, z = positions.T
    d = y - np.interp(x, seam[:, 0], seam[:, 1])
    f = abs(d)
    u = abs((x-seam[:, 0].mean()) / ((seam[-1, 0]-seam[0, 0])*.5))
    mask = smooth(.089, .097, z)*(1.-smooth(.72, 1.12, u))*(1.-smooth(.0051, .0105, f))
    cupid = np.exp(-((u-.205)/.135)**2)
    roll = np.where(d > 0, .00225+.00034*cupid, .00282)
    positions[:, 2] += mask*(.00083*np.exp(-((f-roll)/.00165)**2)
                              -.00055*np.exp(-(f/.0012)**2)
                              +.00039*cupid*np.exp(-((d-.0028)/.0024)**2))
    depth_push = positions[hi, 2]-seam[:, 2]
    shape = np.maximum(0., 1.-np.linspace(-1, 1, len(hi))**2)
    cavity[grid[1:-1], 2] += depth_push[1:-1, None]*np.array([1., .58, .22, 0., 0., 0., 0., 0., 0., 0., 0., 0., .22, .58, 1.])
    # The palatal vault and floor broaden away from the contact margin.
    cavity[grid[1:-1], 1] += shape[1:-1, None]*np.array(
        [0., .00021, .00059, .0015, .0022, .0015, .00085, 0., -.00095, -.0017, -.0019, -.0009, -.00038, -.0002, 0.])
    room = (1.-np.linspace(-1, 1, len(hi))**8)[1:-1]*smooth(.15, .43, shape[1:-1])
    cavity[grid[1:-1], 2] += room[:, None]*np.array(
        [0., 0., 0., 0., -.0003, -.0014, -.0032, -.0046, -.005, -.0022, -.0007, 0., 0., 0., 0.])
    cavity[grid[1:-1], 1] += room[:, None]*np.array(
        [0., 0., .0003, .002, .004, .0038, .0021, 0., -.002, -.0037, -.0034, -.0008, 0., 0., 0.])
    cavity[grid[1:-1], 2] -= np.outer(room, [0., 0., 0., 0., 0., 0., 0., 0., .0006, .0012, .0014, .0039, .0014, .0003, 0.])
    # Commissure return: roll the lining IN behind both lip wedges.
    # Attenuate toward the rear; the first and last stations stay welded.
    wing = smooth(.016, .025, abs(seam[1:-1, 0]))*smooth(0., .42, shape[1:-1])
    cavity[grid[1:-1], 2] -= np.outer(wing, [0., .00155, .00225, .0018, .001, .0005, .0003, .0003, .0005, .0006, .001, .0018, .00225, .00155, 0.])
    cavity[grid[1:-1], 1] += np.outer(wing, [0., 0., 0., .0004, .00185, .00165, .0006, 0., 0., 0., 0., 0., 0., 0., 0.])
    # Do not inflate the caps: their triangles converge to a single
    # shared contact vertex, and have no room for a large lateral offset.
    for end in (1, 31):
        origin = model.array(lining['POSITION'])[grid[end]]
        cavity[grid[end]] = origin
        cavity[grid[end], 2] -= .00032
    cavity[grid[:, 0]] = positions[hi]
    cavity[grid[:, -1]] = positions[lo]
    if not np.array_equal(positions[hi], positions[lo]):
        raise ValueError('Seal opened at rest')
    anchors = np.array([[12066,12067,12070], [12070,9609,12066], [9610,9609,12070]])
    columns = np.concatenate([xyz[anchors,:2], np.ones((3, 3, 1))], axis=2)
    weights = np.einsum('aij,bi->baj', np.linalg.inv(columns), np.c_[xyz[9620:9912,:2], np.ones(292)])
    choice = np.argmax(weights.min(2), axis=1)
    coeff = weights[np.arange(len(weights)), choice]
    if coeff.min() < -.002:
        raise ValueError('Wrong commissure support')
    positions[9620:9912] = np.einsum('pi,pij->pj', coeff, positions[anchors[choice]])
    model.write(skin['POSITION'], positions, True)
    model.write(lining['POSITION'], cavity, True)
    # Stable tangency on both sides of the contact edge. Reconstruct
    # separately to avoid smoothing skin normals through the opening.
    sign = np.where(abs(d) < 1e-6, np.sign(extend(fields['viseme_aa'])[:, 1]+.003), np.sign(d))
    gradient = .195*np.exp(-((f-.00035)/.00128)**2) - .024*np.exp(-((f-.00355)/.00175)**2)
    arc = unit(np.c_[x*11., (y-.732)*5.4 - sign*gradient, np.ones(len(y))])
    n1 = unit(n0 + smooth(.090, .098, z)[:, None]*(1.-smooth(1.1, 1.6, u))[:, None]*(1.-smooth(.006, .019, f))[:, None]*(arc-n0))
    model.write(skin['NORMAL'], n1)
    model.write(lining['NORMAL'], normals(cavity, chamber))
    # Darken the throat, keeping a soft warm transition at the folded rim.
    tone = smooth(.068, .107, cavity[:, 2])
    lining['COLOR_0'] = model.add(np.c_[.26+.68*tone, .17+.51*tone, .19+.54*tone])
    model.g['materials'][bowl['material']]['pbrMetallicRoughness'].update(
        baseColorFactor=[.071, .009, .013, 1.], roughnessFactor=.87)
    for target, delta in zip(body['targets'], fields.values()):
        model.write(target['POSITION'], extend(delta), True)
    ext, ins = {}, {}
    for key in (GRIN, ROUND):
        delta = opening_corrective(xyz, fields, seam, key)
        # A local tangent constraint on skin carrying the corner. The old
        # sparse cheek patch fans from a single edge and must follow it.
        delta[11632] = .6*delta[441]+.4*delta[430]
        delta[11634] = .4*delta[441]+.6*delta[430]
        # Preserve the barycentric chart under the right commissure.
        delta[9620:9912] = np.einsum('pi,pij->pj', coeff, delta[anchors[choice]])
        ext[key] = extend(delta)
        # Carry the rim into a flexible buccal cavity. Deep upper palate
        # stays attached to the maxilla; the floor follows the mandible.
        upper, lower = delta[hi], delta[lo]
        motion = np.zeros_like(cavity)
        wy = np.asarray([0., 0., 0., 0., .02, .06, .12, .34, .69, .82, .90, .96, .99, 1., 1.])
        attenuation = np.asarray([1., 1., .94, .78, .58, .43, .36, .32, .36, .47, .66, .84, .97, 1., 1.])
        for i in range(1, len(grid)-1):
            # Corners transition back over a shorter arc.
            scale = 1.-shape[i]*(1.-attenuation)
            path = upper[i]*(1.-wy[:, None])+lower[i]*wy[:, None]
            path[:, [0, 2]] *= scale[:, None]
            if key == ROUND:
                # The surprised rim rounds in front of a full-size dental
                # arch; neither palate nor back of tongue shrinks with it.
                depth = cavity[grid[i], 2]
                follow = smooth(.088, .100, depth)
                path[:, 0] = upper[i, 0]*follow
                path[:, 2] = path[:, 2]*follow - (.0038+.0017*wy)*(1.-follow)
                path[:, 1] -= .002*shape[i]*wy*(1.-follow)
                path[3:6, 1] += .001*shape[i]
            path[:7, 1] *= scale[:7]
            path[7:12, 1] -= .0015*shape[i]
            motion[grid[i]] = path
        motion[grid[:, 0]] = upper
        motion[grid[:, -1]] = lower
        ins[key] = motion
    model.add_correctives(head, [ext, ins])
    mouth_parts(model)
    digest = model.dump(dst)
    return {'sha256': digest, 'skinVerticesAdded': len(positions)-len(xyz),
            'lipTrianglesAdded': len(faces)-len(tris), 'contactSamples': len(grid),
            'oralCorrectives': [GRIN, ROUND]}


if __name__ == '__main__':
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument('input', type=Path)
    ap.add_argument('output', type=Path)
    args = ap.parse_args()
    print(json.dumps(run(args.input, args.output)))
