from pathlib import Path
from tempfile import TemporaryDirectory
import hashlib
import struct
import unittest
from trellis_ascii_to_binary import FIELDS, convert

def rows(records, n=None):
    return "\n".join(["ply", "format ascii 1.0", f"element vertex {len(records) if n is None else n}",
                      *("property float "+f for f in FIELDS), "end_header", *records, ""]).encode()

BASE = "0.2 0.3 -1.1 0 -0.0 0 +1.00554e-1 -0.23761378 0.2 0.8 -2 -2.1 -2.2 1 0 0 0"

class Test(unittest.TestCase):
    def check(self,data,ok=True,profile="desktop"):
        with TemporaryDirectory() as d:
            src, dst = Path(d)/"a.ply", Path(d)/"b.ply"
            src.write_bytes(data)
            if not ok:
                with self.assertRaises((ValueError,FileExistsError)): convert(src,dst,profile)
                self.assertFalse(dst.exists())
                self.assertEqual(list(Path(d).glob(".alan-trellis-*")),[])
                return
            r=convert(src,dst,profile)
            self.assertEqual(src.read_bytes(),data)
            self.assertEqual(hashlib.sha256(data).hexdigest(),r["source_sha256"])
            result=dst.read_bytes()
            self.assertEqual(hashlib.sha256(result).hexdigest(),r["output_sha256"])
            self.assertEqual(result.split(b"end_header\n")[1],struct.pack("<17f",*[float(w) for w in BASE.split()])*r["source_records"])
            self.assertEqual(r["source_records"],r["output_records"])
            with self.assertRaises(FileExistsError): convert(src,dst,profile)
    def test_preserves_record_order_and_encoding(self): self.check(rows([BASE,BASE]))
    def test_invalid_last_row_fail_closed(self):
        for replacement in ["NaN","Inf","1e999","1_0", "1e123"]:
            self.check(rows([BASE,BASE.replace("-1.1",replacement)]),False)
    def test_incomplete_and_extra_records(self):
        self.check(rows([BASE],2),False)
        self.check(rows([BASE,BASE],1),False)
        self.check(rows([BASE])[:-1],False)
    def test_invalid_orientation(self): self.check(rows([BASE[:-7]+"0 0 0 0"]),False)
    def test_non_exact_schema(self):
        for payload in [rows([BASE]).replace(b"float nx",b"double nx"),rows([BASE]).replace(b"end_header",b"element face 1\nend_header"),rows([BASE]).replace(b"float nx",b"float foo")]:
            self.check(payload, False)
    def test_caps(self):
        self.check(rows([],700001),False,"mobile")
        self.check(rows([],2000001),False)
        self.check(rows([BASE+"0"*1100]),False)
if __name__=="__main__": unittest.main()
