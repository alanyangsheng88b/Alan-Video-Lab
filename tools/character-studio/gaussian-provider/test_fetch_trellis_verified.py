from tempfile import TemporaryDirectory
import hashlib
import io
from pathlib import Path
import time
import unittest
from fetch_trellis_verified import get_file, get_plan, safe_url, PLAN

class Response(io.BytesIO):
    headers={}
    def geturl(self): return 'https://cdn-lfs.hf.co/test'
class Opener:
    def __init__(self,data): self.data=data; self.calls=0
    def open(self,req,timeout): self.calls+=1; return Response(self.data)

class Test(unittest.TestCase):
    def test_plan(self):
        requests=list(get_plan())
        self.assertEqual(len(requests),10)
        self.assertEqual(sum(w['bytes'] or 0 for w in requests),PLAN["reviewed_weights_bytes"])
        for r in requests:
            self.assertIn(r["revision"],r["url"])
            self.assertEqual(safe_url(r["url"]),r["url"])
    def test_redirect_allowlist(self):
        for url in ['http://huggingface.co/a','https://evil.com','https://evil.com/huggingface.co','https://huggingface.co.evil.com','https://u:p@huggingface.co','https://huggingface.co:80']:
            with self.assertRaises(ValueError): safe_url(url)
    def test_exact_cache_and_no_clobber(self):
        with TemporaryDirectory() as d:
            path=Path(d)/"tensor"
            data=b"fixed binary"
            entry={"url":"https://huggingface.co/fixed","bytes":len(data),"sha256":hashlib.sha256(data).hexdigest()}
            within=lambda: time.monotonic()+3
            bad=Opener(data[:-1]+b"?")
            with self.assertRaises(ValueError): get_file(path,entry,bad,within())
            self.assertEqual(list(Path(d).iterdir()),[])
            good=Opener(data)
            self.assertEqual(get_file(path,entry,good,within()),("verified_download",len(data)))
            self.assertEqual(get_file(path,entry,good,within()),("cache_hit",len(data)))
            self.assertEqual(good.calls,1)
            path.write_bytes(b"corrupt")
            with self.assertRaises(ValueError): get_file(path,entry,good,within())
            self.assertEqual(path.read_bytes(),b"corrupt")
if __name__=="__main__": unittest.main()
