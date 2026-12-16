"""Single-operator, ephemeral TripoSR job queue for a trusted Linux backend."""
import asyncio
import contextlib
import dataclasses
import fcntl
import hashlib
import hmac
import json
import os
from pathlib import Path
import re
import secrets
import shutil
import signal
import sys
import time

from starlette.applications import Starlette
from starlette.requests import ClientDisconnect
from starlette.responses import JSONResponse, Response
from starlette.routing import Route

from providers import Registry
import result_store
from assets import MAX_BYTES, MAX_PIXELS, MIMES, inspect_glb, normalize, sha256

CHECKPOINT = "429e2c6b22a0923967459de24d67f05962b235f79cde6b032aa7ed2ffcd970ee"
STAGES = ("segmentation", "inference", "meshing", "texture", "export", "reference_texture")
JOB = re.compile(r"job-[0-9a-f]{32}")
MAX_RESIDENT = 8
PAIR_MIME = "application/vnd.alan.capture-pair.v1"
PAIR_CONSENT = "process-pair-v1"
PAIR_YAWS = (-180, -90, 90)
PAIR_HEADERS = ("x-alan-front-bytes", "x-alan-front-type", "x-alan-view-type", "x-alan-view-yaw")



@dataclasses.dataclass(frozen=True)
class Config:
    token: str = dataclasses.field(repr=False)
    root: Path
    provider: Path
    python: Path
    weights: Path
    digest: str = CHECKPOINT
    ttl: int = 3600
    capacity: int = 3
    seconds: int = 600
    source_preview: bool = False
    paired_views: bool = False
    result_root: Path | None = None

    @classmethod
    def load(cls):
        key = Path(os.environ["ALAN_TOKEN_FILE"]).read_text().strip()
        return cls(key, Path(os.getenv("ALAN_JOB_ROOT","/tmp/alan-reconstruction-v3")),
                   Path(os.environ["ALAN_PROVIDER"]), Path(os.environ["ALAN_PROVIDER_PYTHON"]),
                   Path(os.environ["ALAN_TRIPOSR_WEIGHTS"]),
                   source_preview=os.getenv("ALAN_V31_SOURCE_PREVIEW") == "1",
                   paired_views=os.getenv("ALAN_V32_PAIRED_VIEWS") == "1",
                   result_root=Path(os.environ["ALAN_RESULT_ROOT"])
                   if os.getenv("ALAN_PERSIST_RESULTS") == "1" else None)


def error(code, status):
    return JSONResponse({"error": code}, status)


def child_env(cfg, base):
    return {"PATH": os.defpath, "HOME": str(base), "TMPDIR":str(base), "PYTHONDONTWRITEBYTECODE":"1",
            "ALAN_TRIPOSR_WEIGHTS":str(cfg.weights), "ALAN_CHILD_SECONDS":str(cfg.seconds), "ALAN_WORKER_PID":str(os.getpid()),
            "CUDA_VISIBLE_DEVICES":"", "HF_HUB_OFFLINE":"1", "TRANSFORMERS_OFFLINE":"1",
            "OMP_NUM_THREADS":"4", "MKL_NUM_THREADS":"4", "OPENBLAS_NUM_THREADS":"1"}


async def child(cfg, base, args, status=None, *, provider=None, probe=False):
    """No shell, forwarded secrets, raw log retention, fake timer or implicit fallback."""
    command = [sys.executable, str(Path(__file__).with_name("guard.py")), str(cfg.python),
               "-u", str(provider or cfg.provider), *args]
    spawn = asyncio.create_task(asyncio.create_subprocess_exec(*command, cwd=base, env=child_env(cfg,base),
            stdin=asyncio.subprocess.DEVNULL, stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.DEVNULL, start_new_session=True))
    try:
        proc = await asyncio.shield(spawn)
    except asyncio.CancelledError:
        # Deletion can race fork/exec. Reap the child even if its handle arrived late.
        proc = await spawn
        if proc.returncode is None:
            with contextlib.suppress(ProcessLookupError):
                os.killpg(proc.pid, signal.SIGKILL)
        await proc.communicate()
        raise
    ready = False
    try:
        async with asyncio.timeout(cfg.seconds if status else 90):
            while line := await proc.stdout.readline():
                if (not probe and status is None) or len(line) > 2048:
                    continue
                try:
                    event = json.loads(line)
                    stage = event["stage"]
                    if probe and stage == "ready":
                        ready = (event.get("sha256") == cfg.digest and
                                 type(event.get("params")) is int and event["params"] > 0)
                    elif status is not None and stage in STAGES:
                        status["stage"] = stage
                except (TypeError, ValueError, KeyError):
                    pass
            result = await proc.wait()
            return 1 if probe and not ready else result
    finally:
        if proc.returncode is None:
            with contextlib.suppress(ProcessLookupError):
                os.killpg(proc.pid, signal.SIGKILL)
            await proc.communicate()


