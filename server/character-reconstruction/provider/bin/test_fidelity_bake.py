"""Offline, deterministic contracts; the two planes are not a human-quality benchmark."""
import io
import json
from pathlib import Path
import struct
import tempfile
import unittest

import numpy as np
from PIL import Image

import fidelity_bake as fb
import check_visible_bake as audit


def fixture(double_sided=False):
    # Both triangles in the back square face the camera too. They are just 1 mm
    # behind the other layer. The old soft 6 mm test leaks onto this layer.
    v = np.array([[x, y, z] for z in (.1, .099)
                  for x, y in [(-.5, -.5), (.5, -.5), (.5, .5), (-.5, .5)]], '<f4')
    f = np.array([[0, 1, 2], [0, 2, 3], [4, 5, 6], [4, 6, 7]], '<u4')
    uv = np.array([(x+d, y) for d in (0, .5)
                   for x, y in [(.05, .95), (.45, .95), (.45, .05), (.05, .05)]], '<f4')
    normals = np.tile(np.array([0, 0, 1], '<f4'), (8, 1))
    if double_sided:
        f[2:] = f[2:, ::-1]
        normals[4:, 2] = -1
    tex = io.BytesIO()
    Image.new('RGB', (32, 32), (100, 130, 180)).save(tex, 'PNG')
    views, blob = [], b''
    for b in [v.tobytes(), normals.tobytes(), uv.tobytes(), f.tobytes(), tex.getvalue()]:
        views.append(dict(buffer=0, byteOffset=len(blob), byteLength=len(b)))
        blob += b + b'\0'*(-len(b) % 4)
    attrs = {'POSITION': 0, 'NORMAL': 1, 'TEXCOORD_0': 2}
    a = [dict(bufferView=i, componentType=5126 if i != 3 else 5125,
              count=8 if i != 3 else 12, type=kind)
         for i, kind in enumerate(('VEC3', 'VEC3', 'VEC2', 'SCALAR'))]
    j = dict(asset=dict(version='2.0'), buffers=[dict(byteLength=len(blob))],
             meshes=[dict(primitives=[dict(attributes=attrs, indices=3, material=0)])],
             nodes=[dict(mesh=0)], scenes=[dict(nodes=[0])], scene=0, accessors=a,
             bufferViews=views, images=[dict(bufferView=4, mimeType='image/png')],
             textures=[dict(source=0)],
             materials=[dict(pbrMetallicRoughness=dict(baseColorTexture=dict(index=0)))])
    meta = json.dumps(j).encode()
    meta += b' ' * (-len(meta) % 4)
    return (struct.pack('<4sIII4s', b'glTF', 2, 28+len(meta)+len(blob), len(meta), b'JSON')
            + meta + struct.pack('<I4s', len(blob), b'BIN\0') + blob)


class TestBake(unittest.TestCase):
    def setUp(self):
        d = tempfile.TemporaryDirectory()
        self.addCleanup(d.cleanup)
        self.args = [Path(d.name)/n for n in ('in.png', 'raw.glb', 'run.json', 'result.glb')]
        inp, raw, receipt, _ = self.args
        im = Image.new('RGBA', (104, 104), (0, 0, 0, 0))
        im.paste((127, 127, 127, 255), (2, 2, 102, 102))
        im.save(inp)
        raw.write_bytes(fixture())
        receipt.write_text(json.dumps(dict(provider='TripoSR-CPU', checkpoint=fb.p.WEIGHT_SHA,
                           sourceCommit=fb.p.SOURCE, inputSha256=fb.p.digest(inp),
                           glbSha256=fb.p.digest(raw), imageConditioning='input-alpha')))

    def test_midgrey_matte_and_subthreshold_occlusion(self):
        result = fb.bake(*self.args, size=1024)
        self.assertTrue(audit.check(*self.args)['provenanceVerified'])
        out = self.args[-1]
        im = fb.vb.parse_raw(out.read_bytes())[-1]
        mask = out.with_suffix('.visibility.png')
        self.assertEqual(result['visibilitySha256'], fb.p.digest(mask))
        with Image.open(mask) as a:
            self.assertEqual(a.getpixel((256, 512)), 255)
            self.assertEqual(a.crop((512, 0, 1024, 1024)).getextrema(), (0, 0))
        self.assertEqual(im.getpixel((256, 512)), (127, 127, 127))
        self.assertEqual(im.getpixel((768, 512)), (100, 130, 180))
        with self.assertRaises(FileExistsError):
            fb.bake(*self.args, size=1024)

    def test_known_back_view_is_independently_occluded(self):
        inp, raw, receipt, output = self.args
        raw.write_bytes(fixture(double_sided=True))
        src = json.loads(receipt.read_text())
        src['glbSha256'] = fb.p.digest(raw)
        receipt.write_text(json.dumps(src))
        back = inp.with_name('back.png')
        with Image.open(inp) as image:
            image.paste((80, 150, 230, 255), (2, 2, 102, 102))
            image.save(back)
        result = fb.bake(*self.args, views=[(-180., back)])
        self.assertEqual(result['views'][1]['inputSha256'], fb.p.digest(back))
        baked = fb.vb.parse_raw(output.read_bytes())[-1]
        self.assertEqual(baked.getpixel((256, 512)), (127, 127, 127))
        self.assertEqual(baked.getpixel((768, 512)), (80, 150, 230))

    def test_rejects_duplicate_views(self):
        with self.assertRaises(ValueError):
            fb.bake(*self.args, views=[(90., self.args[0])])

    def test_rejects_unrelated_mesh_or_subject(self):
        self.args[0].write_bytes(b'changed')
        with self.assertRaises(ValueError):
            fb.bake(*self.args)
        self.assertFalse(self.args[-1].exists())

    def test_unknown_resolution_refused(self):
        with self.assertRaises(ValueError):
            fb.bake(*self.args, size=3072)

    def test_no_extrapolation_if_image_misses_mesh(self):
        v = np.array([[0, 0, 0], [1, 0, 0], [1, .04, 0]], dtype=np.float32)
        with self.assertRaises(ValueError):
            fb.align(v, np.array([[0, 1, 2]]), np.ones((100, 100), dtype=bool))


if __name__ == '__main__':
    unittest.main()
