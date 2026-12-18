from tempfile import TemporaryDirectory
from pathlib import Path
from types import SimpleNamespace
import hashlib
import struct
import unittest
import numpy as np
from trellis_gaussian_to_binary import save_gaussians

def fake():
    return SimpleNamespace(xyz_normalized=np.ones((2,3)),xyz=np.array([[1,2,3],[4,5,6]]),
      features_dc=np.array([[[.1,.2,.3]],[[.4,.5,.6]]]),scaling=np.full((2,3),.02),
      rotation=np.array([[1,0,0,0],[0,0,0,1]]),opacity_raw=np.array([[1],[2]]),opacity_bias=.1)
class Test(unittest.TestCase):
    def test_rotation_and_data_order(self):
        with TemporaryDirectory() as d:
            p=Path(d)/"data.ply"
            r=save_gaussians(fake(),p)
            bits=p.read_bytes()
            self.assertEqual(hashlib.sha256(bits).hexdigest(),r["output_sha256"])
            values=np.array(list(struct.iter_unpack("<17f",bits.split(b"end_header\n")[1])))
            np.testing.assert_equal(values[:,:3],[[1,-3,2],[4,-6,5]])
            np.testing.assert_allclose(values[:,6:9],[[.1,.2,.3],[.4,.5,.6]],atol=1e-6)
            np.testing.assert_allclose(values[:,13:],np.sqrt(.5)*np.array([[1,1,0,0],[0,0,-1,1]]),rtol=1e-6,atol=1e-6)
            self.assertEqual(r["output_records"],2)
            self.assertEqual(r["suggested_axis"],"y-")
    def test_caps_and_as_non_mutating(self):
        with TemporaryDirectory() as d:
            p=Path(d)/"data.ply"
            with self.assertRaises(ValueError): save_gaussians(fake(),p,max_output_bytes=1)
            self.assertFalse(p.exists())
            g=fake();g.rotation[1]=0
            with self.assertRaises(ValueError): save_gaussians(g,p)
            self.assertFalse(p.exists())
            r=save_gaussians(fake(),p,transform=False)
            self.assertEqual(r["suggested_axis"],"z+")
            with self.assertRaises(FileExistsError): save_gaussians(fake(),p)
if __name__=="__main__":unittest.main()
