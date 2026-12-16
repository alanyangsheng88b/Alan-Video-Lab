"""V4 transport and safety tests. No neural inference, payment or remote calls."""
import hashlib
import json
import unittest

import test_worker
from test_worker import image


class ProviderContract(unittest.TestCase):
    def setUp(self):
        self.h = test_worker.Tests()
        self.h.setUp()
        self.addCleanup(self.h.doCleanups)

    def caps(self, client):
        response = client.get("/v1/capabilities", headers=self.h.auth)
        self.assertEqual(response.status_code, 200)
        self.assertIn("no-store", response.headers["Cache-Control"])
        self.assertNotIn(str(self.h.root), response.text)
        self.assertNotIn(self.h.config.token, response.text)
        caps = response.json()
        self.assertEqual(caps["registry"]["version"], 4)
        self.assertEqual(caps["registry"]["profiles"]["cpu"]["available"], caps["available"])
        return caps

    def test_probe_and_pinned_weight_both_required(self):
        def ready(params, digest):
            event = json.dumps({"stage": "ready", "params": params, "sha256": digest})
            return f"print({event!r})"
        pin = hashlib.sha256(b"ok").hexdigest()
        for probe in ("", ready(1, "incorrect"), ready(0, pin), ready(True, pin),
                      ready(1, pin) + "; raise SystemExit(1)"):
            with self.subTest(probe=probe):
                self.h.script.write_text(probe)
                with self.h.client() as c:
                    self.assertFalse(self.caps(c)["available"])
                    self.assertEqual(c.post("/v1/jobs", headers=self.h.upload, content=image()).status_code, 503)
                    self.assertFalse(list(self.h.config.root.glob("job-*")))

    def test_remote_and_unreleased_profiles_have_no_fallback(self):
        with self.h.client() as c:
            profiles = self.caps(c)["registry"]["profiles"]
            self.assertEqual(profiles["cpu"]["provider"], "triposr-cpu")
            self.assertTrue(profiles["cpu"]["available"])
            for name in ("high", "ultra"):
                self.assertFalse(profiles[name]["available"])
                self.assertTrue(profiles[name]["reason"])
            for query in ("quality=high", "quality=ultra", "provider=openi",
                          "quality=standard&provider=openi", "profile=gpu", "quality=standard&quality=high"):
                r = c.post("/v1/jobs?" + query, headers=self.h.upload, content=image())
                self.assertEqual(r.status_code, 400)
                self.assertEqual(r.json()["error"], "unsupported_settings")
            self.assertFalse(list(self.h.config.root.glob("job-*")))

    def test_removed_runtime_disables_dispatch_not_download(self):
        with self.h.client() as c:
            path = self.h.submit(c)
            result = self.h.poll(c, path, ["succeeded"])
            self.assertEqual(result["provider"], "triposr-cpu")
            self.assertEqual(result["checkpointSha256"], hashlib.sha256(b"ok").hexdigest())
            # Even a same-size replacement must invalidate the startup check.
            replaced = self.h.root / "replacement"
            replaced.write_bytes(b"xx")
            replaced.replace(self.h.config.weights)
            self.assertFalse(self.caps(c)["available"])
            self.assertEqual(c.post("/v1/jobs", headers=self.h.upload, content=image()).status_code, 503)
            asset = c.get(path + "/model.glb", headers=self.h.auth)
            self.assertEqual(hashlib.sha256(asset.content).hexdigest(), result["artifact"]["sha256"])
            self.assertEqual(c.delete(path, headers=self.h.auth).status_code, 204)

    def test_job_rechecks_provider_after_waiting_for_capacity(self):
        with self.h.client("hang", capacity=2) as c:
            first = self.h.submit(c)
            self.h.poll(c, first, ["running"])
            waiting = self.h.submit(c)
            queue = self.caps(c)["registry"]["queue"]
            self.assertEqual((queue["running"], queue["queued"], queue["freeSlots"]), (1, 1, 0))
            self.h.script.unlink()
            self.assertEqual(c.delete(first, headers=self.h.auth).status_code, 204)
            self.assertEqual(self.h.poll(c, waiting, ["failed"])["error"], "provider_unavailable")
            self.assertFalse(list(self.h.config.root.rglob("*.png")))
            self.assertEqual(self.caps(c)["registry"]["queue"]["freeSlots"], 2)
