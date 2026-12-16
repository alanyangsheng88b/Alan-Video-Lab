"""Transport tests. Fake child emits only a test triangle; no neural claims."""
import hashlib
import io
import json
import secrets
import struct
import sys
import tempfile
import time
import unittest
from dataclasses import replace
from pathlib import Path

from PIL import Image
from starlette.testclient import TestClient
from worker import Config, application, PAIR_MIME, PAIR_CONSENT

def image(color="teal"):
    out = io.BytesIO()
    Image.new("RGBA", (40, 60), color).save(out, "PNG")
    return out.getvalue()

def fixture_mesh(uri=False):
    def pad(b, c=b"\0"):
        return b + c * (-len(b) % 4)
    pixels = image()
    buf = pad(bytes(60) + pixels)
    doc = {"asset":{"version":"2.0"}, "buffers":[{"byteLength":len(buf)}],
           "bufferViews":[{"buffer":0,"byteOffset":x,"byteLength":n} for x,n in ((0,36),(36,24),(60,len(pixels)))],
           "accessors":[{"bufferView":i, "count":3, "type":kind,"componentType":5126}
                        for i,kind in enumerate(("VEC3","VEC2"))],
           "images":[{"bufferView":2,"mimeType":"image/png"}],
           "textures":[{"source":0}],
           "materials":[{"pbrMetallicRoughness":{"baseColorTexture":{"index":0}}}],
           "meshes":[{"primitives":[{"attributes":{"POSITION":0,"TEXCOORD_0":1},"material":0}]}]}
    if uri:
        doc["images"][0]["uri"] = "external.png"
    head = pad(json.dumps(doc).encode(), b" ")
    return struct.pack("<4sIII4s", b"glTF", 2, len(head)+len(buf)+28, len(head), b"JSON") + head + struct.pack("<I4s",len(buf),b"BIN\0") + buf

