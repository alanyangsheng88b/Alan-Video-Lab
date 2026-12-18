"""Offline tests of optional accessory geometry. Not visual or animation sign-off."""
import json
import struct
import unittest

from PIL import Image, ImageDraw
import numpy as np

import eyewear_candidate as ec
from test_fidelity_bake import fixture


class EyewearTests(unittest.TestCase):
    def sample(self, bridge=True):
        im = Image.new("RGB", (220, 220), "#bdbdbd")
        matte = Image.new("L", (220, 220))
        ImageDraw.Draw(matte).rectangle((55, 8, 165, 190), fill=255)
        pen = ImageDraw.Draw(im)
        pen.rectangle((55, 8, 165, 190), fill="#fdddbb")
        for x in (80, 110):
            pen.rectangle((x, 32, x+24, 47), outline="#171312", width=2)
            pen.ellipse((x+9, 36, x+15, 42), fill="#181719")
        if bridge:
            pen.line((104, 39, 110, 39), fill="#161313", width=2)
        return im, matte

    def test_two_boxes_are_not_enough(self):
        self.assertIsNone(ec.detect(*self.sample(bridge=False)))

    def test_empty_matte(self):
        self.assertIsNone(ec.detect(self.sample()[0], Image.new("L", (220,220))))

    def test_closed_accessory_appended_not_replacement(self):
        box = ec.detect(*self.sample())
        self.assertIsNotNone(box)
        doc, chunk, faces, vertices, *_ = ec.fb.vb.parse_raw(fixture())
        cam = dict(worldToCamera=np.eye(3).tolist(), camera=[.52,.52,.5,.28])
        frame = ec.make_frames(box, cam, faces, vertices)
        self.assertTrue(frame.is_volume)
        self.assertEqual(frame.euler_number, -2)
        self.assertEqual(frame.body_count, 1)
        result = ec.add(doc, chunk, frame, [.05,.05,.05])
        n = struct.unpack_from("<I",result,12)[0]
        meta = json.loads(result[20:20+n])
        self.assertEqual(result[28+n:28+n+len(chunk)],chunk)
        self.assertEqual(len(meta["meshes"]),2)
        self.assertTrue(meta["nodes"][-1]["extras"]["inferred"])
        self.assertFalse(meta["nodes"][-1]["extras"]["rigged"])


if __name__ == "__main__":
    unittest.main()
