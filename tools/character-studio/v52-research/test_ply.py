import tempfile,unittest,struct
from pathlib import Path
from gaussian_viewer_ply import REQUIRED,convert
def fixture(meta=True):
 props=''.join(f'property float {p}\n' for p in REQUIRED)
 extra='element image_size 2\nproperty uint image_size\n' if meta else ''
 return (f'ply\nformat binary_little_endian 1.0\nelement vertex 2\n{props}{extra}end_header\n'.encode()
         +struct.pack('<28f',*([.1,.2,1.,0,0,0,1,-2,-2,-2,1,0,0,0]*2))
         +(struct.pack('<II',300,400) if meta else b''))
class TestPLY(unittest.TestCase):
 def test_conversion(self):
    with tempfile.TemporaryDirectory() as d:
     a,b=Path(d,'a.ply'),Path(d,'b.ply')
     a.write_bytes(fixture())
     r=convert(a,b,1,True,True)
     self.assertEqual(r['fixedWidthMetadataRemoved'],['image_size'])
     raw=struct.unpack('<14f',b.read_bytes().split(b'end_header\n')[1])
     self.assertAlmostEqual(raw[1],-.2);self.assertEqual(raw[2],-1)
     self.assertEqual(raw[10:14],(0,1,0,0))
     with self.assertRaises(FileExistsError):convert(a,b,1,True,True)
 def test_fail_closed(self):
    with tempfile.TemporaryDirectory() as d:
     a,b=Path(d,'a.ply'),Path(d,'b.ply')
     a.write_bytes(fixture())
     with self.assertRaisesRegex(ValueError,'explicit'):convert(a,b,1)
     a.write_bytes(fixture()[:-2])
     with self.assertRaisesRegex(ValueError,'size'):convert(a,b)
     self.assertFalse(b.exists())
