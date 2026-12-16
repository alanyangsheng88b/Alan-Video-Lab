"""Offline contract tests only. Fixtures are NOT inference, cost or GPU evidence."""
from copy import deepcopy
from types import SimpleNamespace as NS
import unittest
from unittest.mock import Mock, patch

import triposr_ab as ab


class Audit(unittest.TestCase):
    def setUp(self):
        self.p = ab.adapter()
        self.artifact = {"sha256": "a"*64, "bytes": 4096, "triangles": 12}
        self.cpu = dict(schema=ab.SCHEMA, baseCommit=ab.BASE,
                        pilotSha256=ab.sha(ab.Path(ab.__file__)),
                        providerSha256=ab.PINS[ab.BIN / "triposr_cpu.py"],
                        sourceCommit=self.p.SOURCE, checkpoint=self.p.WEIGHT_SHA,
                        weightRevision=self.p.REVISION, rigged=False, sharedLatent=False,
                        inputSha256="b"*64, preparedRgbSha256="c"*64,
                        imageConditioning="input-alpha", encoderSize=512,
                        precision="float32", threads=3, torchVersion="2.8.0+cpu",
                        device="cpu", provider=ab.PROVIDERS["cpu"], hardware=None,
                        grid=96, textureSize=512, quality="standard",
                        densityThreshold=25, foregroundRatio=.85,
                        queries={"color": 4000, "density_act": 96**3}, coverageTexels=4000,
                        glbSha256="a"*64, faces=12, bytes=4096,
                        seconds=dict(imageTotal=4, neuralForward=1, densityAndMesh=1,
                                     uvAndNeuralBake=1))
        self.gpu = deepcopy(self.cpu)
        self.gpu.update(device="cuda", provider=ab.PROVIDERS["cuda"],
                        torchVersion="2.8.0+cu128",
                        hardware=dict(matmulVerified=True, visibleDevices=1,
                                      cudaBuild="12.8", peakAllocatedBytes=2,
                                      peakReservedBytes=3, totalBytes=4))

    def test_source_pin_mismatch(self):
        with patch.object(ab, "sha", return_value="0"*64), self.assertRaisesRegex(ValueError, "pin"):
            ab.adapter()

    def test_reject_unavailable_wrong_backend_or_device_count(self):
        for cuda, hip, available, count in [(None,None,False,0), ("12.8","6.0",True,1),
                                             ("12.8",None,False,0), ("12.8",None,True,2)]:
            torch = NS(version=NS(cuda=cuda, hip=hip),
                       cuda=NS(is_available=lambda:available, device_count=lambda:count))
            with self.subTest(cuda=cuda,hip=hip,count=count), self.assertRaises(ValueError):
                ab.cuda_probe(torch)

    def test_matching_does_not_issue_quality_or_billing_claims(self):
        for mode, r in [("cpu", self.cpu), ("cuda", self.gpu)]:
            ab.check(r, mode, self.p, self.artifact)
        result = ab.match(self.cpu, self.gpu)
        self.assertIsNone(result["visualAcceptance"])
        self.assertIsNone(result["billing"])

    def test_reject_cpu_as_gpu_and_malformed_gpu(self):
        with self.assertRaises(ValueError):
            ab.check(self.cpu, "cuda", self.p, self.artifact)
        for field, value in [("cudaBuild",None), ("visibleDevices",2), ("matmulVerified",False),
                             ("peakReservedBytes",8), ("peakAllocatedBytes",0)]:
            case = deepcopy(self.gpu)
            case["hardware"][field] = value
            with self.subTest(field=field), self.assertRaises(ValueError):
                ab.check(case, "cuda", self.p, self.artifact)

    def test_reject_mismatched_inputs_settings_or_model(self):
        for field, wrong in [("inputSha256", "d"*64), ("preparedRgbSha256", "e"*64),
                             ("precision","float16"), ("threads",4), ("grid",144),
                             ("textureSize",1024), ("foregroundRatio",.70),
                             ("torchVersion","2.7.0+cu128")]:
            with self.subTest(field=field), self.assertRaises(ValueError):
                ab.match(self.cpu, dict(self.gpu, **{field:wrong}))
        for field, wrong in [("checkpoint","0"*64), ("sourceCommit","0"*40),
                             ("coverageTexels",0), ("glbSha256","b"*64), ("faces",13),
                             ("sharedLatent", True), ("rigged",True)]:
            with self.subTest(field=field), self.assertRaises(ValueError):
                ab.check(dict(self.cpu, **{field:wrong}), "cpu", self.p, self.artifact)

    def test_nonfinite_timing(self):
        for t in (0, -1, float("nan"), float("inf"), True):
            self.cpu["seconds"]["imageTotal"] = t
            with self.subTest(t=t), self.assertRaises(ValueError):
                ab.check(self.cpu, "cpu", self.p, self.artifact)

    def test_bridge_routes_forward_occupancy_and_color(self):
        model, device, torch = Mock(), NS(type="cuda"), Mock()
        model.return_value = NS(device=device)
        field = ab.PinnedField(model, device, torch)
        image = NS(tobytes=lambda:b"fixture")
        code = field([image], device="cpu")
        model.assert_called_once_with([image], device=str(device))
        torch.cuda.synchronize.assert_called_once_with(0)
        for ndim, key in [(4, "density_act"), (2, "color")]:
            value = Mock(device=device, dtype=torch.float32)
            model.renderer.query_triplane.return_value = {key:value}
            points = Mock(ndim=ndim)
            points.numel.return_value = 30
            out = field.renderer.query_triplane(model.decoder, points, code)
            points.to.assert_called_once_with(device)
            self.assertIs(out[key], value.cpu.return_value)
            self.assertEqual(field.counts[key], 10)
            value.device = "cpu"
            with self.assertRaisesRegex(ValueError, "device"):
                field.query(model.decoder, points, code)


if __name__ == "__main__":
    unittest.main()
