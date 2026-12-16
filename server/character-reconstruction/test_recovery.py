"""Loopback ASGI tests; the provider subprocess is a non-neural fixture."""
import hashlib
import unittest

import test_worker


class RecoveryTests(unittest.TestCase):
    def setUp(self):
        self.h = test_worker.Tests()
        self.h.setUp()
        self.addCleanup(self.h.doCleanups)
        self.results = self.h.root / 'retained'

    def start(self, c, *, opt_in=True):
        headers = self.h.upload | ({"X-Alan-Retention": "persist-completed-v1"} if opt_in else {})
        r = c.post("/v1/jobs?quality=standard", headers=headers, content=test_worker.image())
        self.assertEqual(r.status_code, 202, r.text)
        path = "/v1/jobs/" + r.json()["id"]
        return path, self.h.poll(c, path, ["succeeded"])

    def test_authenticated_roundtrip_and_purge_across_restarts(self):
        with self.h.client(result_root=self.results) as c:
            caps = c.get("/v1/capabilities", headers=self.h.auth).json()
            self.assertEqual(caps["completedJobRetention"], "persist-completed-v1")
            path, before = self.start(c)
        with self.h.client(result_root=self.results, digest="0"*64) as c:
            self.assertEqual(c.get(path).status_code, 401)
            self.assertEqual(c.get(path + "/model.glb").status_code, 401)
            result = c.get(path, headers=self.h.auth)
            self.assertEqual(result.status_code, 200)
            self.assertEqual(result.json(), before)
            artifact = c.get(path + "/model.glb", headers=self.h.auth)
            self.assertEqual(artifact.status_code, 200)
            self.assertEqual(hashlib.sha256(artifact.content).hexdigest(), before["artifact"]["sha256"])
            self.assertFalse(list(self.h.config.root.glob("job-*")))
            self.assertFalse(list(self.results.rglob("*.png")))
            self.assertEqual(c.delete(path, headers=self.h.auth).status_code, 204)
        with self.h.client(result_root=self.results) as c:
            self.assertEqual(c.get(path, headers=self.h.auth).status_code, 404)

    def test_default_and_client_without_consent_are_ephemeral(self):
        with self.h.client() as c:
            r = c.post("/v1/jobs", headers=self.h.upload | {"X-Alan-Retention":"persist-completed-v1"},
                       content=test_worker.image())
            self.assertEqual(r.status_code, 400)
            path, _ = self.start(c, opt_in=False)
        with self.h.client(result_root=self.results) as c:
            self.assertEqual(c.get(path, headers=self.h.auth).status_code, 404)
            path, _ = self.start(c, opt_in=False)
        with self.h.client(result_root=self.results) as c:
            self.assertEqual(c.get(path, headers=self.h.auth).status_code, 404)

    def test_untrusted_corrupted_expired_and_interrupted_results_do_not_restore(self):
        import time
        with self.h.client(result_root=self.results, ttl=2) as c:
            expired, _ = self.start(c)
        with self.h.client(result_root=self.results, ttl=60) as c:
            bad, _ = self.start(c)
            no_consent, _ = self.start(c, opt_in=False)
        root = self.h.config.root
        (self.results / ("job-" + bad.rsplit("/",1)[1]) / "model.glb").write_bytes(b"partial")
        interrupted = root / ("job-" + no_consent.rsplit("/",1)[1]) / "work"
        interrupted.mkdir(parents=True)
        (interrupted / "normalized.png").write_bytes(test_worker.image())
        time.sleep(2.1)
        with self.h.client(result_root=self.results) as c:
            for path in (expired, bad, no_consent):
                self.assertEqual(c.get(path, headers=self.h.auth).status_code, 404)
            self.assertFalse(list(root.glob("job-*")))
            self.assertFalse(list(self.results.glob("job-*")))

    def test_token_rotation_invalidates_saved_result(self):
        with self.h.client(result_root=self.results) as c:
            path, _ = self.start(c)
        with self.h.client(result_root=self.results, token="b"*64) as c:
            self.assertEqual(c.get(path, headers=self.h.auth).status_code, 401)
            self.assertEqual(c.get(path, headers={"Authorization": "Bearer "+"b"*64}).status_code, 404)

    def test_cancelled_opted_in_jobs_not_revived(self):
        with self.h.client("hang", result_root=self.results) as c:
            r = c.post("/v1/jobs", headers=self.h.upload | {"X-Alan-Retention":"persist-completed-v1"},
                       content=test_worker.image())
            self.assertEqual(r.status_code, 202)
            path = "/v1/jobs/" + r.json()["id"]
            self.h.poll(c, path, ["running"])
            self.assertEqual(c.delete(path, headers=self.h.auth).status_code, 204)
        with self.h.client(result_root=self.results) as c:
            self.assertEqual(c.get(path, headers=self.h.auth).status_code, 404)
            self.assertFalse(list(self.h.config.root.glob("job-*")))

    def test_corrupted_download_fails_closed_before_restart(self):
        with self.h.client(result_root=self.results) as c:
            path, result = self.start(c)
            (self.results / ("job-" + result["id"]) / "model.glb").write_bytes(b"tampered")
            response = c.get(path + "/model.glb", headers=self.h.auth)
            self.assertEqual(response.status_code, 409)
            self.assertEqual(response.json(), {"error":"invalid_result"})
