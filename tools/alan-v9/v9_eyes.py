"""Re-sculpt the ocular region of a supplied V8 Expression Pro GLB in place by ID.

The source asset is not bundled. Run this pass first, with a new private output
path. No rig, textures, motion curves or timeline edits are created here.
"""
import argparse
import hashlib
import json
import os
from pathlib import Path
import struct

import numpy as np

BASE = "a8ab2a7c3940d869e3f52c562ebbf3b747fea5a434581dcbc8103fb0189f3894"
TYPES = {5121: "u1", 5123: "<u2", 5125: "<u4", 5126: "<f4"}
COLUMNS = {"VEC2": 2, "VEC3": 3, "VEC4": 4, "SCALAR": 1}


class Asset:
    """Single-buffer GLB; input and supported accessor layout pinned by hash."""
    def __init__(self, source):
        raw = Path(source).read_bytes()
        if hashlib.sha256(raw).hexdigest() != BASE:
            raise ValueError("Not the supported Expression Pro baseline")
        n = struct.unpack_from("<I", raw, 12)[0]
        self.g = json.loads(raw[20:20+n])
        self.parts = []
        for view in self.g["bufferViews"]:
            offset = n + 28 + view.get("byteOffset", 0)
            self.parts.append(raw[offset:offset + view["byteLength"]])
        self.mesh = {m["name"]: m for m in self.g["meshes"]}

    def read(self, key):
        a = self.g["accessors"][key]
        ty, cols = TYPES[a["componentType"]], COLUMNS[a["type"]]
        if "sparse" in a:
            sp = a["sparse"]
            ids = np.frombuffer(self.parts[sp["indices"]["bufferView"]], TYPES[sp["indices"]["componentType"]])
            v = np.zeros((a["count"], cols))
            v[ids] = np.frombuffer(self.parts[sp["values"]["bufferView"]], ty).reshape((-1, cols))
            return v
        return np.frombuffer(self.parts[a["bufferView"]], ty).reshape((-1, cols)).astype(float)

    def put(self, key, values):
        a = self.g["accessors"][key]
        v = np.asarray(values, dtype=TYPES[a["componentType"]]).reshape((-1, COLUMNS[a["type"]]))
        if not np.isfinite(v).all() or a.get("byteOffset"):
            raise ValueError("Unsupported buffer data")
        a["count"] = len(v)
        if "min" in a:
            a.update(min=v.min(0).tolist(), max=v.max(0).tolist())
        if "sparse" in a:
            sp = a["sparse"]
            ids = np.flatnonzero(np.any(v != 0, axis=1))
            if not len(ids):
                raise ValueError("A shape would be empty")
            sp["count"] = len(ids)
            self.parts[sp["indices"]["bufferView"]] = ids.astype(TYPES[sp["indices"]["componentType"]]).tobytes()
            self.parts[sp["values"]["bufferView"]] = v[ids].tobytes()
        else:
            self.parts[a["bufferView"]] = v.tobytes()

    def normal_delta(self, values):
        key = len(self.g["accessors"])
        self.g["accessors"].append(dict(bufferView=len(self.parts), componentType=5126, type="VEC3"))
        self.g["bufferViews"].append(dict(buffer=0, target=34962))
        self.parts.append(b"")
        self.put(key, values)
        return key

    def dump(self, output):
        buf = bytearray()
        for v, chunk in zip(self.g["bufferViews"], self.parts, strict=True):
            v.update(byteOffset=len(buf), byteLength=len(chunk))
            buf.extend(chunk)
            buf.extend(b"\0" * (-len(buf) % 4))
        self.g["buffers"][0]["byteLength"] = len(buf)
        meta = json.dumps(self.g, separators=(",", ":"), allow_nan=False).encode()
        meta += b" " * (-len(meta) % 4)
        header = struct.pack("<4sIII4s", b"glTF", 2, 28+len(buf)+len(meta), len(meta), b"JSON")
        fd = os.open(output, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
        with os.fdopen(fd, "wb") as out:
            out.write(header + meta + struct.pack("<I4s", len(buf), b"BIN\0") + buf)


def step(a, b, x):
    t = np.clip((x-a)/(b-a), 0., 1.)
    return t*t*(3-2*t)


def unit(a):
    return a / np.maximum(1.e-18, np.linalg.norm(a, axis=-1, keepdims=True))


def normals(v, f):
    p = v[f]
    n = np.cross(p[:, 1]-p[:, 0], p[:, 2]-p[:, 0])
    acc = np.zeros_like(v)
    for i in range(3):
        np.add.at(acc, f[:, i], n)
    return unit(acc)


def grid(rows, width, reverse, cap=False):
    i = np.arange(rows*width).reshape(rows, width)[:-1, :-1].ravel()
    f = np.vstack((np.c_[i, i+1, i+width], np.c_[i+width, i+1, i+width+1]))
    if cap:
        # Each canthus connects to the *inside* neighbour on the next
        # row. A fan from the lateral end would turn over at full seal.
        f[0] = [0, 1, width+1]
        f[len(i)] = [0, width+1, width]
    return f[:, ::-1] if reverse else f


class Orbit:
    """Ocular units are half the original canthus span; no captured positions."""
    def __init__(self, asset, tag):
        self.db = asset
        self.tag, self.side, self.sign = ("L", "Left", 1) if tag == "L" else ("R", "Right", -1)
        a = self.pos("LidUpper")[:65]
        self.cx, self.cy = (a[0, :2] + a[-1, :2]) / 2
        self.r = abs(a[0, 0]-a[-1, 0])/2
        self.m = np.array([self.cx, self.cy, 0])
        self.s = np.array([self.sign, 1., 1.])
        x, y, z = self.local(self.pos("EyeSclera")).T
        self.sclera = np.linalg.lstsq(self.basis(x, y), z, rcond=None)[0]

    def object(self, name):
        return self.db.mesh["Alan_"+name+"_"+self.tag]

    def pos(self, name, index=0):
        return self.db.read(self.object(name)["primitives"][index]["attributes"]["POSITION"])

    def local(self, v):
        return (v-self.m)*self.s / self.r

    def global_pos(self, x, y, z):
        return np.stack(np.broadcast_arrays(x, y, z), axis=-1).reshape(-1, 3)*self.s*self.r + self.m

    @staticmethod
    def basis(x, y):
        return np.stack([np.ones_like(x), x, y, x*x, x*y, y*y], axis=-1)

    def globe(self, x, y):
        # Deeper temporal seat, slightly rounder cornea near the visual axis.
        shape = self.basis(x, y) @ self.sclera
        return shape - .084*step(-.85, .98, x) - .125*step(.25, 1.21, x) + .009*np.exp(-5*(x*x+y*y))

    def surface(self, name, p, color=None, index=0):
        prim = self.object(name)["primitives"][index]
        a = prim["attributes"]
        f = self.db.read(prim["indices"]).astype(int).reshape(-1, 3)
        self.db.put(a["POSITION"], p)
        self.db.put(a["NORMAL"], normals(p, f))
        if color is not None:
            self.db.put(a["COLOR_0"], np.clip(color, 0, 1))

    def optics(self):
        # Widen the underlay at the canthi. The iris and pupil are adjacent
        # annular patches of one curved surface; the glints have separate relief.
        v = self.local(self.pos("EyeSclera"))
        x, y = v[:, 0]*1.17, v[:, 1]*1.085
        corner = step(.45, 1, abs(x))
        shade = 1.-.22*corner-.30*step(.035, .51, y)-.08*step(.23, .65, -y)
        colors = np.c_[shade, shade*(1.-.082*corner), shade*(1.-.09*corner)]
        self.surface("EyeSclera", self.global_pos(x, y, self.globe(x, y)), colors)
        pupil = self.local(self.pos("Pupil"))
        ox, oy = pupil[0, :2]
        ix, iy = ox-.018, .024
        old = {name: self.local(self.pos(name)) for name in ("Iris", "IrisRing", "Pupil")}
        radius = lambda p: np.hypot(p[:, 0]-ox, p[:, 1]-oy)
        radii = np.array([0., radius(pupil).max(), radius(old["Iris"]).max(), radius(old["IrisRing"]).max()])
        def lens(x, y):
            d = ((x-ix)**2+(y-iy)**2)/.39**2
            return self.globe(x, y) + .083 + .014*(1.-d)
        for name, p in old.items():
            r = radius(p)
            rr = np.interp(r, radii, [0., .216, .348, .39])
            scale = rr/np.maximum(r, 1.e-9)
            x, y = ix + (p[:, 0]-ox)*scale, iy + (p[:, 1]-oy)*scale
            theta = np.arctan2(y-iy, x-ix)
            amber = .87-.105*np.sin(theta)+.043*np.sin(17*theta+.7)+.039*np.cos(23*theta-1.2)
            amber *= 1-.11*np.exp(-((rr-.216)/.033)**2)
            colors = np.c_[amber, .975*amber, .93*amber]
            self.surface(name, self.global_pos(x, y, lens(x, y)), colors)
        for j, size in ((1, .055), (2, .022)):
            p = self.local(self.pos("Pupil", j))
            dx, dy = (p[:, :2]-p[0, :2]).T
            rr = np.hypot(dx, dy).max()
            x = ix + self.sign*(-.119 if j == 1 else .122) + dx*size/rr
            y = iy + (.088 if j == 1 else -.087) + dy*size/rr
            z = lens(x, y) + .004 + .006*(1.-(dx*dx+dy*dy)/rr**2)
            self.surface("Pupil", self.global_pos(x, y, z), index=j)

    def lid(self, upper):
        name = "Upper" if upper else "Lower"
        sign = 1 if upper else -1
        previous = self.local(self.pos("Lid"+name)).reshape(19, 65, 3)
        # 27 concentric rows per lid. Concentrate resolution at the rolled
        # wet margin, compressible fold, and orbital fat pad rather than
        # linearly subdividing the old shape.
        t = np.array([0., .008, .016, .026, .040, .055, .075, .10, .13,
                      .16, .19, .225, .26, .30, .34, .39, .448, .51, .574,
                      .64, .704, .768, .83, .888, .94, .98, 1.])[:, None]
        u = np.sin(np.linspace(-np.pi/2, np.pi/2, 65))[None, :]
        v = np.maximum(0., 1-u*u)
        oblique = previous[0, -1, 1]*u
        end = previous[-1]
        front_x = .944*u
        x = front_x+(end[None, :, 0]-front_x)*(.054*t+.946*step(0., 1., t)**1.8)
        # Lid edge arcs are re-authored from their margins, not driven by
        # scaling the old rest position. Blink settles downwards; a joyful
        # squint compresses *up* to a different, also watertight, curve.
        neutral = (.253*v**.39*(1.-.087*u) if upper else -.468*v**.59*(1.-.08*u))
        wide = (.579*v**.52*(1.-.1*u) if upper else -.544*v**.56)
        arcs = {"rest": neutral, "eyeBlink": -.120*v**.84,
                "eyeWide": wide, "eyeSquint": .204*v**.86*(1.-.085*u)}
        if not upper:
            arcs["cheekSquint"] = neutral
        phase = step(.53, 1., t)
        # Shared material normal profile fades to the original support rim.
        ref = self.db.read(self.object("Lid"+name)["primitives"][0]["attributes"]["NORMAL"]).reshape(19, 65, 3)
        ref = ref[np.rint(t[:, 0]*18).astype(int)].reshape(-1, 3)
        def sample(mode, arc):
            y0 = oblique + arc
            if mode in ("eyeBlink", "eyeSquint"):
                # Horizontal tangent on the last sub-pixel at each end.
                y0[:, 1], y0[:, -2] = y0[:, 0], y0[:, -1]
            y = y0 + (end[None, :, 1]-y0)*t
            # Local lid pads and a separate superior crease, both roll over
            # the spherical envelope instead of cutting into it during blink.
            arc_pad = v**.58
            fold = np.exp(-((t-.234)/.06)**2)
            pad = np.exp(-((t-.114)/.077)**2)
            margin = -.023*np.exp(-(t/.028)**2)
            height = .204 + arc_pad*(margin+(.018 if upper else .008)*pad-(.017 if upper else .004)*fold)
            # Identical depth at both upper and lower free margins, even
            # when their cutaneous creases and tissue pads differ.
            height[0] = .204 + arc_pad[0]*(margin[0]+.0015)
            if mode == "cheekSquint":
                lift = arc_pad*step(.022, .515, t)*(1.-step(.515, .97, t))
                y = y + .070*lift
                height = height + .054*lift
            z = self.globe(x, y)+height
            z = z*(1-phase)+end[None, :, 2]*phase
            return self.global_pos(x, y, z)
        poses = {k: sample(k, a) for k, a in arcs.items()}
        f = grid(len(t), 65, self.sign*sign < 0, cap=True)
        # Fit a low-frequency tangent continuation from the head, not the
        # patch normal of the older sculpt. This avoids a second bright
        # silhouette along both temples in grazing light.
        body = self.db.g["meshes"][0]["primitives"][0]["attributes"]
        samples = self.db.read(body["POSITION"])
        a, b, c = self.local(samples).T
        active = (abs(a)<1.95) & (a>-1.) & (abs(b)<1.95) & (c>.55)
        active &= ~((b>.38)&(b<.91)&(c>2.45))
        controls = self.db.read(body["NORMAL"])[active]
        good = controls[:, 2]>.32
        cloud = samples[active][good]
        controls = controls[good]
        p2d = poses["rest"][:, :2]
        d = (p2d[:, None]-cloud[None, :, :2])/self.r
        wt = np.exp(-np.sum(d*d, axis=-1)/.34)
        tangent = unit(wt@controls)
        tangent[:, 0] *= 1.+.09*step(.13, 1.34, self.local(poses["rest"])[:, 0])
        tangent = unit(tangent)
        # Preserve the skin under the nasal bridge rather than projecting
        # the nose's steep normals onto the inner eyelid.
        nasal = step(-1.35, -.47, x).reshape(-1, 1)
        tangent = unit(tangent*nasal+ref*(1.-nasal))
        match = step(.19, .735, t)*np.ones_like(u)
        ref = unit(ref*(1-match.reshape(-1,1))+tangent*match.reshape(-1,1))
        def smooth(vv):
            nn = normals(vv, f)
            w = (.18+.82*step(.19, .645, t)) + np.zeros_like(u)
            return unit(nn*(1-w.reshape(-1, 1))+ref*w.reshape(-1, 1))
        key = self.object("Lid"+name)["primitives"][0]["attributes"]["COLOR_0"]
        fade = (1-step(.22, .63, t))*v**.36
        hollow = np.exp(-((t-.234)/.066)**2)*v**.58
        shade = .955-(.226 if upper else .057)*fade-(.079 if upper else .021)*hollow
        tint = np.stack((shade, shade*(1.-.063*fade), shade*(1.-.095*fade)), axis=2)
        # Linear RGB, multiplied by the PBR base factor at runtime.
        tint *= 1.-np.array([.062, .069, .126])[None, None, :]*match[:, :, None]
        self.db.put(key, tint.reshape(-1, 3))
        self.shape("Lid"+name, poses, f, smooth)
        # A fine raised, tapered waterline follows each margin in all poses.
        lt = np.linspace(0., 1., 5)[:, None]
        width = (.012+.044*v**.63 if upper else .005+.014*v**.64)
        lash = {}
        for mode, vv in poses.items():
            stripe = self.local(vv[:65])
            xx = stripe[None, :, 0]
            yy = stripe[None, :, 1] + sign*width*lt
            zz = stripe[None, :, 2] + .0045+.026*lt*v**.58+.004*np.sin(np.pi*lt)
            lash[mode] = self.global_pos(xx, yy, zz)
        ff = grid(len(lt), 65, self.sign*sign < 0)
        self.shape("Lash"+name, lash, ff, lambda pts: normals(pts, ff))

    def shape(self, name, poses, f, normal_fn):
        m = self.object(name)
        pr = m["primitives"][0]
        attrs = pr["attributes"]
        base = poses["rest"]
        n = normal_fn(base)
        self.db.put(attrs["POSITION"], base)
        self.db.put(attrs["NORMAL"], n)
        self.db.put(pr["indices"], f)
        for key, target in zip(m["extras"]["targetNames"], pr["targets"], strict=True):
            pose = poses[key.removesuffix(self.side)]
            self.db.put(target["POSITION"], pose-base)
            target["NORMAL"] = self.db.normal_delta(normal_fn(pose)-n)

    def brow(self):
        m = self.db.g["meshes"][0]
        p = m["primitives"][0]
        keys = dict(zip(m["extras"]["targetNames"], p["targets"], strict=True))
        attrs = p["attributes"]
        v = self.db.read(attrs["POSITION"])
        n = self.db.read(attrs["NORMAL"])
        # Follow the topology, not atlas colors: all brow vertices on this
        # baseline belong to complete 16-point sections on isolated islands.
        old = self.local(v)
        protected = np.zeros(len(v), bool)
        for key in ("browInnerUp", "browOuterUp"+self.side, "browDown"+self.side):
            protected |= np.any(self.db.read(keys[key]["POSITION"]) != 0, axis=1)
        x, y, z = old.T
        sel = np.flatnonzero(protected & (x>-1.3) & (x<1.25) & (y>.38) & (y<.91) & (z>2.45))
        sel = max(np.split(sel, np.flatnonzero(np.diff(sel) != 1)+1), key=len)
        if len(sel) != 46*16:
            raise ValueError(f"Unsupported brow topology ({len(sel)})")
        rings = old[sel].reshape(-1, 16, 3)
        path = rings.mean(1)
        t = (path[:, 0]-path[0, 0])/(path[-1, 0]-path[0, 0])
        a = np.arange(16)*np.pi/8
        sy = np.sign(np.sin(a))*np.abs(np.sin(a))**.67
        sz = np.sign(np.cos(a))*np.abs(np.cos(a))**.67
        taper = np.ptp(rings[:, :, 1], axis=1)
        taper /= np.interp(t, [.0, .14, .86, 1.], [taper[6], taper[6], taper[-7], taper[-7]])
        root = .54 + .145*t + .055*np.sin(np.pi*t) - .038*step(.66, 1., t)
        h = (.212+.014*np.sin(np.pi*t)-.076*step(.65, 1., t))*taper
        depth = (.118-.037*step(.60, 1., t))*taper
        # Draw outer hairs into a point, keep a stronger medial keel and
        # wrap the section along the changing slope of the forehead.
        xx = path[:, 0][:, None] + (.007*sy+.012*sz)*taper[:, None]
        yy = root[:, None] + h[:, None]*sy + .011*sz*taper[:, None]
        zz = self.globe(xx, yy) + .232 + depth[:, None]*sz
        brow = self.global_pos(xx, yy, zz)
        v[sel] = brow
        ff = self.db.read(p["indices"]).reshape(-1, 3).astype(int)
        faces = ff[np.isin(ff, sel).all(axis=1)]
        n[sel] = normals(v, faces)[sel]
        self.db.put(attrs["POSITION"], v)
        self.db.put(attrs["NORMAL"], n)
        responses = {
            "browInnerUp": (0., .484*(1-step(.08, .76, t))),
            "browOuterUp"+self.side: (.018*step(.44, 1., t), (.51-.15*step(.82, 1., t))*step(.06, .73, t)),
            "browDown"+self.side: (-.081*(1-step(0., .85, t)), -.312*(1-step(.0, .93, t))-.013)
        }
        for key, (dx, dy) in responses.items():
            ident = keys[key]["POSITION"]
            d = self.db.read(ident)
            qx, qy = xx+np.asarray(dx).reshape(-1, 1), yy+dy[:, None]
            qz = zz + self.globe(qx, qy)-self.globe(xx, yy)
            d[sel] = self.global_pos(qx, qy, qz)-brow
            self.db.put(ident, d)

    def build(self):
        for node in self.db.g["nodes"]:
            name = node.get("name", "")
            if name.startswith(("Alan_Iris", "Alan_Pupil", "Alan_EyeSclera", "Alan_Lid", "Alan_Lash")) and name.endswith("_"+self.tag):
                for record in (node, self.db.mesh[name]):
                    record.setdefault("extras", {})["alanReconstruction"] = 9
        self.optics()
        self.lid(True)
        self.lid(False)
        self.brow()


def rebuild(source, output):
    db = Asset(source)
    for tag in ("L", "R"):
        Orbit(db, tag).build()
    for material in db.g["materials"]:
        pbr = material["pbrMetallicRoughness"]
        if material["name"] == "Alan_V7_EyeIvory":
            pbr.update(baseColorFactor=[.625, .601, .576, 1.], roughnessFactor=.425)
        elif material["name"] == "Alan_V7_IrisChestnut":
            pbr.update(baseColorFactor=[.083, .044, .022, 1.], roughnessFactor=.28)
        elif material["name"] == "Alan_V7_Pupil":
            pbr.update(roughnessFactor=.32)
        elif material["name"] == "Alan_V7_LidRim":
            pbr.update(baseColorFactor=[.055, .021, .014, 1.])
    db.dump(output)


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("source", type=Path)
    ap.add_argument("output", type=Path)
    args = ap.parse_args()
    rebuild(args.source, args.output)
