#!/usr/bin/env python3
"""Bake Alan V11.3's scalp and articulated brows into an approved private GLB.

Python 3.10+, NumPy, SciPy, Pillow. Author in millimetres, export in metres.
No downloaded geometry, alpha cards, copied photos or data in the public tree.
"""
import argparse
import hashlib
import io
import json
import os
from pathlib import Path
import sys
import tempfile

import numpy as np
from PIL import Image
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from scipy.interpolate import CubicSpline

sys.dont_write_bytecode = True
ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT/'tools'/'alan-v9'))
from sculpt_oral import Model, normals, smooth, unit
from sculpt_contours import require, crosses


ORIGIN = np.array([0., 795., -46.])
MATERIAL = 'Alan_V113_CocoaGroom'


def scalp(m, p):
    """Weld positions only for island selection, not for shading or texturing."""
    pos = 1000*m.array(p['attributes']['POSITION'])
    tri = m.array(p['indices']).reshape(-1, 3)
    _, merge = np.unique(pos.round(2), axis=0, return_inverse=True)
    idx = merge.ravel()[tri]
    graph = coo_matrix((np.ones(tri.size), (idx.ravel(), np.roll(idx, 1, axis=1).ravel())),
                       shape=(len(pos), len(pos)))
    _, labels = connected_components(graph, directed=False)
    labels = labels[merge.ravel()]
    root = np.argmin(np.linalg.norm(pos - [0, 847, 90], axis=1))
    support = pos[labels == labels[root]]
    require(np.max(abs(support.max(0)-[144, 934, 90])) < 4 and
            np.max(abs(support.min(0)-[-143, 652, -195])) < 4, 'Unfamiliar scalp chart')
    # Extract the actual hairline ridge and an outward ray projection. Taking
    # the farthest hit excludes the inside lining and packed-UV seam copies.
    a, b, c = pos[tri[labels[tri[:, 0]] == labels[root]]].transpose(1, 0, 2) - ORIGIN
    matrices = np.stack((a, b, c), axis=-1)
    inv = np.linalg.inv(matrices[abs(np.linalg.det(matrices)) > 1e-3])

    def ray(points):
        directions = unit(points-ORIGIN)
        weights = np.einsum('ijk,nk->nij', inv, directions)
        good = np.all(weights >= -1e-9, axis=-1)
        sums = np.where(good, weights.sum(-1), np.inf).min(-1)
        radius = np.divide(1., sums, out=np.zeros_like(sums), where=sums > 0)
        # Only nape tips and ends near the ears may leave the support.
        return np.where((radius > 70)[:, None], ORIGIN+directions*radius[:, None], points)

    def hairline(x):
        # Intersect each edge with the x-plane for a smooth measured root.
        u, v = np.vstack([a, b, c])+ORIGIN, np.vstack([b, c, a])+ORIGIN
        mask = (u[:, 0] <= x) & (v[:, 0] >= x) & (v[:, 0]-u[:, 0] > 1e-6)
        u, v = u[mask], v[mask]
        hits = u + (v-u)*((x-u[:, 0])/(v[:, 0]-u[:, 0]))[:, None]
        require(len(hits), 'Uncovered hairline')
        return hits[np.argmax(hits[:, 2])]

    # Weld original scalp triangles into a separate, matte undercoat. Its
    # lift fades near exposed skin; it is compressed with the outer groom.
    ids = tri[labels[tri[:, 0]] == labels[root]]
    shell, remap = np.unique(pos[ids].reshape(-1,3).round(3), axis=0, return_inverse=True)
    shell_f = remap.reshape(-1,3)
    shell_n = normals(shell, shell_f)
    outer = smooth(.10, .89, (unit(shell-ORIGIN)*shell_n).sum(1))
    rise = (7.+6.*smooth(835., 928., shell[:,1]))*outer
    rise *= smooth(656., 704., shell[:,1])*(1.-smooth(5., 66., shell[:,2])*
             (1.-smooth(851., 895., shell[:,1])))
    cover = shell+unit(shell-ORIGIN)*rise[:,None]
    return ray, hairline, cover, shell_f


