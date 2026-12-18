import unittest
import numpy as np
from align_landmarks import align
P=np.array([[0.,0,0],[1,0,0],[0,1,0],[0,0,1],[.4,.3,.6]])
R=np.array([[0,-1.,0],[1,0,0],[0,0,1]])
class TestAlign(unittest.TestCase):
 def test_exact(self):
    q=2.4*(P@R.T)+[3,-2,1]
    r=align(P,q,1e-6)
    np.testing.assert_allclose(np.asarray(r['sourceToTargetColumnMatrix'])[:3,:3],2.4*R,atol=1e-9)
    self.assertLess(r['rms'],1e-10)
 def test_reject_ambiguous(self):
    with self.assertRaisesRegex(ValueError,'coplanar'):align(P[:3].tolist()+[[.4,.3,0]],P[:3].tolist()+[[.4,.3,0]],.001)
    with self.assertRaisesRegex(ValueError,'reflection'):align(P,P*[-1,1,1],.001)
    wrong=P.copy();wrong[-1]+=[.4,.2,.3]
    with self.assertRaisesRegex(ValueError,'residual'):align(P,wrong,.01)
