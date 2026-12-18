"""Author V10 eye arcs, corneal supports and feathered brows on an owner V9 GLB.

Run first in the V10 chain. Local binary input only. No new ARKit channels:
the new cheek responses on lids and rims use the existing bilateral controls.
"""
import argparse
import hashlib
import json
import os
from pathlib import Path
import sys

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "alan-v9"))
from sculpt_contours import Binary, require  # noqa: E402
from v9_eyes import Orbit, grid, normals, step, unit  # noqa: E402

BASE = "c274e1d3b4bb6cc2bd7103a2eb7949cf97c0f1f9db08178b734895b97264de33"
REV = "alanOcularRevision"
# V9 concentrates loop samples at the eyelid margin. Keep the 27 x 65 and
# 5 x 65 patches compatible with the original independent collision suite.
ROWS = np.array([0., .008, .016, .026, .040, .055, .075, .10, .13,
                 .16, .19, .225, .26, .30, .34, .39, .448, .51, .574,
                 .64, .704, .768, .83, .888, .94, .98, 1.])[:, None]


class EyeAsset(Binary):
    def __init__(self, raw):
        require(hashlib.sha256(raw).hexdigest() == BASE, "Expected owner V9 input")
        super().__init__(raw)
        require(len(self.g["skins"][0]["joints"]) == 65, "Wrong rig")
        self.mesh = {m["name"]: m for m in self.g["meshes"]}
        self.g["asset"].setdefault("extras", {})[REV] = 10
        self.body = self.g["meshes"][0]
        self.skin = self.body["primitives"][0]
        self.attrs = self.skin["attributes"]
        self.v = self.read(self.attrs["POSITION"])
        self.n = self.read(self.attrs["NORMAL"])
        self.faces = self.get(self.skin["indices"]).reshape(-1, 3).astype(int)
        self.keys = dict(zip(self.body["extras"]["targetNames"], self.skin["targets"], strict=True))
        self.deltas = {name: self.read(a["POSITION"]) for name, a in self.keys.items()
                       if name.startswith("brow")}

    def read(self, key):
        return self.get(key).astype(float)

    def add_stream(self, position):
        k = len(self.g["accessors"])
        a = dict(type="VEC3", componentType=5126, bufferView=len(self.blocks))
        if position:
            a.update(min=[], max=[])
        self.g["accessors"].append(a)
        self.g["bufferViews"].append(dict(buffer=0, target=34962))
        self.blocks.append(b"")
        return k

    def finish(self):
        self.put(self.attrs["POSITION"], self.v)
        self.put(self.attrs["NORMAL"], self.n)
        for key, d in self.deltas.items():
            self.put(self.keys[key]["POSITION"], d)
        return self.build()


def polar(radii, count, sign):
    """Coincident borders at each change of material, no cracks or T joints."""
    t = np.arange(count)*2.*np.pi/count
    hollow = radii[0] != 0.
    rings = np.asarray(radii)[int(not hollow):]
    x = np.outer(rings, np.cos(t)).ravel()
    y = np.outer(rings, np.sin(t)).ravel()
    f = []
    offset = int(not hollow)
    if not hollow:
        x, y = np.r_[0., x], np.r_[0., y]
        for j in range(count):
            f.append((0, j+1, (j+1) % count + 1))
    for k in range(len(rings)-1):
        start = k*count+offset
        for j in range(count):
            a, b = start + j, start + (j+1) % count
            f.extend(((a, a+count, b), (b, a+count, b+count)))
    f = np.asarray(f, dtype=int)
    return x, y, f if sign > 0 else f[:, ::-1]


