"""Offline topology and health-barrier contracts; does not deploy containers."""
import importlib.util
import threading
import unittest
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path

import yaml

HERE = Path(__file__).resolve().parent
SPEC = importlib.util.spec_from_file_location("check_health", HERE/"check-health.py")
HEALTH = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(HEALTH)


class TopologyTests(unittest.TestCase):
    def setUp(self):
        self.compose = yaml.safe_load((HERE/"compose.yml").read_text())
        self.worker = self.compose["services"]["worker"]
        self.tls = self.compose["services"]["tls"]
        self.nginx = (HERE/"nginx.conf").read_text()

    def test_only_tls_has_loopback_ingress_worker_is_egress_isolated(self):
        self.assertNotIn("ports", self.worker)
        self.assertNotIn("network_mode", self.worker)
        self.assertEqual(self.worker["networks"], ["compute"])
        self.assertIs(self.compose["networks"]["compute"]["internal"], True)
        self.assertEqual(set(self.tls["networks"]), {"edge", "compute"})
        port, = self.tls["ports"]
        self.assertEqual(port["target"], 8443)
        self.assertEqual(port["host_ip"], "${ALAN_HTTPS_BIND:-127.0.0.1}")
        self.assertIn("listen 8443 ssl default_server;", self.nginx)
        self.assertEqual(self.nginx.count("listen "), 1)
        self.assertIn("ssl_protocols TLSv1.2 TLSv1.3;", self.nginx)

    def test_origin_authorizer_and_no_buffering_are_preserved(self):
        self.assertIn("studio:application", self.worker["command"])
        self.assertIn("--no-access-log", self.worker["command"])
        self.assertIn("--no-proxy-headers", self.worker["command"])
        self.assertIn("proxy_set_header Host $http_host;", self.nginx)
        self.assertNotIn("proxy_set_header Origin", self.nginx)
        self.assertNotIn("proxy_set_header Authorization", self.nginx)
        self.assertNotIn("Access-Control-Allow-Origin", self.nginx)
        for directive in ("client_max_body_size 10m", "proxy_http_version 1.1",
                          "proxy_request_buffering off", "proxy_buffering off",
                          "proxy_cache off", "proxy_next_upstream off", "access_log off"):
            self.assertIn(directive + ";", self.nginx)

    def test_only_opt_in_mount_is_writable_and_mounted_separately(self):
        for service in (self.worker, self.tls):
            self.assertIs(service["read_only"], True)
            self.assertNotEqual(service["user"], "0:0")
            self.assertEqual(service["cap_drop"], ["ALL"])
            self.assertIn("no-new-privileges:true", service["security_opt"])
            self.assertEqual(service["mem_limit"], service["memswap_limit"])
            self.assertTrue(all(v["read_only"] and not v["bind"]["create_host_path"]
                                for v in service["volumes"]))
        self.assertEqual(self.worker["environment"]["ALAN_PERSIST_RESULTS"], "0")
        self.assertEqual(self.worker["environment"]["ALAN_JOB_ROOT"], "/tmp/alan-jobs")
        override = yaml.safe_load((HERE/"compose.results.yml").read_text())["services"]["worker"]
        self.assertEqual(override["environment"]["ALAN_PERSIST_RESULTS"], "1")
        self.assertEqual(override["environment"]["ALAN_RESULT_ROOT"], "/retained-results")
        self.assertEqual(override["volumes"][0]["target"], "/retained-results")
        self.assertNotIn("ALAN_JOB_ROOT", override["environment"])


class HealthTests(unittest.TestCase):
    def test_requires_exact_unauthenticated_response_without_secret(self):
        seen = {}
        class Replica(BaseHTTPRequestHandler):
            code = 401
            cache = "private, no-store"
            challenge = 'Basic realm="Alan private studio", charset="UTF-8"'
            def do_GET(self):
                seen.update(path=self.path, host=self.headers["Host"], auth=self.headers["Authorization"])
                self.send_response(self.code)
                self.send_header("Cache-Control", self.cache)
                self.send_header("WWW-Authenticate", self.challenge)
                self.end_headers()
                self.wfile.write(b'{"error":"unauthorized"}')
            def log_message(self, *args):
                pass

        server = HTTPServer(("127.0.0.1",0), Replica)
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            origin = "https://studio.example:8443"
            self.assertTrue(HEALTH.check(origin, server.server_port))
            self.assertEqual(seen, {"path":"/v1/capabilities","host":"studio.example:8443","auth":None})
            self.assertFalse(HEALTH.check("http://studio.example:8443", server.server_port))
            Replica.code = 200
            self.assertFalse(HEALTH.check(origin, server.server_port))
            Replica.code = 401
            Replica.cache = "max-age=9"
            self.assertFalse(HEALTH.check(origin, server.server_port))
        finally:
            server.shutdown()
            server.server_close()
            thread.join(timeout=2)


if __name__ == "__main__":
    unittest.main()
