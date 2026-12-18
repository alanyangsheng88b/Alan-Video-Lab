"""End-to-end real CPU harness, via private studio HTTPS on loopback only."""
from contextlib import closing
import argparse
from base64 import b64encode
from hashlib import sha256
from http.client import HTTPSConnection
import json
import mimetypes
import os
from pathlib import Path
import secrets
import socket
import ssl
import subprocess
import sys
import tempfile
import time

from assets import inspect_glb


def main():
    if not __debug__:
        raise RuntimeError("Run this verification without Python optimization")
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--ui", required=True, type=Path)
    p.add_argument("--output", required=True, type=Path)
    p.add_argument("images", nargs=3, type=Path, help="only approved non-private test fixtures")
    a = p.parse_args()
    cases = [(f.stem, f.read_bytes(), mimetypes.guess_type(f.name)[0]) for f in a.images]
    assert len({sha256(case[1]).hexdigest() for case in cases}) == 3
    assert all(case[2] == "image/png" for case in cases)
    a.output.mkdir(mode=0o700)
    results = []
    with tempfile.TemporaryDirectory(prefix="alan-tls-batch-") as folder:
        root = Path(folder)
        cert, tls_key = root / "test.crt", root / "test.key"
        subprocess.run(["openssl", "req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "1",
                        "-keyout", str(tls_key), "-out", str(cert), "-subj", "/CN=localhost",
                        "-addext", "subjectAltName=IP:127.0.0.1"], check=True,
                       stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        context = ssl.create_default_context(cafile=str(cert))
        basic = ("alan:" + secrets.token_urlsafe(48)).encode()
        key, owner = root / "worker-token", root / "owner-digest"
        key.write_text(secrets.token_hex(32))
        owner.write_text(sha256(basic).hexdigest())
        key.chmod(0o600)
        owner.chmod(0o600)
        jobs, retained = root / "jobs", root / "retained"
        default = {"Authorization": "Basic " + b64encode(basic).decode(), "Sec-Fetch-Site": "same-origin"}
        process = None
        port = None
        origin = None

        def req(method, path, headers=None, body=None):
            with closing(HTTPSConnection("127.0.0.1", port, context=context, timeout=30)) as c:
                h = default | {"Origin": origin} if headers is None else headers
                c.request(method, path, body, headers=h)
                r = c.getresponse()
                data = r.read()
                return r.status, json.loads(data) if data and r.getheader("Content-Type") == "application/json" else data

        def start():
            nonlocal process, port, origin
            with socket.socket() as s:
                s.bind(("127.0.0.1", 0))
                port, fd = s.getsockname()[1], s.fileno()
                origin = "https://127.0.0.1:" + str(port)
                env = {**os.environ, "ALAN_TOKEN_FILE": str(key), "ALAN_JOB_ROOT": str(jobs),
                       "ALAN_RESULT_ROOT": str(retained), "ALAN_PERSIST_RESULTS": "1",
                       "ALAN_STUDIO_OWNER_DIGEST_FILE": str(owner), "ALAN_STUDIO_UI":str(a.ui.resolve()),
                       "ALAN_STUDIO_ORIGIN":origin}
                process = subprocess.Popen([sys.executable,"-m","uvicorn","studio:application","--factory",
                              "--fd",str(fd),"--no-access-log","--no-proxy-headers","--log-level","warning",
                              "--ssl-keyfile",str(tls_key),"--ssl-certfile",str(cert)],
                              env=env, cwd=Path(__file__).resolve().parent, pass_fds=(fd,))
            t = time.monotonic()
            while time.monotonic() - t < 120:
                if process.poll() is not None:
                    raise RuntimeError("studio exited before readiness")
                try:
                    status, cap = req("GET", "/v1/capabilities")
                    assert status == 200 and cap["available"] and cap["provider"] == "TripoSR"
                    return cap
                except (ConnectionRefusedError, ConnectionResetError):
                    time.sleep(.25)
            raise TimeoutError("readiness")

        def stop():
            if process is not None and process.poll() is None:
                process.terminate()
                try:
                    process.wait(timeout=15)
                except subprocess.TimeoutExpired:
                    process.kill()
                    process.wait()
                    raise RuntimeError("expected graceful stop") from None
                assert process.returncode in (0, -15)

        try:
            cap = start()
            assert req("GET", "/neural/", {})[0] == 401
            assert req("GET", "/neural/")[0] == 200
            assert req("GET", "/neural/worker-client.mjs")[0] == 200
            assert req("POST", "/v1/jobs", default | {"Origin":"https://unauthorized.invalid"})[0] == 403
            assert req("POST", "/v1/jobs?quality=high", default | {"Origin":origin,
                       "Content-Type":"image/png", "X-Alan-Consent":"process-v1"}, cases[0][1])[0] in (400, 422, 503)
            task_states = []
            for name, image, mime in cases:
                t = time.monotonic()
                h = default | {"Origin":origin, "X-Alan-Consent":"process-v1",
                               "X-Alan-Retention":"persist-completed-v1", "Content-Type":mime}
                status, queued = req("POST", "/v1/jobs?quality=standard", h, image)
                assert status == 202 and queued["sourceSha256"] == sha256(image).hexdigest()
                path = "/v1/jobs/" + queued["id"]
                stages = []
                while time.monotonic()-t < 620:
                    status, job = req("GET", path)
                    assert status == 200 and job["status"] != "failed", job.get("error")
                    if not stages or stages[-1] != job["stage"]:
                        stages.append(job["stage"])
                    if job["status"] == "succeeded":
                        break
                    time.sleep(.3)
                else:
                    raise TimeoutError("generation")
                duration = round(time.monotonic()-t,3)
                status, b = req("GET", path+"/model.glb")
                assert status == 200 and sha256(b).hexdigest() == job["artifact"]["sha256"]
                f = a.output/(name+".glb")
                f.write_bytes(b)
                assert inspect_glb(f) == job["artifact"]
                assert not any(p.suffix in (".png",".jpg",".webp") for p in root.rglob("*"))
                task_states.append((path, job, b))
                case = {"case":name,"inputSha256":sha256(image).hexdigest(),"seconds":duration,
                        "stages":stages,"model":job["artifact"],"workerMetrics":job.get("metrics",{})}
                print(json.dumps(case),flush=True)
                results.append(case)
            assert len({r["model"]["sha256"] for r in results}) == 3
            stop()
            start()
            for path, job, b in task_states:
                assert req("GET",path, {})[0] == 401
                assert req("GET",path) == (200,job)
                assert req("GET",path+"/model.glb") == (200,b)
                assert req("DELETE",path)[0] == 204
                assert req("GET",path)[0] == 404
            stop()
            start()
            for path,_,_ in task_states:
                assert req("GET",path)[0] == 404
            assert not list(retained.glob("job-*"))
            output = {"transport":"TLS loopback, certificate verified, single-owner real Studio gateway",
                      "provider":cap["provider"],"checkpointSha256":cap["checkpointSha256"],"cases":results,
                      "restartRestoresExactGLBs":True,"deletionSurvivesRestart":True,
                      "anonymousReadDenied":True,"crossOriginWriteDenied":True,"unavailableHighQualityDenied":True,
                      "originalImagesAbsentAtSuccess":True,"alwaysOnOrPublicServiceVerified":False}
            (a.output/"report.json").write_text(json.dumps(output,indent=2)+"\n")
        finally:
            stop()

if __name__ == "__main__":
    main()
