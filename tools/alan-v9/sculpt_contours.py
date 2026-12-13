#!/usr/bin/env python3
"""Offline contour retopology for a licensed Alan mesh, after eyes and oral work.

No embedded vertex data or model fetch. Arrays are measured at rest. New loops
follow anatomical scalar fields, not uniform subdivisions. UV-island copies
keep their own texture coordinates but use the same welded support surface.
Requires Python 3.10+ and NumPy. Destination is always created exclusively.
"""
import argparse
import hashlib
import json
import struct
from collections import Counter
from pathlib import Path

import numpy as np


def require(ok, message):
    if not ok:
        raise ValueError(message)


def smooth(low, high, x):
    t = np.clip((x - low) / (high - low), 0., 1.)
    return t * t * (3. - 2. * t)


def unit(v):
    return v / np.maximum(1e-16, np.linalg.norm(v, axis=-1, keepdims=True))


def crosses(xyz, faces):
    a, b, c = xyz[faces].transpose(1, 0, 2)
    return np.cross(b - a, c - a)


def weld(vertices):
    # Match shared UV edges without welding the actual attributes.
    return np.unique(vertices.round(6), axis=0, return_inverse=True)[1].reshape(-1)


def connected(ids, edges):
    parents = np.arange(int(ids.max()) + 1)

    def root(i):
        while i != parents[i]:
            parents[i] = parents[parents[i]]
            i = parents[i]
        return i

    for a, b in edges:
        a, b = root(a), root(b)
        if a != b:
            parents[a] = b
    return np.array([root(i) for i in ids])


def classify(xyz, faces, motion):
    joined = weld(xyz)
    links = joined[faces[:, [0, 1, 1, 2]]].reshape(-1, 2)
    patch = connected(joined, links)
    jaw = np.linalg.norm(motion['jawOpen'], axis=1)
    head = patch == patch[np.argmax(jaw)]
    nose = np.linalg.norm(motion['noseSneerLeft'] + motion['noseSneerRight'], axis=1)
    nose[head] = 0
    require(nose.max() > 1e-6, 'Separate moving nose surface required')
    nose = patch == patch[np.argmax(nose)]
    require(head.sum() > 100 and nose.sum() > 30, 'No usable facial surfaces')
    return head, nose


def support_normals(xyz, faces):
    ids = weld(xyz)
    n = np.zeros_like(xyz)
    fn = crosses(xyz, faces)
    for k in range(3):
        np.add.at(n, ids[faces[:, k]], fn)
    return unit(n[ids])


def boundaries(xyz, faces):
    a = weld(xyz)[faces]
    edge = np.sort(np.vstack([a[:, [0, 1]], a[:, [1, 2]], a[:, [2, 0]]]), axis=1)
    return Counter(Counter(map(tuple, edge)).values())