def normal_bake(tier):
    """Bake the sculpt's longitudinal incisions from a continuous relief chart.

    U is root-to-tip, V is across the lock. Supersample slope rather than
    storing albedo highlights; the light streak moves with the actual head.
    """
    w, h = [(48, 128), (96, 256), (160, 512)][tier]
    vs, us = np.mgrid[:h*3, :w*3]
    u, v = (us+.5)/(3*w), (vs+.5)/(3*h)
    pi = np.pi
    flow = v + .025*np.sin(pi*u+.8*v)*np.sin(pi*v)+.005*np.cos(12*u+8*v)
    def ridge(rate, phase):
        return (np.cos(2*pi*rate*flow + phase)*.5+.5)**3
    # Millimetres of relief across a representative 34 x 98 mm forelock.
    relief = (-.154*ridge(6, 2.7*v+.9*u) - .050*ridge(14, 2.3*np.cos(6*v-u))
              - .016*ridge(31, 1.9*np.sin(19*v+4*u)) - .005*ridge(53, 4.*u+v))
    sy, sx = np.gradient(relief, 34./(3*h), 98./(3*w))
    tex = unit(np.stack((-sx, -sy, np.ones_like(sx)), axis=-1))
    tex = unit(tex.reshape(h, 3, w, 3, 3).mean(axis=(1, 3)))
    raw = np.clip((tex+1.)*127.5+.5, 0, 255).astype(np.uint8)
    out = io.BytesIO()
    Image.fromarray(raw).save(out, format='PNG')
    return out.getvalue()


class Locks:
    """Closed strand bundles, with an unbroken crest and an undercut underside."""
    def __init__(self, tier):
        self.tier = tier
        self.pos, self.uv, self.tan, self.col, self.tri = [], [], [], [], []
        self.cursor = 0

    def loft(self, spine, normal, width, depth, tint, seed, fine=False, brow=False):
        """One guide generates all LODs. Outer ridges and separated micro-tips
        are sampled explicitly on the detail tier instead of mesh subdivision."""
        ring = ([5, 6, 8] if brow else [5, 7, 8] if fine else [9, 14, 18])[self.tier]
        steps = len(spine)
        t = np.linspace(0, 1, steps)[:, None]
        a = 2*np.pi*np.arange(ring)[None, :]/ring
        tangent = unit(np.gradient(spine, axis=0))
        lateral = unit(np.cross(tangent, normal))
        for j in range(1, steps):
            if np.dot(lateral[j], lateral[j-1]) < 0:
                lateral[j] *= -1
        outward = unit(np.cross(lateral, tangent))
        # Most width sits below the crest; leave a slim, swept tip. A small
        # twist and asymmetric shoulder break the repeated "leaf" highlight.
        rot = (.15*np.cos(seed)*t+.12*np.sin(seed+t*3.))*(.25 if brow else 1.)
        across = lateral*np.cos(rot)+outward*np.sin(rot)
        height = outward*np.cos(rot)-lateral*np.sin(rot)
        profile = (1.-smooth(.42, 1.075, t)**1.35)**.78
        profile *= (.24+.76*smooth(0., .25, t))*(1.-.23*t)
        profile[-1] = .032 if brow else .022
        s, c = np.sin(a), np.cos(a)
        fade = np.maximum(0, s)
        groove = fade*(.5+.5*np.cos((7+seed%3)*a+seed+.9*t))**2.7
        relief = (1.-.105*groove) if not fine and not brow else 1.
        radius = width*profile*(1+.11*c*np.sin(seed+t*2.1))
        x = c*radius
        y = depth*profile*(s*relief-.04*c+.07*np.sin(seed+a))
        v = (spine[:, None, :] + across[:, None, :]*x[..., None] +
             height[:, None, :]*y[..., None])
        # Occluded roots and carved valleys are darker, never emissive.
        shade = (.66+.34*smooth(.00, .29, t))*(.75+.25*s)*(
            1.-.33*groove+.095*np.sin(seed+3*a+.3*t)+.065*t)
        uv = np.stack(np.broadcast_arrays(t, .5-.48*c), axis=-1)
        arr = v.reshape(-1, 3)
        self.pos.append(arr/1000.)
        self.col.append((shade[..., None]*np.array(tint)).reshape(-1, 3))
        self.uv.append(uv.reshape(-1, 2))
        self.tan.append(np.repeat(tangent, ring, axis=0))
        grid = self.cursor+np.arange(steps*ring).reshape(-1, ring)
        tail = np.roll(grid, -1, axis=1)
        edges = [np.stack(tri, axis=-1).reshape(-1, 3) for tri in
                 ((grid[:-1], grid[1:], tail[1:]), (grid[:-1], tail[1:], tail[:-1]))]
        for r in (grid[0], grid[-1, ::-1]):
            edges.append(np.stack((np.full(ring-2, r[0]), r[1:-1], r[2:]), axis=1))
        self.tri.extend(edges)
        self.cursor += len(arr)
        return ring

    def mesh(self):
        v, f = np.vstack(self.pos), np.vstack(self.tri)
        n = normals(v, f)
        t = np.vstack(self.tan)
        t = unit(t-n*(t*n).sum(1, keepdims=True))
        require(np.isfinite(v).all() and np.min(np.linalg.norm(t, axis=1)) > .99 and
                np.min(np.linalg.norm(n, axis=1)) > .99, 'Bad strand frame')
        require(np.min(np.linalg.norm(crosses(v, f), axis=-1)) > 1e-16, 'Collapsed groom')
        return v, f, n, np.c_[t, np.ones(len(t))], np.vstack(self.uv), np.vstack(self.col)


