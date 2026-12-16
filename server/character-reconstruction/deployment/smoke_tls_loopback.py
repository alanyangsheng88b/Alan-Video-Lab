"""Real native nginx/TLS + private ASGI tests; no container or learned inference.

Changes only container-specific address and mount paths in a temp copy of the
configuration. The fixture provider returns a deliberately synthetic triangle.
"""
from base64 import b64encode
import hashlib
from http.client import HTTPSConnection
import importlib.util
import json
from pathlib import Path
import socket
import ssl
import subprocess
import sys
import threading
import time
from dataclasses import replace

import uvicorn

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
import studio
import test_worker


def ephemeral_port():
    with socket.socket() as s:
        s.bind(("127.0.0.1",0))
        return s.getsockname()[1]


def main(nginx):
    if not __debug__:
        raise RuntimeError("Run this verification without Python optimization")
    h = test_worker.Tests()
    h.setUp()
    try:
        root = h.root
        code = importlib.util.spec_from_file_location("health", HERE/"check-health.py")
        health = importlib.util.module_from_spec(code)
        code.loader.exec_module(health)
        for name, value in (("index.html", "<html>Local test only</html>"),):
            (root/name).write_text(value)
        for name,_ in studio.FILES.values():
            if not (root/name).exists():
                (root/name).write_text("/* Local test only */")
        key, cert = root/"test.key", root/"test.crt"
        subprocess.run(["openssl","req","-x509","-newkey","rsa:2048","-nodes","-days","1",
                        "-subj","/CN=localhost","-addext","subjectAltName=DNS:localhost",
                        "-keyout",str(key),"-out",str(cert)],check=True,
                       stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
        tls_port,worker_port = ephemeral_port(),ephemeral_port()
        origin = f"https://localhost:{tls_port}"
        h.config.weights.write_text("ok")
        cfg = replace(h.config,digest=hashlib.sha256(b"ok").hexdigest())
        creds = b"alan:single-owner-local-fixture"
        app = studio.application(cfg, root, origin, hashlib.sha256(creds).hexdigest())
        tls = ssl.create_default_context(cafile=str(cert))
        def request(path, method="GET", *, auth=False, body=None, extra=None):
            conn = HTTPSConnection("localhost",tls_port,context=tls,timeout=3)
            headers = dict(extra or {})
            if auth:
                headers["Authorization"] = "Basic " + b64encode(creds).decode()
            try:
                conn.request(method,path,body=body,headers=headers)
                r = conn.getresponse()
                return r.status, r.read()
            finally:
                conn.close()
        config = (HERE/"nginx.conf").read_text().replace("/tmp/",f"{root}/")
        config = config.replace("/run/tls/tls.crt",str(cert)).replace("/run/tls/tls.key",str(key))
        config = config.replace("listen 8443",f"listen 127.0.0.1:{tls_port}")
        config = config.replace("worker:8080",f"127.0.0.1:{worker_port}")
        config_path = root/"nginx.conf"
        config_path.write_text(config)
        run = [nginx,"-e","stderr","-c",str(config_path)]
        subprocess.run(run+["-t"],check=True)
        server = uvicorn.Server(uvicorn.Config(
            app,host="127.0.0.1",port=worker_port,access_log=False,proxy_headers=False,log_level="error"
        ))
        thread = threading.Thread(target=server.run,daemon=True)
        thread.start()
        edge = None
        try:
            for _ in range(120):
                if server.started:
                    break
                time.sleep(.025)
            assert health.check(origin,worker_port), "backend health or wrong Host"
            edge = subprocess.Popen(run+["-g","daemon off;"])
            for _ in range(100):
                try:
                    assert request("/neural/")[0] == 401, "anonymous UI"
                    break
                except OSError:
                    time.sleep(.025)
            else:
                raise RuntimeError("TLS edge did not start")
            assert request("/v1/capabilities")[0] == 401, "anonymous capability"
            status, body = request("/v1/capabilities",auth=True)
            assert status == 200 and json.loads(body)["available"] is True
            assert request("/neural/",auth=True)[0] == 200, "private UI"
            upload = {"X-Alan-Consent":"process-v1","Content-Type":"image/png"}
            assert request("/v1/jobs","POST",auth=True,body=test_worker.image(),
                           extra=upload|{"Origin":"https://wrong.example"})[0] == 403
            status, body = request("/v1/jobs","POST",auth=True,body=test_worker.image(),
                                   extra=upload|{"Origin":origin})
            assert status == 202, body
            uri = "/v1/jobs/" + json.loads(body)["id"]
            for _ in range(25):
                time.sleep(.2)
                done = json.loads(request(uri,auth=True)[1])
                if done["status"] == "succeeded":
                    break
            else:
                raise RuntimeError("Synthetic fixture did not finish")
            assert request(uri+"/model.glb")[0] == 401
            status, body = request(uri+"/model.glb",auth=True)
            assert status == 200 and hashlib.sha256(body).hexdigest() == done["artifact"]["sha256"]
            assert request(uri, "DELETE", auth=True, extra={"Origin":origin})[0] == 204
            assert request(uri, auth=True)[0] == 404
            assert not list(h.config.root.glob("job-*"))
            print("Verified TLS, owner login, cross-origin denial, upload, receipt-hashed GLB, protected download and deletion.")
        finally:
            if edge:
                edge.terminate()
                edge.wait(timeout=5)
            server.should_exit = True
            thread.join(timeout=5)
            assert not thread.is_alive(), "temporary backend still running"
    finally:
        h.doCleanups()


if __name__ == "__main__":
    main(sys.argv[1])