class Binary:
    """A narrow, local-only reader; keep original stream ids and untouched data."""
    types = {5126: '<f4', 5125: '<u4', 5123: '<u2', 5121: 'u1'}
    sizes = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}

    def __init__(self, raw):
        magic, version, length, n, tag = struct.unpack_from('<4sIIII', raw)
        require((magic, version, length, tag) == (b'glTF', 2, len(raw), 0x4e4f534a),
                'Expected a binary glTF 2.0 model')
        self.g = json.loads(raw[20:20+n])
        data = raw[28+n:]
        require(struct.unpack_from('<II', raw, 20+n) == (len(data), 0x004e4942),
                'Invalid binary chunk')
        require(len(self.g['buffers']) == 1 and 'uri' not in self.g['buffers'][0]
                and not any('uri' in i for i in self.g.get('images', [])),
                'Only embedded assets supported')
        require(sum(a['count'] for a in self.g['accessors']) < 5_000_000,
                'Accessor budget exceeded')
        self.blocks = []
        for v in self.g['bufferViews']:
            a = v.get('byteOffset', 0)
            self.blocks.append(data[a:a+v['byteLength']])
        self.replaced = set()

    def get(self, i):
        a = self.g['accessors'][i]
        dtype, dim = self.types[a['componentType']], self.sizes[a['type']]

        def block(v):
            require(not v.get('byteOffset') and 'byteStride' not in
                    self.g['bufferViews'][v['bufferView']], 'Expected packed mesh')
            return self.blocks[v['bufferView']]

        if 'sparse' in a:
            require('bufferView' not in a, 'Sparse base stream not supported')
            s = a['sparse']
            ids = np.frombuffer(block(s['indices']), self.types[s['indices']['componentType']])
            result = np.zeros((a['count'], dim), dtype=dtype)
            result[ids] = np.frombuffer(block(s['values']), dtype).reshape((-1, dim))
        else:
            result = np.frombuffer(block(a), dtype).reshape((a['count'], dim))
        require(np.isfinite(result).all(), 'Mesh contains nonfinite data')
        return result

    def put(self, i, array):
        a = self.g['accessors'][i]
        data = np.asarray(array, dtype=self.types[a['componentType']])
        require(np.isfinite(data).all(), 'Nonfinite output')
        a['count'] = len(data)
        if 'min' in a or 'max' in a:
            a['min'] = data.min(axis=0).reshape(-1).tolist()
            a['max'] = data.max(axis=0).reshape(-1).tolist()

        def replace(v, arr):
            idx = v['bufferView']
            require(idx not in self.replaced, 'Unexpected shared editable buffer')
            self.replaced.add(idx)
            self.blocks[idx] = arr.tobytes()

        if 'sparse' in a:
            ids = np.flatnonzero(np.any(data != 0, axis=1))
            s = a['sparse']
            dt = self.types[s['indices']['componentType']]
            require(len(ids) and ids[-1] <= np.iinfo(dt).max, 'Invalid sparse data')
            s['count'] = len(ids)
            replace(s['indices'], ids.astype(dt))
            replace(s['values'], data[ids])
        else:
            replace(a, data)

    def build(self):
        data = bytearray()
        for v, s in zip(self.g['bufferViews'], self.blocks):
            data.extend(b'\0' * (-len(data) % 4))
            v.update(byteOffset=len(data), byteLength=len(s))
            data.extend(s)
        data.extend(b'\0' * (-len(data) % 4))
        self.g['buffers'][0]['byteLength'] = len(data)
        doc = json.dumps(self.g, separators=(',', ':')).encode()
        doc += b' ' * (-len(doc) % 4)
        return (struct.pack('<4sIIII', b'glTF', 2, 28+len(doc)+len(data),
                            len(doc), 0x4e4f534a) + doc +
                struct.pack('<II', len(data), 0x004e4942) + data)


def frame(xyz, head, nose):
    lo, hi = xyz[head].min(0), xyz[head].max(0)
    radius = (hi[0] - lo[0]) / 2
    require(.05 < radius < .30, 'Expected the calibrated unit-scale head')
    x, h, z = ((xyz - [(hi[0] + lo[0]) / 2, lo[1], hi[2]]) / radius).T
    nose_start = z[nose].min()
    tip = (z - nose_start) / np.ptp(z[nose])
    return x, h, z, tip, radius


def profile(xyz, head, nose, motion):
    x, h, z, tip, r = frame(xyz, head, nose)
    a = abs(x)
    front = smooth(-1.37, -.53, z)
    edge = smooth(.24, .86, a)
    # Shield the oral chart, jaw drive, suborbital seal and ear contact.
    jaw = np.linalg.norm(motion['jawOpen'], axis=1) / r
    aa = np.linalg.norm(motion['viseme_aa'], axis=1) / r
    shield = (1.-smooth(.001, .021, jaw)) * (1.-smooth(.003, .028, aa))
    shield *= 1.-((1.-smooth(.41, .59, a))*smooth(.17, .29, h)*
                   (1.-smooth(.61, .76, h))*smooth(-.47, -.20, z))
    cheek = np.exp(-((a-.675)/.24)**2-((h-.65)/.235)**2)
    cheek *= smooth(-.67, -.30, z)*(1.-smooth(.70, .835, h))
    jawline = np.exp(-((h-.285)/.242)**2) * front
    chin = np.exp(-(a/.49)**2-((h-.111)/.145)**2)*front
    temple = np.exp(-((h-1.05)/.245)**2-((z+.85)/.37)**2)*smooth(.83, .95, a)
    temple *= 1.-smooth(1.08,1.27,h)
    side = np.sign(x)
    # A rounder zygomatic pad over a narrower lower jaw, projecting chin,
    # slight temporal hollow under the hat. Do not scale the head as a unit.
    d = np.c_[side*(.017*cheek-.040*edge*jawline-.015*temple),
              .009*cheek-.027*chin-.012*edge*jawline,
              .022*cheek+.039*chin+.007*jawline]
    d *= (r * shield * head)[:, None]
    # Shorten the projecting tip and round the wings. Nose roots stay put.
    wing = smooth(.28, .77, tip) * nose
    d += r * np.c_[.072*x*wing, -.009*wing, -.019*wing**2]
    # New vertices use a smooth tangent projection only on the rebuilt patches.
    support = np.maximum(head * shield * np.maximum.reduce([front*(1.-smooth(.65,.83,h)),
                                                           cheek,temple]), wing)
    fields = [
        ('mandible', head, h-.385*smooth(.18,.92,a)*smooth(-1.4,-.45,z),
         [.041,.080,.139,.183]),
        ('malar', head, ((a-.646)/.197)**2+((h-.69-(a-.65)*.24)/.16)**2+
         (np.maximum(0,-z-.42)/.205)**2, [.25,.55,1.,1.45]),
        ('temple', head, ((h-1.045)/.20)**2+((z+.92)/.34)**2+((a-.91)/.16)**2,
         [.45,.88,1.4]),
        ('nasal', nose, tip, [.43,.61,.73,.86,.94])
    ]
    return d, support, fields


