"""Portable seam tests; entirely synthetic and no licensed mesh required."""
import unittest

import numpy as np

from cheek_finish import finish, split_pairs


class TestCheeks(unittest.TestCase):
    def setUp(self):
        self.xyz = np.array([[0, 0, 0], [0, 0, 0], [0, 1, 0], [1, 0, 0],
                             [0, -1, 0], [-1, 0, 0]], dtype=float)
        self.faces = np.array([[0, 3, 2], [0, 4, 3], [1, 2, 5], [1, 5, 4]])
        self.mask = np.array([True, True, False, False, False, False])
        self.normals = np.tile([0., 0., 1.], (6, 1))
        self.normals[0, 0] = .085
        self.uv = np.zeros((6, 2))
        self.uv[0, 0] = .5
        self.joints = np.zeros((6, 4), dtype=int)
        self.weights = np.tile([1., 0., 0., 0.], (6, 1))
        self.motion = {'jawOpen': np.zeros_like(self.xyz), 'viseme_aa': np.zeros_like(self.xyz)}

    def pairs(self):
        return split_pairs(self.xyz, self.faces, self.normals, self.uv,
                           self.joints, self.weights, self.motion, self.mask).tolist()

    def test_only_distinct_uv_with_shared_neighbors(self):
        self.assertEqual(self.pairs(), [[0, 1]])
        self.faces = self.faces[:-1]
        self.assertEqual(self.pairs(), [])

    def test_do_not_join_separately_animated_banks(self):
        self.motion['viseme_aa'][1, 1] = 1e-6
        self.assertEqual(self.pairs(), [])
        self.motion['viseme_aa'][1, 1] = 0.
        self.weights[0] = [.5, .5, 0., 0.]
        self.assertEqual(self.pairs(), [])
        self.weights[0] = self.weights[1]
        self.joints[0, 0] = 1
        self.assertEqual(self.pairs(), [])

    def test_no_change_for_hard_edges_same_chart_or_triple_junction(self):
        self.normals[0, 0] = 1.
        self.assertEqual(self.pairs(), [])
        self.normals[0, 0] = .085
        self.uv[0] = self.uv[1]
        self.assertEqual(self.pairs(), [])
        self.uv[0, 0] = .5
        self.xyz[5] = self.xyz[1]
        self.assertEqual(self.pairs(), [])

    def test_input_must_match_exact_approved_model(self):
        with self.assertRaisesRegex(ValueError, 'licensed'):
            finish(b'not an approved input')


if __name__ == '__main__':
    unittest.main()
