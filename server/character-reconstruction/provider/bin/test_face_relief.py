"""Contract tests only; actual frontal/side review is required for every result."""
import unittest
import tempfile
from pathlib import Path

import numpy as np
from PIL import Image

import face_relief as fr


def edge_set(v, f):
    _, ids = np.unique(v, axis=0, return_inverse=True)
    tri = ids.ravel()[f]
    edges = tri[:,[0,1,1,2,2,0]].reshape(-1,2)
    return set(map(tuple, edges.tolist()))


class FaceReliefTest(unittest.TestCase):
    def test_manual_anchors_and_failure(self):
        im = Image.new('RGB', (128,128), (100,100,100))
        matte = Image.new('L',(128,128), 255)
        with self.assertRaises(ValueError):
            fr.anchors(im,matte)
        pair = [[.42,.19],[.58,.19]]
        eyes, offsets, mode = fr.anchors(im,matte,[*pair,[.5,.27],[.5,.34]])
        np.testing.assert_allclose(offsets,[[0,.5],[0,.9375]])
        self.assertIn('manual',mode)
        for bad in [[*pair[::-1],[.5,.27],[.5,.34]], [*pair,[.5,.27],[.5,.13]],
                    [*pair,[.5,.27],[.5,np.nan]]]:
            with self.assertRaises(ValueError):
                fr.anchors(im,matte,bad)

    def test_uv_seams_remain_weldable(self):
        v = np.array([[-.1,0,0],[.1,0,0],[.6,.7,.1],[-.8,.5,.2]],'<f4')
        original = np.array([[0,1,2],[1,0,3],[2,1,3],[0,2,3]],'<u4')
        v = v[original].reshape(-1,3)
        f = np.arange(12,dtype='<u4').reshape(-1,3)
        uv = np.arange(24,dtype='<f4').reshape(-1,2)/24
        new, tex, faces = fr.refine(v,uv,f,lambda a:a)
        self.assertGreater(len(new),len(v))
        np.testing.assert_array_equal(new[:len(v)],v)
        np.testing.assert_array_equal(tex[:len(v)],uv)
        edges=edge_set(new,faces)
        self.assertEqual(len(edges),3*len(faces))
        self.assertTrue(all((b,a) in edges for a,b in edges))
        self.assertTrue((np.linalg.norm(fr.geom.triangle_normals(new,faces),axis=1)>0).all())

    def test_unrelated_source_rejected(self):
        with tempfile.TemporaryDirectory() as tmp:
            receipt=Path(tmp)/'wrong.json'
            receipt.write_text('{}')
            with self.assertRaisesRegex(ValueError,'matching'):
                fr.reconstruct(None,None,receipt,Path(tmp)/'out.glb')

    def test_local_deformation_and_back_preservation(self):
        # A synthetic slab only verifies depth and UV contracts, never identity.
        grid=np.linspace(-.38,.38,24)
        x,y=np.meshgrid(grid,grid)
        v=np.column_stack([x.ravel(),y.ravel(),np.ones(x.size)]).astype('<f4')
        v=np.vstack((v,v-[0.,0.,1.])).astype('<f4')
        f=[]
        for start in [0,x.size]:
            for i in range(23):
                for j in range(23):
                    a=start+i*24+j
                    f.extend([(a,a+1,a+25),(a,a+25,a+24)])
        f=np.array(f,dtype='<u4')
        uv=v[:,:2]+.5
        view=dict(camera=[1.,1.,.5,.5],worldToCamera=np.eye(3))
        eyes=np.array([[.42,.5],[.58,.5]])
        mouth=np.array([[.05,.5],[.03,.91]])
        result=fr.sculpt(v,f,uv,view,eyes,mouth)
        new,tris,tex,norm,stats=result
        np.testing.assert_array_equal(tex[:len(v)],uv)
        np.testing.assert_array_equal(new[x.size:len(v)],v[x.size:])
        np.testing.assert_allclose(np.linalg.norm(norm,axis=1),1.,rtol=1.e-6)
        self.assertGreater(new[:,2].max()-1,.012)
        self.assertLess(stats['maxProjectionShiftNormalized'],.01)
        # Explicit depth controls change the same slab, not the image bytes.
        second=fr.sculpt(v,f,uv,view,eyes,mouth,style='chibi')
        self.assertGreater(np.max(np.abs(second[0]-new)),.003)


if __name__=='__main__':
    unittest.main()
