"""Opt-in CPU integration test: genuine provider, disposable auth, loopback only."""
import argparse
from contextlib import closing
import hashlib
import http.client
import json
import mimetypes
import os
from pathlib import Path
import secrets
import socket
import subprocess
import sys
import tempfile
import time

from assets import inspect_glb


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("image", type=Path, help="approved synthetic or consented test image")
    parser.add_argument("output", type=Path, help="new local GLB path retained after test cleanup")
    args = parser.parse_args()
    evidence = args.output.with_suffix(".restart.json")
    if args.output.exists() or evidence.exists():
        parser.error("refusing to overwrite an existing artifact")
    source = args.image.read_bytes()
    sha = lambda data: hashlib.sha256(data).hexdigest()
    result = {}
    with tempfile.TemporaryDirectory(prefix="alan-restart-") as temp:
        root = Path(temp)
        key = root / "token"
        key.write_text(secrets.token_hex(32))
        key.chmod(0o600)
        jobs, retained = root / "jobs", root / "retained"
        env = {**os.environ, "ALAN_TOKEN_FILE": str(key), "ALAN_JOB_ROOT": str(jobs),
               "ALAN_RESULT_ROOT": str(retained), "ALAN_PERSIST_RESULTS": "1"}
        auth = {"Authorization": "Bearer " + key.read_text()}
        proc = None
        port = None
        def req(method, path, headers=auth, body=None):
            with closing(http.client.HTTPConnection("127.0.0.1", port, timeout=20)) as c:
                c.request(method, path, body, headers=headers)
                r = c.getresponse()
                data = r.read()
                return r.status, json.loads(data) if data and r.getheader("Content-Type") == "application/json" else data
        def stop():
            if proc is None or proc.poll() is not None:
                return
            proc.terminate()
            try:
                proc.wait(timeout=15)
            except subprocess.TimeoutExpired:
                proc.kill()
                proc.wait()
                raise RuntimeError("worker did not gracefully stop") from None
            if proc.returncode not in (0, -15):
                raise RuntimeError("worker stop returned an unexpected code")
        def start():
            nonlocal proc, port
            with socket.socket() as sock:
                sock.bind(("127.0.0.1", 0))
                port, fd = sock.getsockname()[1], sock.fileno()
                proc = subprocess.Popen([sys.executable, "-m", "uvicorn", "worker:application",
                      "--factory", "--workers", "1", "--fd", str(fd), "--no-access-log",
                      "--no-proxy-headers", "--log-level", "error"], env=env,
                     cwd=Path(__file__).resolve().parent, pass_fds=(fd,))
            start_at = time.monotonic()
            while time.monotonic() - start_at < 120:
                if proc.poll() is not None:
                    raise RuntimeError("worker exited before readiness")
                try:
                    status, cap = req("GET", "/v1/capabilities")
                    assert status == 200 and cap["available"]
                    assert cap["provider"] == "TripoSR"
                    assert cap["completedJobRetention"] == "persist-completed-v1"
                    return cap, round(time.monotonic() - start_at, 3)
                except (ConnectionRefusedError, ConnectionResetError):
                    time.sleep(.2)
            raise TimeoutError("worker readiness")
        try:
            cap, result["firstReadinessSeconds"] = start()
            submit = time.monotonic()
            status, job = req("POST", "/v1/jobs?quality=standard", auth | {
                "Content-Type": mimetypes.guess_type(args.image.name)[0],
                "X-Alan-Consent": "process-v1", "X-Alan-Retention": "persist-completed-v1"
            }, source)
            assert status == 202 and job["sourceSha256"] == sha(source)
            task = "/v1/jobs/" + job["id"]
            while time.monotonic() - submit < 630:
                status, job = req("GET", task)
                assert status == 200 and job["status"] != "failed", job.get("error")
                if job["status"] == "succeeded":
                    break
                time.sleep(.25)
            else:
                raise TimeoutError("inference")
            result["generateSeconds"] = round(time.monotonic() - submit, 3)
            status, before = req("GET", task + "/model.glb")
            assert status == 200 and sha(before) == job["artifact"]["sha256"]
            assert job["retention"] == "persist-completed-v1"
            assert not any(p.suffix.lower() in (".png", ".jpg", ".webp") for p in root.rglob("*"))
            stop()
            _, result["restartReadinessSeconds"] = start()
            assert req("GET", task + "/model.glb", {})[0] == 401
            assert req("GET", task) == (200, job)
            assert req("GET", task + "/model.glb") == (200, before)
            assert req("DELETE", task)[0] == 204
            assert req("GET", task)[0] == 404
            assert not list(root.rglob("model.glb"))
            _, result["postDeletionRestartReadinessSeconds"] = start_after_stop(stop, start)
            assert req("GET", task)[0] == 404
            temp_model = root / "verify.glb"
            temp_model.write_bytes(before)
            assert inspect_glb(temp_model) == job["artifact"]
            result.update({"provider": cap["provider"], "checkpointSha256": cap["checkpointSha256"],
                           "inputSha256": sha(source), "artifact": job["artifact"],
                           "sameGlbAfterRestart": True, "anonymousDeniedAfterRestart": True,
                           "sourceAbsentAtSuccess": True, "deletedAcrossRestart": True})
            with args.output.open("xb") as f:
                f.write(before)
            with evidence.open("x") as f:
                json.dump(result, f, indent=2)
                f.write("\n")
        finally:
            stop()
    print(json.dumps(result, indent=2))


def start_after_stop(stop, start):
    stop()
    return start()


if __name__ == "__main__":
    main()