@dataclasses.dataclass
class Job:
    path: Path
    status: dict
    task: asyncio.Task | None = None
    expiry: float | None = None
    removing: bool = False


class Queue:
    def __init__(self, cfg):
        self.cfg = cfg
        self.jobs = {}
        self.serial = asyncio.Semaphore(1)
        self.registry = Registry(cfg)
        self.incoming = 0

    @property
    def available(self):
        return self.registry.available

    def capacity(self):
        running = sum(j.status["status"] == "running" for j in self.jobs.values())
        active = sum(j.expiry is None for j in self.jobs.values())
        free = min(self.cfg.capacity - active, MAX_RESIDENT - len(self.jobs)) - self.incoming
        return {"running": running, "queued": active - running, "incoming": self.incoming,
                "capacity": self.cfg.capacity, "freeSlots": max(0, free)}

    async def remove(self, job_id):
        job = self.jobs.get(job_id)
        if job is None:
            return True
        if job.removing:
            return False
        job.removing = True
        try:
            if job.task and not job.task.done():
                job.task.cancel()
                with contextlib.suppress(asyncio.CancelledError):
                    await job.task
            result_store.purge(job.path, job.status.get("retention") == result_store.RETENTION)
            self.jobs.pop(job_id, None)
            return True
        except OSError:
            job.status.pop("artifact", None)
            job.status.update(status="failed", stage="failed", error="cleanup_failed")
            job.expiry = time.monotonic()
            raise
        finally:
            job.removing = False

    async def expire(self):
        for jid, job in tuple(self.jobs.items()):
            if job.expiry is not None and time.monotonic() >= job.expiry and jid in self.jobs:
                with contextlib.suppress(OSError):
                    await self.remove(jid)

    async def cleanup(self):
        while True:
            await asyncio.sleep(1)
            await self.expire()

    def restore_completed(self, root, restore):
        for path in root.iterdir():
            if not JOB.fullmatch(path.name):
                continue
            recovered = None
            if restore and len(self.jobs) < MAX_RESIDENT:
                try:
                    recovered = result_store.recover(path, self.cfg)
                except Exception:
                    # No recovery from malformed JSON, GLB, missing files, or access errors.
                    pass
            if recovered is not None:
                state, expiry = recovered
                self.jobs[state["id"]] = Job(path, state, expiry=expiry)
            elif path.is_dir() and not path.is_symlink():
                shutil.rmtree(path)
            else:
                path.unlink(missing_ok=True)

    @contextlib.asynccontextmanager
    async def lifecycle(self, app):
        cfg = self.cfg
        self.registry.reset()
        with contextlib.ExitStack() as stack:
            for root in (cfg.root, cfg.result_root):
                if root is None:
                    continue
                root.mkdir(mode=0o700, parents=True, exist_ok=True)
                if root.resolve() != root or root.stat().st_uid != os.getuid() or root.stat().st_mode & 0o077:
                    raise RuntimeError("Use separate canonical, owner-only directories (0700)")
                lock = os.open(root/".worker.lock", os.O_RDWR | os.O_CREAT | os.O_NOFOLLOW, 0o600)
                stack.callback(os.close, lock)
                fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
            self.restore_completed(cfg.root, False)
            if cfg.result_root is not None:
                self.restore_completed(cfg.result_root, True)
            # Fail closed if the checkpoint or provider is unavailable. An import
            # probe is not a performance, identity or reconstruction-quality test.
            try:
                before_probe = self.registry.signature()
                if cfg.provider.is_file() and cfg.python.is_file() and cfg.weights.is_file() and (
                    await asyncio.to_thread(sha256, cfg.weights)) == cfg.digest:
                    if await child(cfg, cfg.root, ["--probe"], probe=True) == 0:
                        self.registry.confirm(before_probe)
                    projector = self.registry.projector
                    if self.available and cfg.source_preview and projector.is_file() and (
                        await child(cfg,cfg.root,["--help"],provider=projector)
                    ) == 0:
                        self.registry.enable_projection()
            except (OSError, TimeoutError, ValueError):
                # An optional projector startup failure must not disable a working standard model.
                pass
            reaper = asyncio.create_task(self.cleanup())
            try:
                yield
            finally:
                reaper.cancel()
                with contextlib.suppress(asyncio.CancelledError):
                    await reaper
                for jid, job in tuple(self.jobs.items()):
                    if (cfg.result_root is not None and job.path.parent == cfg.result_root
                        and job.status.get("retention") == result_store.RETENTION
                        and job.status["status"] == "succeeded"
                        and job.expiry is not None and job.expiry > time.monotonic()):
                        self.jobs.pop(jid)
                    else:
                        await self.remove(jid)
                self.registry.reset()

    async def run(self, job):
        state = job.status
        work = job.path / "work"
        model = job.path / "model.glb"
        success = False
        why = "provider_failed"
        try:
            async with self.serial:
                state.update(status="running",stage="starting")
                start = time.monotonic()
                plan = self.registry.resolve(state["quality"])
                if not plan or plan.provider != state["provider"]:
                    why = "provider_unavailable"
                    return
                profile = plan.neural_quality
                source = await asyncio.to_thread(sha256,work/"normalized.png")
                rc = await child(self.cfg,work,["--input",str(work/"normalized.png"),
                                                "--receipt",str(work/"receipt.json"),
                                                "--output",str(work/"model.glb"),
                                                "--quality",profile],state)
                state["providerSeconds"] = round(time.monotonic()-start,3)
                if rc:
                    return
                why = "invalid_result"
                state["stage"] = "validating"
                raw = work/"model.glb"
                checked = await asyncio.to_thread(inspect_glb,raw)
                receipt = work/"receipt.json"
                if receipt.is_symlink() or receipt.stat().st_size > 32768:
                    return
                record = json.loads(receipt.read_bytes())
                expected = {"provider":"TripoSR-CPU", "inputSha256":source, "glbSha256":checked["sha256"],
                            "checkpoint":self.cfg.digest, "faces":checked["triangles"],
                            "quality":profile, "rigged":False}
                if any(record.get(key) != value for key,value in expected.items()):
                    return
                state["normalizedSha256"] = source
                state["metrics"] = {key:record[key] for key in
                    ("seconds","rssPeakKiB","grid","textureSize","imageConditioning","textureRgbSha256",
                     "watertightBeforeUV","sourceCommit","weightRevision") if key in record}
                output = raw
                if plan.project_texture:
                    state["stage"] = "reference_texture"
                    why = "reference_projection_failed"
                    projected = work/"projection.glb"
                    args = ["--input",str(work/"normalized.png"),"--raw",str(raw),
                            "--receipt",str(receipt),"--output",str(projected),"--size","2048"]
                    required_views = [(0,source)]
                    yaw = state.get("viewYaw")
                    if yaw is not None:
                        side = work/"reference.png"
                        side_hash = await asyncio.to_thread(sha256,side)
                        args += ["--view",str(yaw),str(side)]
                        required_views.append((yaw,side_hash))
                    rc = await child(self.cfg,work,args,state,provider=self.registry.projector)
                    if rc:
                        return
                    p_receipt = projected.with_suffix(".json")
                    if p_receipt.is_symlink() or p_receipt.stat().st_size > 32768:
                        return
                    p = json.loads(p_receipt.read_bytes())
                    valid = await asyncio.to_thread(inspect_glb,projected)
                    actual_views = [(v.get("yawDegrees"),v.get("inputSha256")) for v in p.get("views",[])]
                    if (actual_views != required_views or p.get("inputSha256") != source or p.get("rawGLB") != checked["sha256"]
                        or p.get("glbSha256") != valid["sha256"] or p.get("geometryAndUVUnchanged") is not True
                        or p.get("textureSize") != 2048 or valid["triangles"] != checked["triangles"]):
                        return
                    checked,output = valid,projected
                    state["metrics"].update(projectionTextureSize=2048, textureMode="visible-reference",
                                            rawSha256=p["rawGLB"],visibleViewCount=len(actual_views))
                output.replace(model)
                state["providerSeconds"] = round(time.monotonic()-start,3)
                state["artifact"] = checked
                success = True
        except TimeoutError:
            why = "timeout"
        except Exception:
            pass  # never disclose paths, images, subprocess text or secrets
        finally:
            try:
                shutil.rmtree(work)
                if not success:
                    model.unlink(missing_ok=True)
            except OSError:
                # Block result release rather than claim privacy cleanup succeeded.
                state.pop("artifact",None)
                state.update(status="failed",stage="failed",error="cleanup_failed")
                job.expiry = time.monotonic()
                raise
            state.update(status="succeeded" if success else "failed",
                         stage="complete" if success else "failed", error=None if success else why)
            ttl = self.cfg.ttl
            if success and state.get("retention") == result_store.RETENTION:
                retained = self.cfg.result_root / job.path.name
                ttl = min(ttl, 3600)
                try:
                    result_store.save(job.path, retained, state, self.cfg)
                    result_store.purge(job.path, durable=False)
                    job.path = retained
                except (ValueError, OSError):
                    state.pop("artifact", None)
                    state.update(status="failed",stage="failed",error="result_persistence_failed")
                    ttl = 0
                    with contextlib.suppress(OSError):
                        result_store.purge(retained, durable=True)
            job.expiry = time.monotonic() + ttl

    async def capabilities(self, request):
        registry = self.registry.snapshot(self.capacity())
        qualities = ["standard"] + (["source-preview"] if self.registry.resolve("source-preview") else [])
        return JSONResponse({"available":registry["profiles"]["cpu"]["available"],
            "registry":registry, "provider":"TripoSR", "qualities":qualities,
            "completedJobRetention":result_store.RETENTION if self.cfg.result_root is not None else None,
            "consent":"process-v1", "retentionSeconds":self.cfg.ttl, "maxBytes":MAX_BYTES,
            "maxPixels":MAX_PIXELS, "accept":list(MIMES), "requiresAlpha":False,
            "rigging":False,"expressions":False,"gaussian":False,"checkpointSha256":self.cfg.digest,
            "pairedViews":{"mime":PAIR_MIME,"consent":PAIR_CONSENT,"yaws":list(PAIR_YAWS)}
                if self.cfg.paired_views and "source-preview" in qualities else None,
            "reason":None if self.available else "provider_unavailable"})

    async def submit(self, request):
        if not self.available:
            return error("provider_unavailable",503)
        mime = request.headers.get("content-type","").split(";")[0].lower()
        paired = mime == PAIR_MIME
        if request.headers.get("x-alan-consent") != (PAIR_CONSENT if paired else "process-v1"):
            return error("consent_required",400)
        retention = request.headers.get("x-alan-retention")
        if retention is not None and (self.cfg.result_root is None or retention != result_store.RETENTION):
            return error("unsupported_retention",400)
        quality = request.query_params.get("quality","standard")
        plan = self.registry.resolve(quality)
        if plan is None or request.query_params.multi_items() not in ([], [("quality", quality)]):
            return error("unsupported_settings",400)
        if request.headers.get("content-encoding","identity") != "identity" or (mime not in MIMES and not paired):
            return error("unsupported_image_type",415)
        length = request.headers.get("content-length","")
        if not re.fullmatch("[0-9]{1,10}",length):
            return error("content_length_required",411)
        if not 0 < int(length) <= MAX_BYTES:
            return error("upload_size",413)
        front_bytes = view_yaw = None
        if paired:
            if not self.cfg.paired_views or quality != "source-preview":
                return error("unsupported_settings",400)
            n, front_mime, view_mime, yaw = (request.headers.get(h,"") for h in PAIR_HEADERS)
            if (not re.fullmatch("[0-9]{1,8}",n) or not 0 < int(n) < int(length) or
                front_mime not in MIMES or view_mime not in MIMES or yaw not in {str(y) for y in PAIR_YAWS}):
                return error("invalid_view_pair",400)
            front_bytes, view_yaw = int(n), int(yaw)
        elif any(h in request.headers for h in PAIR_HEADERS):
            return error("invalid_view_pair",400)
        await self.expire()
        if not self.capacity()["freeSlots"]:
            return error("queue_full",429)
        self.incoming += 1
        jid = secrets.token_hex(16)
        path = self.cfg.root / ("job-"+jid)
        try:
            data = bytearray()
            async with asyncio.timeout(30):
                async for chunk in request.stream():
                    if len(data) + len(chunk) > int(length):
                        return error("upload_size",413)
                    data.extend(chunk)
            if len(data) != int(length):
                return error("incomplete_upload",400)
            path.mkdir(mode=0o700)
            work = path / "work"
            work.mkdir(mode=0o700)
            front = data if not paired else data[:front_bytes]
            side = data[front_bytes:] if paired else None
            try:
                await asyncio.to_thread(normalize,front,front_mime if paired else mime,work/"normalized.png",False)
                if paired:
                    await asyncio.to_thread(normalize,side,view_mime,work/"reference.png",False)
                    if ((await asyncio.to_thread(sha256,work/"normalized.png")) ==
                        (await asyncio.to_thread(sha256,work/"reference.png"))):
                        return error("duplicate_view",422)
            except Exception:
                return error("invalid_image",422)
            job = Job(path, {"id":jid, "quality":quality,"status":"queued", "stage":"queued",
                      "provider":plan.provider, "checkpointSha256":self.cfg.digest,
                      "sourceSha256":hashlib.sha256(front).hexdigest(),"error":None})
            if retention is not None:
                job.status["retention"] = retention
            if paired:
                job.status.update(viewYaw=view_yaw, viewSourceSha256=hashlib.sha256(side).hexdigest())
            self.jobs[jid] = job
            job.task = asyncio.create_task(self.run(job))
            return JSONResponse(job.status.copy(),202)
        except (TimeoutError,ClientDisconnect):
            return error("incomplete_upload",400)
        finally:
            self.incoming -= 1
            if jid not in self.jobs and path.exists():
                shutil.rmtree(path)

    async def handle(self, request):
        await self.expire()
        jid = request.path_params["jid"]
        if jid not in self.jobs:
            return error("not_found",404)
        job = self.jobs[jid]
        if request.method == "DELETE":
            try:
                if not await self.remove(jid):
                    return error("deletion_in_progress",409)
            except OSError:
                return error("cleanup_failed",500)
            return Response(status_code=204)
        if job.removing:
            return error("deletion_in_progress",409)
        if request.url.path.endswith("/model.glb"):
            if job.status["status"] != "succeeded":
                return error("not_ready",409)
            try:
                data = result_store.read_model(job.path/"model.glb", job.status["artifact"])
            except (OSError, ValueError):
                return error("invalid_result",409)
            return Response(data,media_type="model/gltf-binary",
                            headers={"Content-Disposition":'attachment; filename="model.glb"'})
        return JSONResponse(job.status.copy())


