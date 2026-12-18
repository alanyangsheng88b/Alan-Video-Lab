"""Portable synthetic checks; no Alan asset required. Run with Python + NumPy."""
import unittest

import numpy as np

from sculpt_contours import boundaries, contours, crosses, ring_count, transfer


def oval(nx, ny, center, radii):
    """Closed synthetic oval, with a duplicated UV meridian."""
    v = [[0., 1., 0.]]
    f = []
    for y in range(1, ny):
        polar = np.pi*y/ny
        for x in range(nx+1):
            a = 2*np.pi*x/nx
            v.append([np.cos(a)*np.sin(polar), np.cos(polar), np.sin(a)*np.sin(polar)])
        i = 1+(y-1)*(nx+1)
        for x in range(nx):
            k = i+x
            if y == 1:
                f.append([0, k+1, k])
            else:
                q = k-(nx+1)
                f.extend([[q, q+1, k], [k, q+1, k+1]])
    for x in range(nx):
        f.append([i+x, i+x+1, len(v)])
    v.append([0., -1., 0.])
    return np.asarray(v)*radii+center, np.asarray(f)


class TestContourTransfer(unittest.TestCase):
    def test_open_chain_and_branch_rejected(self):
        points = np.array([[0.,0,0],[1.,0,0],[1.,1,0],[0.,1,0]])
        ring = [[0,1],[1,2],[2,3],[3,0]]
        self.assertEqual(ring_count(points, np.asarray(ring)), 1)
        for broken in [ring[:3], ring+[[0,2]]]:
            with self.assertRaisesRegex(ValueError,'branched'):
                ring_count(points, np.asarray(broken))

    def test_welded_oval_keeps_chart_boundary_and_per_point_fields(self):
        a,f = oval(39,35,[0.,0.,0.],[.16,.19,.18])
        b,t = oval(18,17,[0.,.01,.18],[.019,.035,.027])
        points = np.vstack([a,b])
        faces = np.vstack([f,t+len(a)])
        skin = np.arange(len(points))<len(a)
        plain = np.zeros_like(points)
        motion = {'viseme_aa':plain, 'jawOpen':plain}
        rest,curved,shift,_,out,parent,history,report = contours(
            points,faces.copy(),skin,~skin,motion)
        self.assertEqual(set(report),{'mandible','malar','nasal','temple'})
        for item in report.values():
            self.assertGreaterEqual(item['loops'],3)
        self.assertGreater(len(out),len(faces))
        self.assertGreater(np.linalg.norm(shift,axis=1).max(),.001)
        self.assertGreater(np.linalg.norm(curved-rest,axis=1).max(),.0001)
        self.assertEqual(set(boundaries(curved+shift,out)),{2})
        # A linear synthetic target is expected to remain exactly affine on
        # both sides of the UV meridian. No new unweighted or inverted face.
        target = points*[2.,3.,4.] + [.1,.2,.3]
        np.testing.assert_allclose(transfer(target,history), rest*[2.,3.,4.]+[.1,.2,.3],atol=1e-12)
        self.assertTrue((np.sum(crosses(points,faces)[parent]*crosses(rest,out),axis=1)>0).all())


if __name__=='__main__':
    unittest.main()