class Tests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.script = self.root / "test_only.py"
        self.script.write_text("""
import os, sys, time
from pathlib import Path
if '--probe' in sys.argv:
    import hashlib, json
    print(json.dumps(dict(stage='ready', params=1,
        sha256=hashlib.sha256(Path(os.environ['ALAN_TRIPOSR_WEIGHTS']).read_bytes()).hexdigest())))
    sys.exit(0)
assert 'ALAN_TOKEN' not in os.environ
assert Path(sys.argv[sys.argv.index('--input')+1]).read_bytes().startswith(b'\\x89PNG')
print('{"stage":"inference"}', flush=True)
mode = Path(os.environ['ALAN_TRIPOSR_WEIGHTS']).read_text()
if mode == 'hang': time.sleep(20)
if mode == 'bad': raise RuntimeError('PRIVATE!')
import json,hashlib
def file(k):
    return Path(sys.argv[sys.argv.index('--'+k)+1])
def sha(p):
    return hashlib.sha256(p.read_bytes()).hexdigest()
file('output').write_bytes(Path(__file__).with_suffix('.glb').read_bytes())
file('receipt').write_text(json.dumps(dict(provider="TripoSR-CPU",quality=sys.argv[sys.argv.index("--quality")+1],rigged=False,faces=1,
    checkpoint=sha(Path(os.environ['ALAN_TRIPOSR_WEIGHTS'])),inputSha256=sha(file('input')),
    glbSha256='wrong' if mode=="mismatch" else sha(file('output')))))
""")
        self.script.with_suffix(".glb").write_bytes(fixture_mesh())
        token = secrets.token_hex(32)
        self.auth = {"Authorization":"Bearer "+token}
        self.upload = {**self.auth, "Content-Type":"image/png", "X-Alan-Consent":"process-v1"}
        self.config = Config(token=token, root=self.root/"jobs", provider=self.script, python=Path(sys.executable), weights=self.root/"weight")
    def client(self, mode="ok", **kw):
        self.config.weights.write_text(mode)
        kw.setdefault("digest", hashlib.sha256(mode.encode()).hexdigest())
        return TestClient(application(replace(self.config, **kw)), base_url="http://localhost")
    def submit(self,c):
        r=c.post("/v1/jobs?quality=standard", headers=self.upload, content=image())
        self.assertEqual(r.status_code, 202, r.text)
        return "/v1/jobs/"+r.json()["id"]
    def poll(self,c,path,states):
        for _ in range(150):
            r=c.get(path,headers=self.auth).json()
            if r["status"] in states:
                return r
            time.sleep(.04)
        self.fail("timeout: "+repr(r))
    def test_fail_closed(self):
        with self.client(digest="0"*64) as c:
            self.assertEqual(c.get("/v1/capabilities").status_code,401)
            self.assertFalse(c.get("/v1/capabilities",headers=self.auth).json()["available"])
            self.assertEqual(c.post("/v1/jobs",headers=self.upload,content=image()).status_code,503)
    def test_projection_flag_without_projector_does_not_advertise_it(self):
        with self.client(source_preview=True) as c:
            self.assertEqual(c.get("/v1/capabilities",headers=self.auth).json()["qualities"],["standard"])
            self.assertEqual(c.post("/v1/jobs?quality=source-preview",headers=self.upload,content=image()).status_code,400)
            self.assertEqual(c.post("/v1/jobs?quality=standard&quality=standard",headers=self.upload,content=image()).status_code,400)

    def test_paired_upload_contract(self):
        # This helper is deliberately transport-only, not learned projection.
        self.script.with_name("fidelity_bake.py").write_text("""
import sys, json, hashlib, os
from pathlib import Path
if '--help' in sys.argv: raise SystemExit(0)
def path(k): return Path(sys.argv[sys.argv.index(k)+1])
def sha(p): return hashlib.sha256(p.read_bytes()).hexdigest()
out=path('--output')
out.write_bytes(path('--raw').read_bytes())
views=[{'yawDegrees':0,'inputSha256':sha(path('--input'))}]
if '--view' in sys.argv:
    n=sys.argv.index('--view')
    views.append({'yawDegrees':int(sys.argv[n+1]),'inputSha256':sha(Path(sys.argv[n+2]))})
if Path(os.environ['ALAN_TRIPOSR_WEIGHTS']).read_text()=='bad-view':
    views.pop()
out.with_suffix('.json').write_text(json.dumps(dict(inputSha256=sha(path('--input')),
    rawGLB=sha(path('--raw')),glbSha256=sha(out),geometryAndUVUnchanged=True,textureSize=2048,views=views)))
""")
        front,back=image("red"),image("teal")
        h={**self.auth,"Content-Type":PAIR_MIME,"X-Alan-Consent":PAIR_CONSENT,
           "X-Alan-Front-Bytes":str(len(front)),"X-Alan-Front-Type":"image/png",
           "X-Alan-View-Type":"image/png","X-Alan-View-Yaw":"-180"}
        url="/v1/jobs?quality=source-preview"
        with self.client(source_preview=True,paired_views=False) as c:
            self.assertIsNone(c.get("/v1/capabilities",headers=self.auth).json()["pairedViews"])
            self.assertEqual(c.post(url,headers=h,content=front+back).status_code,400)
        with self.client(source_preview=True,paired_views=True) as c:
            self.assertIn(-180,c.get("/v1/capabilities",headers=self.auth).json()["pairedViews"]["yaws"])
            for updates in ({"X-Alan-Consent":"process-v1"},{"X-Alan-View-Yaw":"20"},
                            {"X-Alan-Front-Bytes":str(len(front+back))}):
                self.assertEqual(c.post(url,headers={**h,**updates},content=front+back).status_code,400)
            self.assertEqual(c.post(url,headers=h,content=front+front).json()["error"],"duplicate_view")
            r=c.post(url,headers=h,content=front+back)
            self.assertEqual(r.status_code,202,r.text)
            task="/v1/jobs/"+r.json()["id"]
            result=self.poll(c,task,["succeeded","failed"])
            self.assertEqual(result["status"],"succeeded",result)
            self.assertEqual(result["viewSourceSha256"],hashlib.sha256(back).hexdigest())
            self.assertEqual(result["metrics"]["visibleViewCount"],2)
            self.assertFalse(list(self.config.root.rglob("*.png")))
            self.assertEqual(c.delete(task,headers=self.auth).status_code,204)
        with self.client("hang",source_preview=True,paired_views=True) as c:
            r=c.post(url,headers=h,content=front+back)
            task="/v1/jobs/"+r.json()["id"]
            self.poll(c,task,["running"])
            self.assertEqual(c.delete(task,headers=self.auth).status_code,204)
            self.assertEqual(c.get(task,headers=self.auth).status_code,404)
            self.assertFalse(list(self.config.root.rglob("*.png")))
        with self.client("bad-view",source_preview=True,paired_views=True) as c:
            r=c.post(url,headers=h,content=front+back)
            task="/v1/jobs/"+r.json()["id"]
            self.assertEqual(self.poll(c,task,["failed","succeeded"])["error"],"reference_projection_failed")
            self.assertFalse(list(self.config.root.rglob("*.png")))
            self.assertFalse(list(self.config.root.rglob("*.glb")))

    def test_input_contract(self):
        with self.client() as c:
            self.assertEqual(c.post("/v1/jobs",headers=self.auth,content=image()).status_code,400)
            self.assertEqual(c.post("/v1/jobs?quality=invalid",headers=self.upload,content=image()).status_code,400)
            self.assertEqual(c.post("/v1/jobs",headers=self.upload,content=b"bad").status_code,422)
            self.assertEqual(c.post("/v1/jobs",headers={**self.upload,"Content-Type":"image/jpeg"},content=image()).status_code,422)
            self.assertEqual(c.post("/v1/jobs",headers={**self.upload,"Sec-Fetch-Site":"cross-site"},content=image()).status_code,403)
            self.assertEqual(c.post("/v1/jobs",headers=self.upload,content=image((0,0,0,0))).status_code,422)
            self.assertFalse(list(self.config.root.rglob("*.png")))
    def test_real_http_lifecycle_fake_child(self):
        with self.client() as c:
            path=self.submit(c)
            r=self.poll(c,path,["succeeded","failed"])
            self.assertEqual(r["status"],"succeeded",r)
            self.assertEqual(r["sourceSha256"], hashlib.sha256(image()).hexdigest())
            self.assertFalse(list(self.config.root.rglob("*.png")))
            url=path+"/model.glb"
            self.assertEqual(c.get(url).status_code,401)
            model=c.get(url, headers=self.auth)
            self.assertEqual(model.content,fixture_mesh())
            self.assertIn("no-store",model.headers["Cache-Control"])
            self.assertEqual(c.delete(path,headers=self.auth).status_code,204)
            self.assertEqual(c.get(url,headers=self.auth).status_code,404)
    def test_queue_capacity_and_cancellation(self):
        with self.client("hang",capacity=2) as c:
            a=self.submit(c)
            self.poll(c,a,["running"])
            b=self.submit(c)
            self.assertEqual(c.post("/v1/jobs",headers=self.upload,content=image()).status_code,429)
            for path in [b,a]:
                self.assertEqual(c.delete(path,headers=self.auth).status_code,204)
                self.assertEqual(c.get(path,headers=self.auth).status_code,404)
            self.assertFalse(list(self.config.root.rglob("*.png")))
    def test_nonzero_and_expiry(self):
        with self.client("bad",ttl=1) as c:
            path=self.submit(c)
            r=self.poll(c,path,["failed"])
            self.assertNotIn("PRIVATE",json.dumps(r))
            self.assertFalse(list(self.config.root.rglob("*.png")))
            self.assertFalse(list(self.config.root.rglob("*.glb")))
            time.sleep(1.1)
            self.assertEqual(c.get(path,headers=self.auth).status_code,404)
    def test_external_uris_rejected(self):
        self.script.with_suffix(".glb").write_bytes(fixture_mesh(True))
        with self.client() as c:
            path=self.submit(c)
            r=self.poll(c,path,["failed"])
            self.assertEqual(r["error"],"invalid_result")
            self.assertFalse(list(self.config.root.rglob("*.glb")))
    def test_mismatched_receipt(self):
        with self.client("mismatch") as c:
            path=self.submit(c)
            r=self.poll(c,path,["failed"])
            self.assertEqual(r["error"],"invalid_result")
            self.assertFalse(list(self.config.root.rglob("*.glb")))
    def test_timeout(self):
        with self.client("hang",seconds=1) as c:
            path=self.submit(c)
            r=self.poll(c,path,["failed"])
            self.assertEqual(r["error"],"timeout")
            self.assertFalse(list(self.config.root.rglob("*.png")))