def choose_level(values, faces, target, radius):
    # Stay away from existing vertices (otherwise a contour could create a
    # paper-thin sliver). Pick the best-conditioned crossing in this band.
    vv = values[faces]
    edge = vv[:, [0, 1, 1, 2, 2, 0]].reshape(-1, 2)
    lo, hi = edge.min(axis=1), edge.max(axis=1)
    ok = (lo < target+radius) & (hi > target-radius)
    lo, hi = lo[ok], hi[ok]
    candidates = []
    for cut in np.linspace(target-radius, target+radius, 45):
        select = (lo < cut) & (hi > cut)
        if not select.any() or np.any(cut == lo) or np.any(cut == hi):
            continue
        p = (cut-lo[select])/(hi[select]-lo[select])
        candidates.append((float(np.minimum(p, 1.-p).min()), cut))
    require(candidates, 'Empty contour')
    closest, cut = max(candidates)
    require(closest > 1e-4, 'Unsafe edge split')
    return cut


def ring_count(points, segments):
    welded = weld(points)
    edges = welded[segments]
    incident = Counter(edges.ravel())
    require(set(incident.values()) == {2}, 'Open or branched contour')
    return len(np.unique(connected(welded, edges)))


def contours(xyz, faces, head, nose, motion):
    delta, support, fields = profile(xyz, head, nose, motion)
    source = np.arange(len(faces))
    skull = np.stack([head, nose], axis=1)
    cuts = np.stack([v for _, _, v, _ in fields], axis=1)
    history = []
    tangents = support_normals(xyz, faces)
    planar, curved = xyz.copy(), xyz.copy()
    report = {}
    for col, (name, mask, _, levels) in enumerate(fields):
        report[name] = {'loops': 0, 'vertices': 0}
        for target in levels:
            select = np.where(skull[faces[:,0], int(mask is nose)])[0]
            radius = .012 if name in ('mandible','nasal') else .08
            cut = choose_level(cuts[:, col], faces[select], target, radius)
            side = cuts[faces[select], col] > cut
            hit = np.where(side.any(1) & ~side.all(1))[0]
            slots = select[hit]
            odd = np.argmax(side[hit] == (side[hit].sum(1) == 1)[:,None], axis=1)
            a, b, c = faces[slots[:,None], (odd[:,None]+np.arange(3))%3].T
            edges = np.vstack([np.c_[a,b],np.c_[a,c]])
            unique, inv = np.unique(np.sort(edges,axis=1),axis=0,return_inverse=True)
            inv = inv.reshape(-1)
            i, j = unique.T
            t = ((cut-cuts[i,col])/(cuts[j,col]-cuts[i,col]))[:,None]
            require(np.all((t>0)&(t<1)), 'Edge interpolation failed')
            history.append((i,j,t))

            def grow(arr):
                return np.concatenate((arr,arr[i]*(1.-t)+arr[j]*t),axis=0)

            start = len(planar)
            planar = grow(planar)
            cuts = grow(cuts)
            skull = np.concatenate((skull,skull[i]),axis=0)
            delta = grow(delta)
            support = grow(support[:,None]).ravel()
            tangent_edge = planar[j]-planar[i]
            n1, n2 = tangents[i], tangents[j]
            bulge = (np.sum(tangent_edge*n2,axis=1,keepdims=True)*n2 -
                     np.sum(tangent_edge*n1,axis=1,keepdims=True)*n1)
            tangents = unit(grow(tangents))
            curved = grow(curved)
            curved[start:] += .46*t*(1.-t)*support[start:,None]*bulge
            q, r = np.split(inv+start,2)
            faces[slots] = np.c_[a,q,r]
            choose = np.linalg.norm(planar[q]-planar[c],axis=1) < np.linalg.norm(planar[b]-planar[r],axis=1)
            m1 = np.where(choose[:,None],np.c_[q,b,c],np.c_[q,b,r])
            m2 = np.where(choose[:,None],np.c_[q,c,r],np.c_[b,c,r])
            faces = np.vstack([faces,m1,m2])
            source = np.r_[source,source[slots],source[slots]]
            report[name]['loops'] += ring_count(planar[start:], np.c_[q,r]-start)
            report[name]['vertices'] += len(i)
    return planar, curved, delta, support, faces, source, history, report


