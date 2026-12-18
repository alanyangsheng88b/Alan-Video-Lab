"""Offline cage and input-gate tests, no model downloads or private assets."""
from pathlib import Path
import runpy
import types
import unittest

import numpy as np

mod = runpy.run_path(str(Path(__file__).with_name('infer-hands.py')))


class HandChecks(unittest.TestCase):
    def test_connected_manifold_palm_and_distinct_digits(self):
        for side, mirror in [('Right', 1), ('Left', -1)]:
            prefix = side+'Hand'
            names = [prefix]+[prefix+d+str(i) for d in mod['DIGITS'] for i in range(1, 5)]
            rig = types.SimpleNamespace(ids=dict(zip(names, range(len(names)))), axes={}, j={})
            points, faces, cuff = mod['palm'](rig, prefix, np.zeros(3), np.diag([1, mirror, 1]), .026, .091)
            edges = np.vstack([faces[:, :2], faces[:, 1:], faces[:, [2, 0]]])
            pairs, counts = np.unique(np.sort(edges, axis=1), axis=0, return_counts=True)
            self.assertEqual(len(set(map(tuple, edges))), len(edges))
            self.assertEqual(set(map(tuple, pairs[counts == 1])),
                             {tuple(sorted(edge)) for edge in mod['ring'](cuff)})
            self.assertEqual(int(counts.max()), 2)
            self.assertEqual(len(points)-len(pairs)+len(faces), 1)
            self.assertTrue(np.allclose(points[:, 3:].sum(1), 1))
            self.assertTrue(np.isfinite(points).all())
            self.assertEqual(len(rig.axes), 15)
            for key, axis in rig.axes.items():
                self.assertGreater(np.count_nonzero(points[:, rig.ids[key]+3] > .8), 1)
                self.assertAlmostEqual(np.linalg.norm(axis), 1)
            graph = [set() for _ in points]
            for i, j in edges:
                graph[i].add(j)
                graph[j].add(i)
            stack, visited = [0], set()
            while stack:
                i = stack.pop()
                if i not in visited:
                    visited.add(i)
                    stack.extend(graph[i]-visited)
            self.assertEqual(len(visited), len(points))

    def test_reject_wrong_digest(self):
        with self.assertRaisesRegex(ValueError, 'hash mismatch'):
            mod['Asset'](Path(__file__), '0'*64)

    def test_refuse_degenerate_axes(self):
        with self.assertRaisesRegex(ValueError, 'degenerate local'):
            mod['unit'](np.zeros(3))
        with self.assertRaisesRegex(ValueError, 'degenerate local'):
            mod['unit'](np.array([0., np.nan, 0.]))


if __name__ == '__main__':
    unittest.main()
