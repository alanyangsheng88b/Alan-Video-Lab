"""Synthetic graph tests; no inference, rig-export or animation quality claims."""
import unittest
import numpy as np

from regional_skin import arm_fences, surface_distance, constrained_diffuse


def graph(points):
    adj = [set() for _ in points]
    for i in range(len(points)-1):
        adj[i].add(i+1)
        adj[i+1].add(i)
    return adj


class LocalSkinTests(unittest.TestCase):
    def test_close_wrist_does_not_tug_hip(self):
        # A bent arm approaches the body in Euclidean space but remains separate.
        names = ['Hips','Spine','Spine2','LeftShoulder','LeftArm','LeftForeArm',
                 'LeftHand','LeftHandMiddle4','RightShoulder','RightArm','RightForeArm',
                 'RightHand','RightHandMiddle4']
        frame = np.array([[0,0],[0,.12],[0,.24],[.07,.24],[.12,.24],[.19,.12],
                          [.06,.045],[.035,.028],[-.07,.24],[-.12,.24],[-.19,.12],
                          [-.20,.01],[-.205,-.02]])
        joints = dict(zip(names, np.c_[frame,np.zeros(len(frame))]))
        # Connected torso→shoulder→elbow→hand surface; mirrored branch included.
        chains = [[0,1,2],[2,3,4,5,6,7],[2,8,9,10,11,12]]
        xyz = [joints['Spine2']]
        edges = []
        for chain in chains:
            if chain[0] != 2:
                chain = list(reversed(chain))
            previous = 0
            for a,b in zip(chain,chain[1:]):
                for t in np.linspace(.1,1.,10):
                    edges.append((previous,len(xyz)))
                    previous = len(xyz)
                    xyz.append(joints[names[a]]*(1-t)+joints[names[b]]*t)
        xyz = np.asarray(xyz)
        adj = [set() for _ in xyz]
        for a,b in edges:
            adj[a].add(b)
            adj[b].add(a)
        fence, stats = arm_fences(xyz,adj,joints,1.,names)
        self.assertTrue((fence[:21,4:7]==0).all())
        self.assertTrue((fence[61:71,0:4]==0).all())
        self.assertTrue((fence[65:71,4:6]==0).all())
        self.assertTrue((fence[65:71,6]==1).all())
        self.assertTrue((fence[25:71,9:12]==0).all())
        self.assertGreater(stats['Left']['armOnly'],8)
        # Finger tips in the transfer skeleton must not acquire dummy weights.
        weights = np.ones_like(fence)
        weights[:,[7,12]] = 0
        blend = constrained_diffuse(weights,adj,fence)
        np.testing.assert_allclose(blend.sum(1),1)
        self.assertTrue((blend[fence==0]==0).all())
        self.assertTrue((blend[:,[7,12]]==0).all())

    def test_folded_surface_does_not_shortcut(self):
        points = np.array([[0.,0],[1,0],[1,1],[0,1],[0,.03],[.01,.03]])
        self.assertAlmostEqual(surface_distance(points,graph(points),[0])[-1],3.98)

    def test_fails_closed(self):
        with self.assertRaises(ValueError):
            constrained_diffuse(np.eye(2),[{1},{0}],np.zeros((2,2)))
        with self.assertRaises(ValueError):
            surface_distance(np.eye(2),[{1},{0}],[])


if __name__=='__main__':
    unittest.main()
