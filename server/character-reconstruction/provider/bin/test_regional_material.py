"""Offline material invariants on the pre-existing synthetic fixtures, not quality sign-off."""
from pathlib import Path
import tempfile
import unittest

import numpy as np
import regional_material as rm
import test_eyewear_candidate as ec
from test_fidelity_bake import fixture


class TestRegionalMaterial(unittest.TestCase):
    def test_detached_ink_does_not_touch_eye_centers(self):
        im, matte = ec.EyewearTests().sample()
        box = rm.ew.detect(im, matte)
        delta, remove, protected, _ = rm.source_rail(im,box)
        self.assertGreater(remove.sum(),0)
        self.assertTrue(all(protected[39,x] for x in (92,122)))
        self.assertFalse(np.any(delta[protected]))
        self.assertFalse(np.any(delta[~remove]))
        self.assertGreater(float(np.abs(delta).max()),20)

    def test_uniform_source_has_no_intrinsic_gradient(self):
        im = np.full((128,128,3), 150, "u1")
        matte = np.full(im.shape[:2], 255, "u1")
        correction, slope = rm.reduce_shading(im,matte)
        self.assertEqual(slope,0.)
        self.assertFalse(correction.any())

    def test_pbr_binary_preserves_geometry_and_base_texture(self):
        doc, chunk = rm.unpack(fixture())
        old = rm.body_hash(doc,chunk)
        output = rm.attach_material(doc,chunk,np.full((32,32),180,"u1"))
        self.assertTrue(output.startswith(chunk))
        packed, data = rm.unpack(rm.pack(doc,output))
        self.assertEqual(rm.body_hash(packed,data),old)
        self.assertEqual(len(packed["images"]),2)
        brdf = packed["materials"][0]["pbrMetallicRoughness"]
        self.assertEqual(brdf["metallicRoughnessTexture"]["index"], 1)
        self.assertEqual(brdf["baseColorTexture"]["index"], 0)

    def test_never_overwrite_existing_asset(self):
        with tempfile.TemporaryDirectory() as folder:
            glb = Path(folder)/"existing.glb"
            initial = fixture()
            glb.write_bytes(initial)
            with self.assertRaisesRegex(ValueError, "New output"):
                rm.build(glb,glb,glb)
            self.assertEqual(glb.read_bytes(),initial)


if __name__=="__main__":
    unittest.main()
