"""Real worker smoke test; never substitutes test geometry or contacts external hosts."""
import argparse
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
    parser = argparse.ArgumentParser()
    parser.add_argument("source",type=Path)
    parser.add_argument("output",type=Path)
    args = parser.parse_args()
    if args.output.exists():
        raise SystemExit("Output already exists")
    data = args.source.read_bytes()
    mime = mimetypes.guess_type(args.source.name)[0]
    with tempfile.TemporaryDirectory() as temp, socket.socket() as sock:
        sock.bind(("127.0.0.1",0))
        port = sock.getsockname()[1]
        tcp_fd = sock.fileno()
        root = Path(temp)
        token = secrets.token_hex(32)
        key = root / "key"
        key.write_text(token)
        key.chmod(0o600)
        jobroot = root / "jobs"
        env = {**os.environ, "ALAN_TOKEN_FILE":str(key),"ALAN_JOB_ROOT":str(jobroot)}
        auth = {"Authorization":"Bearer " + token}
        def req(method,path,body=None,h=auth):
            conn = http.client.HTTPConnection("127.0.0.1",port,timeout=45)
            try:
                conn.request(method,path,body,headers=h)
                r = conn.getresponse()
                payload = r.read()
                if r.status >= 300:
                    if r.status == 401 and not h:
                        return r.status
                    raise RuntimeError(f"HTTP {r.status}: {payload[:120]!r}")
                return (payload if r.getheader("Content-Type")=="model/gltf-binary" else
                        json.loads(payload) if payload else None)
            finally:
                conn.close()
        p = subprocess.Popen([sys.executable,"-m","uvicorn","worker:application",
                              "--factory","--workers","1","--fd",str(tcp_fd),
                              "--no-access-log","--no-proxy-headers", "--log-level","error"],
                             cwd=Path(__file__).resolve().parent, env=env,
                             pass_fds=(tcp_fd,))
        sock.close()
        t = time.monotonic()
        try:
            while time.monotonic()-t < 120:
                if p.poll() is not None:
                    raise SystemExit("Worker failed to launch")
                try:
                    cap = req("GET","/v1/capabilities")
                    break
                except ConnectionRefusedError:
                    time.sleep(.2)
            else:
                raise SystemExit("Worker startup timeout")
            print(json.dumps(cap),flush=True)
            assert req("GET","/v1/capabilities",h={}) == 401
            if not cap["available"]:
                raise SystemExit("TripoSR unavailable: check installed weights and --probe; no image submitted")
            warm = time.monotonic()
            job = req("POST","/v1/jobs?quality=standard",data,{**auth,"Content-Type":mime,
                                                           "X-Alan-Consent":"process-v1"})
            path = "/v1/jobs/" + job["id"]
            history = []
            while time.monotonic()-warm < 720:
                item = req("GET",path)
                stage = item["stage"]
                if not history or history[-1][0] != stage:
                    history.append([stage,round(time.monotonic()-warm,3)])
                    print(history[-1],flush=True)
                if item["status"] == "succeeded":
                    break
                if item["status"] == "failed":
                    raise SystemExit("Reconstruction failed: "+item["error"])
                time.sleep(.2)
            else:
                raise SystemExit("Job timed out")
            glb = req("GET",path+"/model.glb")
            assert req("GET",path+"/model.glb",h={})==401
            assert item["sourceSha256"] == hashlib.sha256(data).hexdigest()
            assert item["artifact"]["sha256"] == hashlib.sha256(glb).hexdigest()
            assert sorted(f.name for d in jobroot.glob("job-*") for f in d.rglob("*")) == ["model.glb"]
            req("DELETE",path)
            assert not list(jobroot.glob("job-*"))
            args.output.write_bytes(glb)
            assert inspect_glb(args.output) == item["artifact"]
            report = {"server":"local uvicorn single CPU process","startupSeconds":round(warm-t,3),
                      "totalSecondsAfterStartup":round(time.monotonic()-warm,3),
                      "stages":history, "provider":cap["provider"],"checkpointSha256":cap["checkpointSha256"],
                      "task":item, "inputDeletedAtSuccess":True,"unauthedDownloadDenied":True,
                      "resultDeletedOnRequest":True}
            args.output.with_suffix(".http.json").write_text(json.dumps(report,indent=2)+"\n")
            print(json.dumps(report),flush=True)
        finally:
            p.terminate()
            try:
                p.wait(timeout=15)
            except subprocess.TimeoutExpired:
                p.kill()
                p.wait()


if __name__ == "__main__":
    main()