class Socket(Orbit):
    def globe(self, x, y):
        # Recess the upper and temporal orbit more than the lower pad. The
        # inner seat must still clear the nasal bridge as the head turns.
        return (self.basis(x, y) @ self.sclera - .114 - .111*y + .075*y*y
                - .021*x - .041*x**3 - .012*x*y)

    def optics(self):
        old = self.local(self.pos("EyeSclera"))
        x, y = old[:, 0], old[:, 1]
        shade = 1.-.21*step(.49, 1., abs(x))-.39*step(-.18, .43, y)-.1*step(.30, .63, -y)
        inner = 1.-step(-.98, -.69, x)
        self.surface("EyeSclera", self.global_pos(x, y, self.globe(x, y)),
                     np.c_[shade, shade*(1.-.14*inner), shade*(1.-.17*inner)])
        ix, iy = self.local(self.pos("Pupil"))[0, :2]+[-.018, .014]
        pupil, iris, limbus = .265, .398, .438

        def lens(xx, yy):
            # A shallow corneal cap, with the same tangent across the
            # pupil/iris and iris/limbus borders, plus true specular pads.
            d = ((xx-ix)**2 + (yy-iy)**2)/limbus**2
            return self.globe(xx, yy)+.102+.018*(1.-d)

        def surface(part, index, xyz, f, color=None):
            prim = self.object(part)["primitives"][index]
            attrs = prim["attributes"]
            self.db.put(prim["indices"], f.reshape(-1, 1))
            self.db.put(attrs["POSITION"], xyz)
            if color is None:
                normal = normals(xyz, f)
            else:
                self.db.put(attrs["COLOR_0"], np.clip(color, 0., 1.))
                x0, y0 = self.local(xyz)[:, :2].T
                h = .0001
                nx = self.sign*(lens(x0-h, y0)-lens(x0+h, y0))/(2*h)
                ny = (lens(x0, y0-h)-lens(x0, y0+h))/(2*h)
                normal = unit(np.c_[nx, ny, np.ones_like(nx)])
            self.db.put(attrs["NORMAL"], normal)

        for part, rings in (("Pupil", np.linspace(0., pupil, 8)),
                            ("Iris", np.linspace(pupil, iris, 10)),
                            ("IrisRing", np.linspace(iris, limbus, 4))):
            dx, dy, f = polar(rings, 96, self.sign)
            x, y = ix+dx, iy+dy
            r, angle = np.hypot(dx, dy), np.arctan2(dy, dx)
            iris_position = np.clip((r-pupil)/(iris-pupil), 0., 1.)
            fibres = .046*np.sin(21.*angle+.57*iris_position)+.038*np.sin(31.*angle-.5)
            tone = (.86-.17*dy/limbus+.13*np.sin(iris_position*np.pi)+fibres)
            if part == "Iris":
                tone *= .79+.21*step(.0, .29, iris_position)
            surface(part, 0, self.global_pos(x, y, lens(x, y)), f,
                    np.c_[tone, .98*tone, .87*tone])

        for j, size, ox, oy in ((1, .071, -.128, .086), (2, .025, .139, -.097)):
            sx, sy, f = polar(np.linspace(0., 1., 5), 32, self.sign)
            x = ix+self.sign*ox+size*(sx+.14*sy)
            y = iy+oy+size*.91*sy
            z = lens(x, y)+.005+.008*(1.-sx*sx-sy*sy)
            surface("Pupil", j, self.global_pos(x, y, z), f)

    def bind(self, name, poses, normal_fn):
        mesh = self.object(name)
        prim = mesh["primitives"][0]
        attrs = prim["attributes"]
        rest = poses["rest"]
        n = normal_fn(rest)
        self.db.put(attrs["POSITION"], rest)
        self.db.put(attrs["NORMAL"], n)
        names = mesh["extras"]["targetNames"]
        if "cheekSquint"+self.side not in names:
            names.append("cheekSquint"+self.side)
            prim["targets"].append(dict(POSITION=self.db.add_stream(True), NORMAL=self.db.add_stream(False)))
            mesh["weights"].append(0.)
        for key, slot in zip(names, prim["targets"], strict=True):
            pose = poses[key.removesuffix(self.side)]
            self.db.put(slot["POSITION"], pose-rest)
            self.db.put(slot["NORMAL"], normal_fn(pose)-n)

    def lid(self, upper):
        part, sign = ("Upper", 1.) if upper else ("Lower", -1.)
        lid = "Lid"+part
        prim = self.object(lid)["primitives"][0]
        old = self.local(self.pos(lid)).reshape(-1, 65, 3)
        t = ROWS
        # Keep shared canthi and original perimeter support. Rebuild the
        # orbital arc in between. An eyelid tarsus is broadest near centre.
        x = old[:, :, 0]
        u = old[0, :, 0][None, :]
        w = np.maximum(0., 1.-u*u)
        oblique = old[0, -1, 1]*u
        end = old[-1]
        base = .195*w**.327*(1.-.14*u) if upper else -.557*w**.54*(1.-.045*u)
        wide = .636*w**.495*(1.-.092*u) if upper else -.619*w**.524
        arcs = dict(rest=base, eyeBlink=-.135*w**.92, eyeWide=wide,
                    eyeSquint=.292*w**.96*(1.-.064*u))
        tissue = w**.64
        # Tendon-like roll, superior fold and lower orbital pad. Start the
        # fade into the forehead earlier at the temples so the silhouette
        # does not read as a second, rigid eye mask from a 45-degree orbit.
        phase = step(.51-.071*step(.45, 1., abs(u)), 1., t)
        rim = -.017*np.exp(-(t/.027)**2)
        crease = np.exp(-((t-.205)/.066)**2)
        pad = np.exp(-((t-.098)/.062)**2)
        shapes = {}
        for mode, arc in arcs.items():
            y0 = oblique+arc
            if mode in ("eyeBlink", "eyeSquint"):
                y0[:, 1], y0[:, -2] = y0[:, 0], y0[:, -1]
            y = y0+(end[None, :, 1]-y0)*t
            relief = .246 + tissue*(rim+(.019 if upper else .009)*pad
                                    - (.021 if upper else .004)*crease)
            relief[0] = .246+rim[0]*tissue[0]
            z = (self.globe(x, y)+relief)*(1.-phase)+end[None, :, 2]*phase
            shapes[mode] = self.global_pos(x, y, z)
        # Shared upward cheek response moves both free margins together,
        # including fully closed poses, while the lower lid forms a cushion.
        joint = tissue*step(.025, .35, w)
        dy = .048*joint*(1.-t)**2
        dz = .009*joint*(1.-t)**2
        if not upper:
            cushion = tissue*step(.04, .48, t)*(1.-step(.48, .97, t))
            dy += .046*cushion
            dz += .068*cushion
        shapes["cheekSquint"] = shapes["rest"]+np.stack((np.zeros_like(x), dy, dz), axis=-1).reshape(-1, 3)*self.r
        f = self.db.get(prim["indices"]).astype(int).reshape(-1, 3)
        # Match the skin's lighting gradient before the surface meets it.
        # Use a weighted neighbourhood, not new points in the skinned head.
        n0 = self.db.read(prim["attributes"]["NORMAL"])
        a, b, c = self.local(self.db.v).T
        active = self.db.head & (abs(a)<2.2) & (abs(b)<2.) & (c>.7) & (self.db.n[:, 2]>.23)
        samples = self.db.v[active]
        normals0 = self.db.n[active]
        d = (shapes["rest"][:, None, :2]-samples[None, :, :2])/self.r
        radial = np.exp(-np.sum(d*d, axis=-1)/.19)
        body = unit(radial@normals0)
        weight = (step(.06, .51, t)+np.zeros_like(u)).reshape(-1, 1)
        support = unit((1.-weight)*n0+weight*body)
        blend = (.20+.80*step(.14, .54, t) + np.zeros_like(u)).reshape(-1, 1)

        def soft(v):
            return unit((1.-blend)*normals(v, f)+blend*support)

        self.bind(lid, shapes, soft)
        gate = w**.38*(1.-step(.12, .51, t))
        fine = crease*tissue
        warm = np.array([.891, .875, .816])[None, None, :]
        shade = 1.-(.116 if upper else .023)*gate-(.092 if upper else .012)*fine
        tint = warm*np.stack((shade, shade*(1.-.068*gate), shade*(1.-.10*gate)), axis=-1)
        self.db.put(prim["attributes"]["COLOR_0"], tint.reshape(-1, 3))

        # The line is real raised geometry, not a black strip drawn in UV.
        lt = np.linspace(0., 1., 5)[:, None]
        width = (.014+.059*w**.60 if upper else .005+.019*w**.64)
        edge = {}
        for mode, geometry in shapes.items():
            line = self.local(geometry[:65])
            xx = line[None, :, 0]
            yy = line[None, :, 1]+sign*lt*width
            zz = line[None, :, 2]+.006+.039*lt*tissue+.007*np.sin(np.pi*lt)
            edge[mode] = self.global_pos(xx, yy, zz)
        ff = grid(5, 65, self.sign*sign<0)
        self.bind("Lash"+part, edge, lambda v: normals(v, ff))

    def brow(self):
        db = self.db
        mask = np.any(db.deltas["browDown"+self.side] != 0., axis=1)
        ids = np.flatnonzero(mask & (self.sign*db.v[:, 0]>0))
        ids = max(np.split(ids, np.flatnonzero(np.diff(ids) != 1)+1), key=len)
        require(len(ids) == 46*16, "Expected 46 supported brow sections")
        rings = self.local(db.v[ids]).reshape(46, 16, 3)
        path = rings.mean(axis=1)
        s = ((path[:, 0]-path[0, 0])/np.ptp(path[:, 0]))[:, None]
        # Draw inner shafts almost straight, with a distinct lifted arch
        # and a softer descending tail nearer the side of the skull.
        tip = step(.62, 1., s)
        width = np.ptp(rings[:, :, 1], axis=1)
        cap = np.ones(46)
        cap[:4] = width[:4]/width[4]
        cap[-4:] = width[-4:]/width[-5]
        cap = cap[:, None]
        az = np.arange(16)*np.pi/8.
        sy = np.sign(np.sin(az))*abs(np.sin(az))**.72
        sz = np.sign(np.cos(az))*abs(np.cos(az))**.72
        arc = (.51+.194*s+.098*np.sin(np.pi*s)-.134*tip)
        height = (.216+.036*np.sin(np.pi*s)-.104*tip)*cap
        thickness = (.114-.042*tip)*cap
        xx = path[:, 0, None]+(.014*sy+.009*sz)*cap
        yy = arc+height*sy+.008*sz*cap

        def seat(x, y):
            return self.globe(x, y)+.289-.13*tip-.063*step(.86, 1.23, y)+thickness*sz

        brow = self.global_pos(xx, yy, seat(xx, yy))
        db.v[ids] = brow
        subset = db.faces[np.isin(db.faces, ids).all(axis=1)]
        db.n[ids] = normals(db.v, subset)[ids]
        # Distinct pull vectors, including wrapping z motion and mild
        # compression over the medial edge for the corrugator response.
        responses = {
            "browInnerUp": (.034*(1.-s), .539*(1.-step(.035, .735, s))),
            "browOuterUp"+self.side: (.035*step(.31, 1., s),
                                     (.559-.162*step(.77, 1., s))*step(.045, .736, s)),
            "browDown"+self.side: (-.108*(1.-step(0., .82, s)),
                                   -.316*(1.-step(0., .885, s))-.019)
        }
        for key, (dx, dy) in responses.items():
            qx, qy = xx+dx, yy+dy
            db.deltas[key][ids] = self.global_pos(qx, qy, seat(qx, qy))-brow

    def build(self):
        self.optics()
        self.lid(True)
        self.lid(False)
        self.brow()
        for node in self.db.g["nodes"]:
            key = node.get("name", "")
            if key.startswith(("Alan_Iris", "Alan_Pupil", "Alan_EyeSclera", "Alan_Lid", "Alan_Lash")) and key.endswith("_"+self.tag):
                for obj in (node, self.db.mesh[key]):
                    obj.setdefault("extras", {})[REV] = 10


def build(source, output):
    from sculpt_contours import classify
    raw = source.read_bytes()
    db = EyeAsset(raw)
    motion = {k: db.read(db.keys[k]["POSITION"]) for k in ("jawOpen", "noseSneerLeft", "noseSneerRight")}
    db.head, _ = classify(db.v, db.faces, motion)
    for side in ("L", "R"):
        Socket(db, side).build()
    result = db.finish()
    fd = os.open(output, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
    with os.fdopen(fd, "wb") as out:
        out.write(result)
    return dict(sha256=hashlib.sha256(result).hexdigest(), bytes=len(result))


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("source", type=Path)
    ap.add_argument("output", type=Path)
    opts = ap.parse_args()
    print(json.dumps(build(opts.source, opts.output), sort_keys=True))
