"""Offline CPU invariants; no model, network, user images or GPU required."""
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

import numpy as np
from PIL import Image

import fit_visible_geometry as g
import triposr_cpu as p


class TestSampling(unittest.TestCase):
    def setUp(self):
        tmp=TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root=Path(tmp.name)
        self.src=self.root/'input.png'
        self.out=self.root/'result.glb'

    def test_native_matte_alignment_and_legacy_return(self):
        rgba=Image.new('RGBA',(112,96))
        rgba.paste((44,35,25,255),(10,9,94,58))
        rgba.putpixel((45,32),(127,0,0,110))
        rgba.save(self.src)
        legacy,kind=p.prepare(self.src)
        canvas,method,alpha=p.prepare(self.src,with_alpha=True)
        self.assertEqual((kind,method),('input-alpha','input-alpha'))
        self.assertEqual(canvas.tobytes(),legacy.tobytes())
        self.assertEqual(alpha.size,canvas.size)
        self.assertEqual(canvas.width,round(84/.85))
        xo,yo=(canvas.width-84)//2,(canvas.height-49)//2
        self.assertEqual(alpha.getbbox(),(xo,yo,xo+84,yo+49))
        self.assertEqual(canvas.getpixel((0,0)),(127,127,127))
        self.assertEqual(alpha.getpixel((xo+35,yo+23)),110)

    def test_flat_background_keeps_enclosed_patch(self):
        rgb=Image.new('RGB',(112,96),'white')
        rgb.paste((32,11,82),(10,9,94,58))
        rgb.paste('white',(14,15,30,22))
        rgb.save(self.src)
        canvas,method,alpha=p.prepare(self.src,with_alpha=True,occupancy=.75)
        self.assertEqual(method,'border-connected-flat-background')
        self.assertEqual(canvas.width,112)
        self.assertEqual(alpha.getextrema(),(0,255))
        self.assertEqual(np.count_nonzero(alpha),84*49)

    def test_invalid_controls_fail_before_inference(self):
        for kw in [dict(grid=97),dict(grid=1024),dict(texture_size=8192),
                   dict(threshold=float('nan')),dict(threshold=80),
                   dict(occupancy=1),dict(occupancy=.1)]:
            with self.subTest(kw=kw),self.assertRaises(ValueError):
                p.run(None,self.src,self.out,'standard',**kw)
        self.assertFalse(self.out.exists())

    def test_reject_reused_latent_after_photo_or_crop_change(self):
        self.src.write_bytes(b'A')
        latent={'occupancy':.85,'sha256':p.digest(self.src)}
        with self.assertRaisesRegex(ValueError,'Scene code'):
            p.run(None,self.src,self.out,'standard',prepared=latent,occupancy=.8)
        self.src.write_bytes(b'B')
        with self.assertRaisesRegex(ValueError,'Scene code'):
            p.run(None,self.src,self.out,'standard',prepared=latent)

    def test_nonmatching_raw_rejected(self):
        self.src.write_bytes(b'A')
        raw=self.root/'test.glb'
        raw.write_bytes(b'one')
        proof=self.root/'test.json'
        proof.write_text(json.dumps({'provider':'TripoSR-CPU','inputSha256':p.digest(self.src),
                                     'glbSha256':p.digest(raw)}))
        self.src.write_bytes(b'B')
        with self.assertRaisesRegex(ValueError,'matching'):
            g.correct(self.src,raw,proof,self.out)
        self.src.write_bytes(b'A')
        raw.write_bytes(b'two')
        with self.assertRaisesRegex(ValueError,'matching'):
            g.correct(self.src,raw,proof,self.out)
        self.assertFalse(self.out.exists())

    def test_seams_and_triangle_guards(self):
        v=np.array([[0,0,0],[1,0,0],[0,1,0],[0,0,0],[0,1,0],[0,0,1]],np.float32)
        f=np.array([[0,1,2],[3,4,5]])
        n=g.weld_normals(v,v,f)
        np.testing.assert_array_equal(n[0],n[3])
        np.testing.assert_array_equal(n[2],n[4])
        np.testing.assert_allclose(np.linalg.norm(n,axis=1),1,atol=1.e-6)
        self.assertTrue(g.valid_step(v,v,f))
        for w in (v*[-1,1,1],v*2,v*0,np.full_like(v,np.nan)):
            self.assertFalse(g.valid_step(v,w,f))

    def test_real_silhouette_update_depth_and_fail_closed(self):
        a=np.arange(64)*2*np.pi/64
        v=np.vstack(([0.,0.,.01],np.column_stack([.32*np.cos(a),.36*np.sin(a),.02*np.cos(a)]))).astype(np.float32)
        f=np.array([[0,i+1,(i+1)%len(a)+1] for i in range(len(a))])
        camera=[1.,1.,.5,.5]
        goal=v.copy()
        goal[:,0]*=1.035
        mask=np.isfinite(g.zbuffer(goal,f,camera,192))
        v1,scores=g.fit_shape(v,f,camera,mask,192)
        self.assertGreater(scores[-1],scores[0])
        np.testing.assert_array_equal(v1[:,2],v[:,2])
        self.assertTrue(g.valid_step(v,v1,f))
        self.assertLessEqual(float(np.linalg.norm(v1-v,axis=1).max()),.03*np.ptp(v[:,1]))
        with self.assertRaisesRegex(ValueError,'Poor initial'):
            g.fit_shape(v,f,camera,~mask,192)


if __name__=="__main__":
    unittest.main()