def application(cfg=None):
    cfg = cfg or Config.load()
    if not re.fullmatch("[A-Za-z0-9._~-]{32,256}",cfg.token):
        raise ValueError("Configure a high-entropy owner-only bearer token")
    if any(not x.is_absolute() for x in (cfg.root,cfg.provider,cfg.python,cfg.weights)):
        raise ValueError("All worker paths must be absolute")
    if cfg.result_root is not None:
        a, b = cfg.root.resolve(), cfg.result_root.resolve()
        if not cfg.result_root.is_absolute() or a == b or a in b.parents or b in a.parents:
            raise ValueError("ALAN_RESULT_ROOT must be an absolute directory separate from ALAN_JOB_ROOT")
    queue = Queue(cfg)
    app = Starlette(lifespan=queue.lifecycle,routes=[
        Route("/v1/capabilities",queue.capabilities),
        Route("/v1/jobs",queue.submit,methods=["POST"]),
        Route("/v1/jobs/{jid}",queue.handle,methods=["GET","DELETE"]),
        Route("/v1/jobs/{jid}/model.glb",queue.handle,methods=["GET"]),
    ])
    app.router.redirect_slashes = False

    async def secured(scope, receive, send):
        if scope["type"] != "http":
            return await app(scope, receive, send)
        headers = dict(scope["headers"])

        async def private(message):
            if message["type"] == "http.response.start":
                message["headers"].extend([(b"cache-control", b"private, no-store"),
                                           (b"x-content-type-options", b"nosniff")])
            await send(message)

        for field in (b"authorization",b"content-type",b"content-length",b"sec-fetch-site",b"x-alan-consent",b"x-alan-retention",b"content-encoding",*(h.encode() for h in PAIR_HEADERS)):
            if sum(name == field for name, _ in scope["headers"]) > 1:
                return await error("ambiguous_headers",400)(scope,receive,private)
        if not hmac.compare_digest(headers.get(b"authorization",b""),("Bearer "+cfg.token).encode()):
            return await error("unauthorized",401)(scope,receive,private)
        if headers.get(b"sec-fetch-site",b"same-origin") not in (b"same-origin",b"none"):
            return await error("cross_origin_denied",403)(scope,receive,private)
        return await app(scope,receive,private)
    return secured