def transfer(values, history):
    a = values.astype(float)
    for i,j,t in history:
        a = np.concatenate([a,(1.-t)*a[i]+t*a[j]])
    return a


def contour_normals(source, result, normals, support, head, nose, history):
    """Transport normals by a local least-squares differential.

    An area-weighted fan on an uneven contour strip emphasizes the one large
    adjacent face and makes moving highlights look like dents. Fit a smooth
    tangent displacement instead. Each UV copy receives the same correction,
    each component has its own neighborhood and the oral seam stays authored.
    """
    out = normals.copy()
    radius = np.ptp(source[:len(head)][head,0])*.5
    for mask, sigma in [(head,radius*.119),(nose,radius*.034)]:
        ids = np.flatnonzero(transfer(mask[:,None].astype(float),history).ravel()>.99)
        patch = ids[support[ids]>1e-5]
        # Only local candidates participate; preserve hard-edged other meshes.
        active = patch
        old, movement = source[active], (result-source)[active]
        for start in range(0,len(patch),64):
            rows = patch[start:start+64]
            arm = old[None]-source[rows,None]
            weight = np.exp(-np.sum(arm*arm,axis=-1)/(2*sigma*sigma))
            weight /= np.maximum(weight.sum(1,keepdims=True),1e-20)
            weighted = (arm*weight[:,:,None]).transpose(0,2,1)
            covariance = weighted @ arm
            gradient = np.linalg.solve(covariance+np.eye(3)*(.10*sigma*sigma),
                                      weighted @ (movement[None]-(result-source)[rows,None]))
            change = np.einsum('ijk,ik->ij',gradient,normals[rows])
            out[rows] = unit(normals[rows] - change*
                             (.62*smooth(0.,.57,support[rows,None])))
    return out


