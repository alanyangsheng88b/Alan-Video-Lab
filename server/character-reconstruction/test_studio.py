"""Private deployment wrapper tests. The child below is a test fixture."""
import base64
import hashlib
from starlette.testclient import TestClient
import test_worker
from studio import FILES, application
import unittest

class StudioTests(unittest.TestCase):
    def setUp(self):
        w = test_worker.Tests()
        w.setUp()
        self.addCleanup(w.doCleanups)
        ui = w.root / "ui"
        ui.mkdir()
        for name,_ in FILES.values():
            (ui / name).write_text("test-only " + name)
        self.ui,self.w = ui,w
        self.cred = b"alan:unit-test-not-a-real-password"
        self.origin="https://studio.example"
        w.config.weights.write_text("ok")
        from dataclasses import replace
        w.config=replace(w.config,digest=hashlib.sha256(b"ok").hexdigest())
        self.auth={"Authorization":"Basic " + base64.b64encode(self.cred).decode()}
        self.make=lambda: application(w.config,ui,self.origin,hashlib.sha256(self.cred).hexdigest())

    def test_files_are_private(self):
        with TestClient(self.make(),base_url=self.origin) as c:
            for route in ("/neural/","/neural/preview-webgl.mjs","/v1/capabilities"):
                self.assertEqual(c.get(route).status_code,401)
                self.assertEqual(c.get(route,headers=self.w.auth).status_code,401)
            self.assertIn("index.html",c.get("/",headers=self.auth).text)
            self.assertEqual(c.get("/neural/worker.py",headers=self.auth).status_code,404)
            self.assertEqual(c.get("/v1/capabilities",headers=self.auth).json()["available"],True)
            self.assertEqual(c.get("/",headers={**self.auth,"Host":"other.example"}).status_code,400)

    def test_same_origin_lifecycle(self):
        with TestClient(self.make(),base_url=self.origin) as c:
            h={**self.auth, "Content-Type":"image/png", "X-Alan-Consent":"process-v1"}
            url="/v1/jobs?quality=standard"
            self.assertEqual(c.post(url,headers=h,content=test_worker.image()).status_code,403)
            self.assertEqual(c.post(url,headers={**h,"Origin":"https://other.example"},content=test_worker.image()).status_code,403)
            h["Origin"]=self.origin
            self.assertEqual(c.post(url,headers={**h,"Sec-Fetch-Site":"same-site"},content=test_worker.image()).status_code,403)
            r=c.post(url,headers=h,content=test_worker.image())
            self.assertEqual(r.status_code,202)
            p="/v1/jobs/"+r.json()["id"]
            self.assertEqual(c.get(p).status_code,401)
            self.assertEqual(c.delete(p,headers=self.auth).status_code,403)
            self.assertEqual(c.delete(p,headers=h).status_code,204)
            self.assertEqual(c.get(p,headers=self.auth).status_code,404)

    def test_fail_closed_on_missing_assets(self):
        (self.ui/"preview-webgl.mjs").unlink()
        with self.assertRaises(RuntimeError):
            self.make()