def crown(m, body, tier):
    project, hairline, cover, shell_f = scalp(m, body['primitives'][0])
    locks = Locks(tier)
    rng = np.random.default_rng(11203)
    guides = []

    def add(points, width, depth, tone=1., fitted=False):
        controls = np.array(points, dtype=float)
        # Different taper bends, not a scaled ring of duplicate radial tufts.
        seed = len(guides)+1
        t = np.linspace(0, 1, 25)[:, None]
        if fitted:
            contact = project(controls)
            outward = unit(contact-ORIGIN)
            controls = contact+outward*np.array([-4, 8, 11, 6])[:, None]
        knots = np.r_[0, np.cumsum(np.linalg.norm(np.diff(controls,axis=0),axis=1)**.73)]
        guide = CubicSpline(knots/knots[-1], controls, bc_type='natural')(t.ravel())
        n = unit(guide - ORIGIN)
        # A thin valley lies beneath the split tip and shares the direction
        # of growth. Fine locks are authored on this evaluated master guide.
        tint = np.array([.0455, .0300, .0256])*tone*rng.uniform(.81, 1.12)
        guides.append((guide, n, width, depth, tint, seed, False))
        if width < 11:
            return
        axis = unit(np.cross(unit(np.gradient(guide, axis=0)), n))
        for j in range(1, len(axis)):
            if np.dot(axis[j], axis[j-1]) < 0:
                axis[j] *= -1
        acc = (1 if seed%2 else -1)
        for k in range(1 if width < 17 else 2):
            sign = acc*(-1 if k else 1)
            weight = rng.uniform(.16, .30)
            offset = sign*width*(.15+.54*np.sin(t*2.8)+.085*t)
            lift = depth*(.12+.53*np.sin(t*2.8)-.06*t)+rng.uniform(-.8, .8)
            face = unit(np.cross(axis, unit(np.gradient(guide, axis=0))))
            if np.dot(face[len(face)//2], n[len(face)//2]) < 0:
                face *= -1
            path = guide + axis*offset + face*lift
            path += unit(np.gradient(guide, axis=0))*rng.uniform(-8., 4.)*t**2
            guides.append((path, n, width*weight, depth*weight, tint*1.08, seed+21+k, True))

    # Forelocks are seated *at* the hairline. The tallest crest is just
    # off-centre, curling across the forehead before it sweeps backward.
    # Front roots and swept, offset tips are individually directed. The
    # dominant part curls towards +X; two opposing wing layers meet over
    # the subject's right temple. Slightly pointed, not a comb of spikes.
    # root x, root lift, curve x, peak x/y/z, tip x/y/z, half-width/depth.
    front = [
        (-93,  7,-118,-135,883, 29,-154,867,-39,13,10),
        (-78,  8,-103,-123,896, 32,-147,879,-45,15,11),
        (-60, 12, -84,-112,910, 46,-141,894,-21,14,12),
        (-46,  5, -59, -80,924, 43,-113,907,-29,16,13),
        (-31,  2, -36, -46,936, 35, -67,927,-24,14,14),
        (-21,  1, -13,   2,952, 32,  37,949,-17,14,13),
        ( -8, -1,  10,  37,958, 41,  70,948, -9,15,12),
        (  1, -3,  21,  60,945, 48,  96,931,-30,15,12),
        ( 10, -2,  34,  84,928, 50, 121,916,-22,15,12),
        ( 25,  2,  55, 101,913, 46, 137,899,-17,14,11),
        ( 43,  7,  77, 112,902, 53, 142,882, -9,14,10),
        ( 60,  7,  90, 130,884, 35, 153,863,-27,12,10),
        ( 79,  9, 111, 136,873, 21, 158,847,-33,12,10)]
    for x, lift, bend, px, py, pz, tx, ty, tz, w, d in front:
        _, y, z = hairline(x)
        y = min(y, 849.) - 9. + lift
        add([[x, y, z-14.],
             [x+.12*(bend-x), y+11, z+5.],
             [bend, y+.60*(py-y), z+6.5-abs(x)*.06],
             [px, py, pz], [tx, ty, tz]], w, d, 1.06)
    # This low swathe overlaps the opposing crest directions and kills the
    # silhouette pinhole underneath the part, rather than gluing tips flat.
    add([[-48,885,57], [-35,910,64], [-22,937,36],
         [-10,945,2], [13,949,-48]], 21., 14., .94)
    add([[8,882,67], [24,915,68], [46,938,49],
         [60,939,12], [77,931,-29]], 19., 14., .97)
    # An inward, low bun of shorter hairs joins the forehead roots before
    # the larger sweep. Hide scalp above the centre without sharp corners.
    for x in range(-88, 92, 15):
        _, y, z = hairline(x)
        sign = 1 if x > -25 else -1
        y = min(y, 848.) - 3. + 2.*np.sin(x/22.)**2
        add([[x, y, z-14.], [x+2.*sign, y+12., z+2.],
             [x+12.*sign, y+40., z+1.], [x+31.*sign, y+51., z-35.]], 14., 10., .86)
    # Partially buried backing under the foremost crest: roots sit in the
    # original shell, tips interleave with the upper occipital row.
    for x in range(-90, 91, 20):
        q = x/100.
        end = 934.-32.*q*q+5.*np.sin(q*3)
        add([[x*.88, 874.-14*q*q, 58.-34*q*q],
             [x, end-23., 40.-12*q*q],
             [x*1.14+8., end+5., -1.],
             [x*1.19+14., end+8., -61.],
             [x*1.24+16., end-15., -127.]], 19., 16., .90)
    # Overlapping whorl rows. Their direction gradually turns downward into
    # the back curve, not four disconnected horizontal stacks.
    for band, count in enumerate((9, 10, 11)):
        for lane in range(count):
            q = (2*lane/(count-1)-1)*.94
            x = q*(105+band*4)+rng.uniform(-4, 4)
            start = [31., -28., -86.][band] + rng.uniform(-7., 7.)
            sweep = (12.+q*23.)*(1-.42*band)+rng.uniform(-8, 8)
            h = [945, 941, 930][band]-43*q*q
            points = [[x, h, start], [x+.5*sweep, h-2., start-44],
                      [x+.82*sweep, h-[8., 16., 31.][band], start-83.],
                      [x+sweep, h-[14., 40., 72.][band], start-119.]]
            add(points, rng.uniform(16., 21.), rng.uniform(11., 15.), .97, True)
    # Broad temples from the hairline fan past the outer brow, then settle
    # above the ear. Deliberately turn the flow at the sideburn.
    for s in (-1, 1):
        def pair(points, w, d, tint):
            add([[s*x, y+(1.5*s if i else 0.), z] for i, (x,y,z) in enumerate(points)], w, d, tint)
        pair([(58,849,49),(104,871,68),(147,895,24),(159,881,-40),(161,866,-90)],21,15,1.05)
        pair([(75,847,44),(119,855,50),(153,865,13),(167,848,-49),(166,827,-90)],19,14,.99)
        pair([(84,842,34),(127,841,34),(154,834,1),(164,817,-46),(162,792,-87)],19,13,.95)
        pair([(97,830,22),(125,821,28),(148,813,4),(151,792,-28),(147,764,-63)],17,11,.92)
        pair([(106,825,23),(123,810,16),(132,784,5),(130,750,-6)],10,7,.87)
        pair([(111,818,14),(126,801,19),(136,789,1),(145,772,-22)],13,8,.90)
        pair([(116,815,12),(132,799,13),(145,781,-7),(145,761,-36)],10,8,.92)
        pair([(104,831,26),(116,815,22),(122,790,12),(125,756,-1)],7,5,.98)
    # Fine nape tufts converge towards the neck. Match the fitted radial
    # falloff of the real occiput so the back is full but not a rigid helmet.
    for band, (count, width, left, top, end) in enumerate([
            (17, 19., 1.68, 899., 802.), (17, 18., 1.60, 864., 764.),
            (17, 17., 1.46, 822., 713.), (15, 17., 1.11, 781., 680.)]):
        for lane in range(count):
            q = 2*lane/(count-1)-1
            theta = left*q + .047*np.sin(2*lane+band)+.06*(-1)**band
            drift = -.37*q+.19*np.cos(3*lane+2.4*band)
            y0 = top-19*q*q+rng.uniform(-6, 6)
            y1 = end+([9., 0., 22., 38.][band])*q*q+rng.uniform(-6, 6)
            def row(t):
                a = theta+drift*t+.05*np.sin(np.pi*t+lane)
                y = y0+(y1-y0)*t
                r = np.sqrt(max(.17, 1.-((y-800.)/151.)**2))
                return [146*r*np.sin(a), y, -46.-153*r*np.cos(a)]
            add([row(t) for t in (0, .34, .70, 1)], width*rng.uniform(.94, 1.08),
                rng.uniform(11., 15.)-.45*band, .91, True)

    for i, (path, n, w, d, tint, seed, fine) in enumerate(guides):
        if fine and ((tier == 0 and i%4) or (tier == 1 and i%2 == 0)):
            continue
        steps = ([5, 7, 9] if fine else [8, 14, 16])[tier]
        walk = np.linspace(0, 24, steps)
        spine = CubicSpline(np.arange(25), path)(walk)
        normal = unit(CubicSpline(np.arange(25), n)(walk))
        locks.loft(spine, normal, w, d, tint, seed, fine)
    # Blend the root approach into one continuous hairline. Only adjust
    # the lower front 12 mm and leave small natural irregularities where the
    # fibres emerge. No global clipping plane or floating opaque hair card.
    for pts in locks.pos:
        x, y, z = pts.T * 1000.
        hairline_y = 846.5 - 5.5*np.exp(-((x-5.)/18.)**2) + 1.5*np.sin(x/20.)
        strength = smooth(27., 58., z)*(1.-smooth(79., 106., abs(x)))
        strength *= smooth(804., 833., y)
        correction = np.logaddexp(0., (hairline_y-y)/2.65)*2.65
        pts[:,1] += .00088*strength*correction
    locks.tri.append(shell_f+locks.cursor)
    locks.pos.append(cover/1000.)
    locks.col.append(np.tile([.017, .010, .008], (len(cover),1)))
    locks.tan.append(np.tile([.33, .92, .28], (len(cover),1)))
    locks.uv.append(np.full((len(cover),2),.5))
    return locks


def brow_fibres(m, body, tier):
    """Shallow arch relief in the original two 46x16 bands + fine tapered
    fibres flowing from the lower edge through the top. Sample each animated
    shape from that SAME chart, so a raised inner brow does not leave hair."""
    p = body['primitives'][0]
    a = p['attributes']
    v, n = m.array(a['POSITION']), m.array(a['NORMAL'])
    fields = m.fields(body)
    tri = m.array(p['indices']).reshape(-1, 3)
    locks = Locks(tier)
    keys = ['browInnerUp', 'browOuterUpLeft', 'browOuterUpRight', 'browDownLeft', 'browDownRight']
    movement = {k: [] for k in keys}
    rng = np.random.default_rng(353)
    for side, sign in [('Left', 1), ('Right', -1)]:
        ids = np.flatnonzero((v[:, 0]*sign > 0) & (np.linalg.norm(fields['browDown'+side], axis=1) > 0))
        ids = max(np.split(ids, np.where(np.diff(ids)!=1)[0]+1), key=len)
        require(len(ids) == 46*16, 'Unexpected brow bands')
        local = tri[np.isin(tri, ids).all(axis=1)]-ids[0]
        t = np.linspace(0., 1., 46)[:,None]
        q = np.arange(16)*np.pi/8.
        front = smooth(-.37, .79, np.cos(q))
        arch = np.sin(t*np.pi)**1.1
        relief = .38*arch*front*(.45+.55*np.cos(2*np.pi*12*t-3.1*q))
        before = v[ids].copy()
        offset = np.stack((sign*.36*arch*np.sin(q), arch*(1.06+.72*np.sin(q)),
                           relief+.51*arch*front), axis=-1).reshape(-1, 3)
        after = before+.001*offset
        av, bv = crosses(before, local), crosses(after, local)
        require(np.min(np.sum(av*bv, axis=1)/np.sum(av*av, axis=1)) > .66, 'Brow folded')
        v[ids] = after
        n[ids] = unit(n[ids]+normals(after, local)-normals(before, local))

        def sample(data, row, band):
            grid = data[ids].reshape(46, 16, 3)
            i, j = np.floor(row).astype(int), np.floor(band).astype(int)
            rx, ry = (row-i)[:, None], (band-j)[:, None]
            return (1.-rx)*((1.-ry)*grid[i, j%16]+ry*grid[i, (j+1)%16])+rx*(
                    (1.-ry)*grid[i+1, j%16]+ry*grid[i+1, (j+1)%16])

        count = [29, 55, 68][tier]
        for lane in range(count):
            u = lane/(count-1)
            root = 1.8+u*36.5+rng.uniform(-.24,.24)
            span = min(44.-root, 3.4+5.*u+rng.uniform(-.45,.6))
            steps = [6, 9, 11][tier]
            f = np.linspace(0, 1, steps)
            row = root+span*(f**1.38)
            band = -2.8 + 5.5*f + .23*np.sin(3*f+lane)
            pos = sample(v, row, band)*1000
            outward = unit(sample(n, row, band))
            pos += outward*(-.75+1.29*smooth(0., .35, f)+.46*f)[:,None]
            pos[:,1] += (.25+.66*rng.random())*smooth(.68, 1., f)
            pos[:,0] += sign*.83*f**3
            tone = np.array([.027, .018, .014])*rng.uniform(.73, 1.21)
            ring = locks.loft(pos, outward, [1.64,1.29,1.06][tier], .88, tone, lane, brow=True)
            for key in keys:
                movement[key].append(np.repeat(sample(fields[key], row, band), ring, axis=0))
    m.write(a['POSITION'], v, True)
    m.write(a['NORMAL'], n)
    return locks, {k: np.vstack(rows) for k, rows in movement.items()}


def buffer(m, data):
    m.g['bufferViews'].append({'buffer': 0})
    m.chunks.append(data)
    return len(m.chunks)-1


def stream(m, data, kind, component=5126):
    slot = len(m.access)
    m.access.append({'bufferView':buffer(m, b''), 'type':kind, 'componentType':component})
    m.write(slot, data, True)
    return slot


def make_material(m, tier):
    ext = {'KHR_materials_anisotropy':{'anisotropyStrength':.61, 'anisotropyRotation':0.},
           'KHR_materials_ior':{'ior':1.39}, 'KHR_materials_specular':{'specularFactor':.72}}
    for key in ext:
        if key not in m.g.setdefault('extensionsUsed', []):
            m.g['extensionsUsed'].append(key)
    im = len(m.g['images'])
    m.g['images'].append({'name':'Alan_V113_Grooves', 'mimeType':'image/png',
                          'bufferView':buffer(m, normal_bake(tier))})
    m.g['textures'].append({'source':im})
    mat = len(m.g['materials'])
    m.g['materials'].append({'name':MATERIAL, 'extensions':ext,
        'pbrMetallicRoughness':{'metallicFactor':0., 'roughnessFactor':.57},
        'normalTexture':{'index':len(m.g['textures'])-1, 'scale':1.45}})
    return mat


def attach(m, locks, mat, node_id, head, name, motion=None):
    v, f, n, t, uv, color = locks.mesh()
    joints = np.zeros((len(v), 4), dtype=int)
    joints[:,0] = head
    weights = np.zeros((len(v), 4))
    weights[:,0] = 1
    hair = motion is None
    if hair:
        # Generic GLB viewers open wearing the cap; the uncompressed groom
        # stays editable as a named skinned mesh, not a hidden external file.
        centre = ORIGIN/1000.
        motion = {'wardrobeCapCompression':.62*(centre-v)}
    fields = {'POSITION':m.add(v), 'NORMAL':m.add(n), 'COLOR_0':m.add(color),
              'TANGENT':stream(m, t, 'VEC4'), 'TEXCOORD_0':stream(m, uv, 'VEC2'),
              'JOINTS_0':stream(m, joints, 'VEC4', 5121), 'WEIGHTS_0':stream(m, weights, 'VEC4')}
    targets = [{'POSITION':m.add(delta, sparse=not hair)} for delta in motion.values()]
    prim = {'attributes':fields, 'material':mat, 'indices':stream(m, f.ravel(), 'SCALAR',
            5123 if len(v) < 65536 else 5125), 'targets':targets}
    tags = {'alanSculptRevision':113}
    if hair:
        tags['alanWardrobePart'] = 'hair'
    mesh_id = len(m.g['meshes'])
    m.g['meshes'].append({'name':name, 'weights':[1.] if hair else [0.]*len(motion),
                          'primitives':[prim], 'extras':{**tags, 'targetNames':list(motion)}})
    node = {'name':name, 'skin':m.g['nodes'][node_id]['skin'], 'mesh':mesh_id, 'extras':tags}
    parent, = [obj for obj in m.g['nodes'] if node_id in obj.get('children', [])]
    parent['children'].append(len(m.g['nodes']))
    m.g['nodes'].append(node)
    return {'triangles':len(f), 'vertices':len(v), 'bundles':len(locks.pos),
            'spanMM':np.round(np.ptp(v, axis=0)*1000, 2).tolist()}


def author(source, target, digest):
    src = Path(source).resolve(strict=True)
    dst = Path(target).absolute()
    require(dst.parent.resolve(strict=True)==dst.parent and not dst.is_symlink() and not dst.exists(),
            'Choose a new private output, no symlinks')
    require(not src.is_relative_to(ROOT) and not dst.is_relative_to(ROOT), 'Keep artwork outside repo')
    require(src.is_file() and src.stat().st_size <= 20*1024*1024 and
            hashlib.sha256(src.read_bytes()).hexdigest()==digest, 'Verify exact GLB SHA first')
    m = Model(src)
    body = m.g['meshes'][0]
    tags = m.g['asset'].get('extras', {})
    require(tags.get('alanCharacterRevision') == 11 and tags.get('alanFacialRevision') == 10 and
            len(m.g['skins'][0]['joints']) == 65 and 'Alan_V113_SweptLocks' not in m.mesh,
            'Expected authenticated, ungroomed Alan V11')
    tier = ['low','high','ultra'].index(tags['alanLod'])
    node_id, = [j for j, node in enumerate(m.g['nodes']) if node.get('mesh') == 0]
    node = m.g['nodes'][node_id]
    head, = [i for i, j in enumerate(m.g['skins'][node['skin']]['joints'])
             if m.g['nodes'][j]['name'].split(':')[-1] == 'Head']
    mat = make_material(m, tier)
    locks = crown(m, body, tier)
    brows, movement = brow_fibres(m, body, tier)
    report = {'tier':tags['alanLod'],
              'hair':attach(m, locks, mat, node_id, head, 'Alan_V113_SweptLocks'),
              'brows':attach(m, brows, mat, node_id, head, 'Alan_V113_BrowFibres', movement)}
    for obj in [m.g['asset'], body, node]:
        obj.setdefault('extras', {})['alanSculptRevision'] = 113
    report['accessorRows'] = sum(ref['count'] for ref in m.access)
    require(report['accessorRows'] < 5_000_000, 'Editor accessor ceiling exceeded')
    with tempfile.TemporaryDirectory(prefix='.groom-', dir=dst.parent) as tmp:
        candidate = Path(tmp)/'groom.glb'
        report['sha256'] = m.dump(candidate)
        candidate.chmod(0o600)
        report['bytes'] = candidate.stat().st_size
        require(report['bytes'] <= 20*1024*1024, 'Editor byte ceiling exceeded')
        os.link(candidate, dst)
    return report


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source')
    parser.add_argument('target')
    parser.add_argument('--sha256', required=True)
    args = parser.parse_args()
    print(json.dumps(author(args.source, args.target, args.sha256)))