def remesh(blob):
    g = blob.g
    require(len(g['skins'][0]['joints']) == 65, 'Expected 65-joint skin')
    body_id = next(i for i,m in enumerate(g['meshes'])
                   if 'mouthUpperUpLeft' in m.get('extras',{}).get('targetNames',[]))
    mesh = g['meshes'][body_id]
    require(mesh['extras'].get('alanReconstruction') != 9, 'Already reconstructed')
    p = mesh['primitives'][0]
    attrs = p['attributes']
    require(set(attrs) == {'POSITION','TEXCOORD_0','NORMAL','JOINTS_0','WEIGHTS_0'}
            and p.get('mode',4)==4, 'Unexpected body vertex layout')
    require(all(set(t)=={'POSITION'} for t in p['targets']), 'Expected position morphs')
    P,N,U,J,W = [blob.get(attrs[k]) for k in ('POSITION','NORMAL','TEXCOORD_0','JOINTS_0','WEIGHTS_0')]
    P = P.astype(float)
    F = blob.get(p['indices']).reshape(-1,3).astype(int)
    names = mesh['extras']['targetNames']
    require(len(names)==len(set(names))==len(p['targets']), 'Non-unique motion names')
    D = {k:blob.get(t['POSITION']).astype(float) for k,t in zip(names,p['targets'])}
    head,nose = classify(P,F,D)
    planar,curved,delta,support,faces,parent,history,report = contours(P,F.copy(),head,nose,D)
    require(len(planar) < 65535, 'Body index limit exceeded')
    # A curved subdivision must preserve each original triangle's orientation
    # in actual authored motion, not only in its neutral pose.
    motion = {k:transfer(v,history) for k,v in D.items()}
    touched = np.any(faces>=len(P),axis=1) | (np.linalg.norm(delta[faces],axis=2)>1e-9).any(axis=1)
    tf = faces[touched]
    a = crosses(planar,tf)
    denom = np.sum(a*a,axis=1)
    require(np.min(denom)>1e-29,'Degenerate contour triangle')
    # Inspect every independent field plus paired and combined actions.
    cases = [(), *[(k,) for k in D]]
    for stem in ['mouthSmile','mouthFrown','cheekSquint','noseSneer','mouthUpperUp','mouthLowerDown']:
        cases.append((stem+'Left',stem+'Right'))
    for name in ['viseme_aa','viseme_ee','viseme_oh','viseme_ou','viseme_mbp','viseme_fv']:
        cases.extend([(name,'cheekSquintLeft','cheekSquintRight'),
                      (name,'noseSneerLeft','noseSneerRight')])
    probes = []
    for case in cases:
        offset = sum(motion[k] for k in case)
        ref = planar + offset
        base = crosses(ref,tf)
        den = (base*base).sum(axis=1)
        require(den.min()>1e-29,'Degenerate source motion')
        probes.append((base/den[:,None],offset))
    def guard(points):
        return float(min((n*crosses(points+offset,tf)).sum(axis=1).min()
                         for n,offset in probes))
    strength = 1.
    while strength >= .40:
        blend = 1.
        while blend >= .02:
            result = (planar+strength*delta+blend*(curved-planar)).astype('<f4').astype(float)
            ratio = guard(result)
            if ratio>.22:
                break
            blend *= .69
        if ratio>.22:
            break
        strength *= .86
    require(ratio>.22 and strength>=.40, 'No safe contour displacement')
    old = boundaries(P,F)
    after = boundaries(result,faces)
    require({k:v for k,v in old.items() if k!=2} == {k:v for k,v in after.items() if k!=2},
            'Boundary or nonmanifold count changed')
    require(np.array_equal(result[:len(P)][~(head|nose)],P[~(head|nose)]),
            'Unexpected non-face motion')
    # Every extra triangle must remain on its original UV island.
    uv = transfer(U,history).astype('<f4')
    def area(st,tri):
        a,b,c = st[tri].astype(float).transpose(1,0,2)
        return (b[:,0]-a[:,0])*(c[:,1]-a[:,1])-(b[:,1]-a[:,1])*(c[:,0]-a[:,0])
    require(np.max(abs(np.bincount(parent,area(uv,faces))-area(U,F)))<2e-7,
            'UV island area drift')
    dense = np.zeros((len(P),65))
    np.add.at(dense,(np.arange(len(P))[:,None],J),W)
    weights = transfer(dense,history)[len(P):]
    require(np.all((weights>0).sum(1)<=4),'A contour would drop a joint')
    ids = np.argsort(-weights,axis=1,kind='stable')[:,:4]
    skin = np.take_along_axis(weights,ids,axis=1)
    skin /= skin.sum(1,keepdims=True)
    normals = unit(transfer(N,history))
    normals = contour_normals(planar,result,normals,support,head,nose,history)
    untouched = support[:len(P)]<=1.e-5
    normals[np.flatnonzero(untouched)] = N[untouched]
    for key,array in [('POSITION',result),('NORMAL',normals),('TEXCOORD_0',uv),
                      ('JOINTS_0',np.vstack([J,ids])),('WEIGHTS_0',np.vstack([W,skin]))]:
        blob.put(attrs[key],array)
    blob.put(p['indices'],faces.reshape(-1,1))
    for name,target in zip(names,p['targets']):
        blob.put(target['POSITION'],motion[name])
    mesh['extras']['alanReconstruction'] = 9
    for node in g['nodes']:
        if node.get('mesh') == body_id:
            node.setdefault('extras',{})['alanReconstruction'] = 9
    g['asset']['generator'] = 'Alan V9 / facial reconstruction'
    return {'contours':report,'bodyVertices':len(result),'triangles':len(faces),
            'addedVertices':len(result)-len(P),'addedTriangles':len(faces)-len(F),
            'changedOriginalPoints':int((np.linalg.norm(result[:len(P)]-P,axis=1)>1e-6).sum()),
            'targetSlotsTransferred':len(motion),'surfaceScale':strength,
            'projectionScale':blend,'orientationSamples':len(probes),
            'minProjectedAreaRatio':round(ratio,5),'seamBoundaryCountsPreserved':True}


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('input',type=Path)
    parser.add_argument('output',type=Path)
    args=parser.parse_args()
    require(args.input.stat().st_size<=20*1024*1024,'Model exceeds 20 MiB')
    blob=Binary(args.input.read_bytes())
    report=remesh(blob)
    data=blob.build()
    require(len(data)<=20*1024*1024,'Output exceeds model budget')
    with args.output.open('xb') as out:
        out.write(data)
    print(json.dumps({**report,'bytes':len(data),'sha256':hashlib.sha256(data).hexdigest()}))


if __name__ == '__main__':
    main()
