"""Numerical tests have no private inputs or GLB fixture dependency."""
import unittest
from pathlib import Path
import sys
sys.path.insert(0,str(Path(__file__).resolve().parent))
import numpy as np
from check_rank import measure


class RankTest(unittest.TestCase):
    def test_moving_identical_vector_on_separate_primitives_is_independent(self):
        xyz=np.array([[1.,0.,0.]])
        result=measure(['a','b'],[{'a':xyz},{'b':xyz}])
        self.assertEqual(result['rank'],2)

    def test_dependent_fields_are_rejected(self):
        a=np.array([[1.,0.,0.]])
        b=np.array([[0.,1.,0.]])
        for c in (a*0,a,a*2,a+b,-b):
            with self.assertRaises(ValueError):
                measure(['a','b','c'],[{'a':a,'b':b,'c':c}])


if __name__=='__main__':
    unittest.main()
