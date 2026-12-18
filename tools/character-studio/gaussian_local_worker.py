#!/usr/bin/env python3
"""Operator-owned, fail-closed, loopback single-image Gaussian bridge (Python 3.9+)."""
import argparse
import errno
import hashlib
import hmac
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import math
import mimetypes
import os
from pathlib import Path
import re
import resource
import shutil
import signal
import socket
import stat
import struct
import subprocess
import sys
import tempfile
import threading
import time
from urllib.parse import unquote, urlsplit
import zlib

CAPABILITY = "/api/gaussian/v1/capability"
GENERATE = "/api/gaussian/v1/generate"
ENGINE = "triposplat"
ALLOWED_ENGINES = frozenset((ENGINE, "trellis-v1"))
INPUT_MAX = 12 * 1024 * 1024
RESULT_MAX = 64 * 1024 * 1024
PIXELS_MAX = 20_000_000
PLY_HEADER_MAX = 64 * 1024
TIMEOUT_DEFAULT = 180
SH_SIG = re.compile(r"f_rest_(0|[1-9][0-9]?)\Z")
HASH = re.compile(r"[a-f0-9]{64}\Z")
AXES = frozenset(("y+", "y-", "z+", "z-"))
SOURCE_FAIL = "已配置的模型或运行文件无法核验。"
PROBE_REQUIRED = "未安装并核验符合许可的本机单图高斯模型。"
REQUIRED_PLY = {"x", "y", "z", "opacity",
                *(f"scale_{i}" for i in range(3)), *(f"rot_{i}" for i in range(4)),
                *(f"f_dc_{i}" for i in range(3))}
PNG_SIG = b"\x89PNG\x0d\x0a\x1a\x0a"


class ApiError(Exception):
    def __init__(self, status, code, message):
        self.status, self.code, self.message = status, code, message


def sha256_file(path):
    h = hashlib.sha256()
    with path.open("rb") as f:
        for part in iter(lambda: f.read(1024 * 1024), b""):
            h.update(part)
    return h.hexdigest()


def file_stamp(path):
    s = path.stat()
    if not stat.S_ISREG(s.st_mode):
        raise ValueError("Expected a regular file")
    return s.st_dev, s.st_ino, s.st_size, s.st_mtime_ns, s.st_ctime_ns


def parse_pin(obj):
    if not isinstance(obj, dict) or set(obj) != {"path", "sha256"}:
        raise ValueError("Invalid file pin")
    path = Path(obj["path"])
    digest = obj["sha256"]
    if not path.is_absolute() or not isinstance(digest, str) or not HASH.fullmatch(digest):
        raise ValueError("Invalid file pin")
    # Keep the absolute venv launcher path; resolving it would discard venv semantics.
    stamp = file_stamp(path)
    if sha256_file(path) != digest or file_stamp(path) != stamp:
        raise ValueError("File verification failed")
    return path, stamp


class Settings:
    def __init__(self, origin, static_dir=None, timeout=TIMEOUT_DEFAULT, temp_root=None, proxy_secret=None):
        self.origin = origin
        self.host = urlsplit(origin).netloc
        self.static_dir = static_dir
        self.timeout = timeout
        self.temp_root = temp_root
        self.proxy_secret = proxy_secret
        self.stopping = threading.Event()
        self.lock = threading.Lock()
        self.pin = None
        self.reason = PROBE_REQUIRED

    def load(self, manifest_path, manifest_sha):
        # The process operator, not a client, controls all executable/model/license choices.
        if not manifest_path or not manifest_sha:
            return
        try:
            path = Path(manifest_path)
            if not path.is_absolute() or not HASH.fullmatch(manifest_sha):
                raise ValueError("Invalid manifest pin")
            if file_stamp(path)[2] > 32 * 1024:
                raise ValueError("Manifest too large")
            data = path.read_bytes()
            if hashlib.sha256(data).hexdigest() != manifest_sha:
                raise ValueError("Manifest verification failed")
            m = json.loads(data)
            if (m["schema"] != 1 or m["engine"] not in ALLOWED_ENGINES or
                m["backend"] not in {"mac", "cloud"} or m["sourceAxis"] not in AXES or
                m["operatorVerifiedRealInference"] is not True or
                m["operatorApprovedUse"] is not True or
                not isinstance(m["upstreamRevision"], str) or
                not re.fullmatch(r"[a-f0-9]{40,64}", m["upstreamRevision"]) or
                not isinstance(m["licenseEvidence"], str) or
                urlsplit(m["licenseEvidence"]).scheme != "https" or
                not urlsplit(m["licenseEvidence"]).hostname or
                not isinstance(m["weights"], list) or not 1 <= len(m["weights"]) <= 16):
                raise ValueError("Absent provider provenance")
            self.pin = {
                "engine": m["engine"], "backend": m["backend"], "axis": m["sourceAxis"],
                "runner": parse_pin(m["runner"]), "python": parse_pin(m["python"]),
                "weights": [parse_pin(x) for x in m["weights"]],
                "dependencies": [parse_pin(x) for x in m.get("dependencies", [])],
            }
            if not os.access(self.pin["python"][0], os.X_OK):
                raise ValueError("Python is not executable")
        except (OSError, ValueError, TypeError, KeyError, AttributeError, RecursionError):
            self.pin = None
            self.reason = SOURCE_FAIL

    def verified(self):
        pins = self.pin
        if pins:
            try:
                for path, stamp in [pins["runner"], pins["python"], *pins["weights"], *pins["dependencies"]]:
                    if file_stamp(path) != stamp:
                        return False
                return True
            except (OSError, ValueError):
                return False
        return False

    def capability(self):
        ready = self.verified()
        return {"engine": self.pin["engine"] if ready else ENGINE, "available": ready,
                "reason": "" if ready else (SOURCE_FAIL if self.pin else self.reason),
                "backend": self.pin["backend"] if ready else "none",
                "limits": {"bytes": INPUT_MAX, "resultBytes": RESULT_MAX,
                           "timeoutSeconds": self.timeout, "pixels": PIXELS_MAX}}


def dimensions(data, mime):
    if mime == "image/png":
        if (len(data) < 33 or data[:8] != PNG_SIG or
            data[8:16] != b"\0\0\0\x0dIHDR" or
            zlib.crc32(data[12:29]) != int.from_bytes(data[29:33], "big")):
            raise ValueError("Invalid PNG header")
        return struct.unpack_from(">II", data, 16)
    if not data.startswith(b"\xff\xd8") or not data.endswith(b"\xff\xd9"):
        raise ValueError("Invalid JPEG envelope")
    off = 2
    while off + 3 < len(data) and off < 1024 * 1024:
        if data[off] != 255:
            break
        while off < len(data) and data[off] == 255:
            off += 1
        if off + 3 >= len(data):
            break
        marker, off = data[off], off + 1
        if marker in (0xda, 0xd9) or 0xd0 <= marker <= 0xd7 or marker in (0, 1, 0xd8):
            break
        segment = int.from_bytes(data[off:off + 2], "big")
        if segment < 2 or off + segment > len(data):
            break
        if marker in (0xc0, 0xc1, 0xc2) and segment >= 8:
            return int.from_bytes(data[off + 5:off + 7], "big"), int.from_bytes(data[off + 3:off + 5], "big")
        off += segment
    raise ValueError("No supported JPEG size")


def validate_ply(f):
    size = os.fstat(f.fileno()).st_size
    if not 0 < size <= RESULT_MAX:
        raise ValueError("PLY outside result size bound")
    header, n, props, fmt = 0, 0, [], False
    if f.readline(6) not in (b"ply\n", b"ply\r\n"):
        raise ValueError("Missing PLY magic")
    while header < PLY_HEADER_MAX:
        raw = f.readline(4097)
        if not raw.endswith(b"\n") or len(raw) > 4096:
            raise ValueError("Invalid PLY header")
        header += len(raw)
        line = raw.decode("ascii").strip().split()
        if not line or line[0] in ("comment", "obj_info"):
            continue
        if line == ["end_header"]:
            break
        if line == ["format", "binary_little_endian", "1.0"] and not fmt and not n:
            fmt = True
        elif line[:2] == ["element", "vertex"] and fmt and not n and len(line) == 3:
            if not re.fullmatch(r"[1-9][0-9]{0,6}", line[2]):
                raise ValueError("Invalid PLY count")
            n = int(line[2])
        elif len(line) == 3 and line[0] == "property" and line[1] in ("float", "float32") and n:
            p = line[2]
            if p in props or (p not in REQUIRED_PLY and p not in {"nx", "ny", "nz"} and not SH_SIG.fullmatch(p)):
                raise ValueError("Unexpected or duplicate PLY property")
            props.append(p)
        else:
            raise ValueError("Unsupported Gaussian PLY layout")
    else:
        raise ValueError("PLY header exceeds limit")
    if not fmt or not n or not REQUIRED_PLY.issubset(props) or size != f.tell() + 4 * n * len(props):
        raise ValueError("Incomplete or truncated Gaussian PLY")
    rest = sorted(int(p[7:]) for p in props if p.startswith("f_rest_"))
    if len(rest) not in {0, 9, 24, 45} or rest != list(range(len(rest))):
        raise ValueError("Unsupported SH bands")
    row = struct.Struct("<" + "f" * len(props))
    rot_indices = tuple(props.index(f"rot_{i}") for i in range(4))
    scale_indices = tuple(props.index(f"scale_{i}") for i in range(3))
    for data in iter(lambda: f.read(row.size * 4096), b""):
        for v in row.iter_unpack(data):
            if (not all(map(math.isfinite, v)) or
                    not 1e-12 < sum(v[i] ** 2 for i in rot_indices) < 1e8 or
                    any(not -64 <= v[i] <= 16 for i in scale_indices)):
                raise ValueError("Invalid Gaussian covariance")
    f.seek(0)
    return size


def run_provider(cfg, body, mime, reply):
    with tempfile.TemporaryDirectory(prefix="alan-gaussian-", dir=cfg.temp_root) as job:
        job = Path(job)
        source = job / ("input.png" if mime == "image/png" else "input.jpg")
        result = job / "output.ply"
        source.write_bytes(body)
        flags = ["--input", str(source), "--output", str(result)]
        for path, _ in cfg.pin["weights"]:
            flags += ["--weight", str(path)]
        interpreter, runner = cfg.pin["python"][0], cfg.pin["runner"][0]
        env = {"PATH": "/usr/bin:/bin", "HOME": str(job), "TMPDIR": str(job),
               "XDG_CACHE_HOME": str(job), "HF_HUB_OFFLINE": "1",
               "TRANSFORMERS_OFFLINE": "1", "HF_DATASETS_OFFLINE": "1",
               "PYTHONDONTWRITEBYTECODE": "1", "PYTHONNOUSERSITE": "1"}
        with subprocess.Popen(
            [str(interpreter), "-I", "-B", str(Path(__file__).resolve()), "--internal-run",
             str(runner), *flags],
            cwd=job, env=env, stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL, start_new_session=True,
        ) as process:
            try:
                deadline = time.monotonic() + cfg.timeout
                while True:
                    if cfg.stopping.is_set():
                        raise ApiError(503, "stopping", "工作室正在关闭，生成已停止。")
                    remaining = deadline - time.monotonic()
                    if remaining <= 0:
                        raise ApiError(504, "timeout", "生成超时，已停止本机任务。")
                    try:
                        code = process.wait(min(remaining, .25))
                        break
                    except subprocess.TimeoutExpired:
                        pass
            finally:
                try:
                    os.killpg(process.pid, signal.SIGKILL)
                except ProcessLookupError:
                    pass
                process.wait()
            if code == 15:
                raise ApiError(422, "foreground_failed", "没有可靠的主体分割。请换成主体清晰、背景简洁的图片。")
            if code != 0:
                raise ApiError(502, "worker_failed", "本机模型生成失败，没有返回可用资产。")
        try:
            # Non-blocking open rejects a FIFO without hanging; refuse symlinks and non-files.
            fd = os.open(result, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
            with os.fdopen(fd, "rb") as f:
                if not stat.S_ISREG(os.fstat(f.fileno()).st_mode):
                    raise ValueError("Output is not a regular file")
                size = validate_ply(f)
                h = hashlib.sha256()
                for part in iter(lambda: f.read(1024 * 1024), b""):
                    h.update(part)
                f.seek(0)
                reply(f, size, hashlib.sha256(body).hexdigest(), h.hexdigest(), cfg.pin["axis"], cfg.pin["engine"])
        except (ValueError, UnicodeError, FileNotFoundError, IsADirectoryError) as exc:
            raise ApiError(502, "invalid_result", "返回内容不是可用的高斯 PLY。") from exc
        except OSError as exc:
            if exc.errno == errno.ELOOP:
                raise ApiError(502, "invalid_result", "返回内容不是普通 PLY 文件。") from exc
            raise


def safe_origin(value, port, private_proxy):
    u = urlsplit(value)
    if (u.username is not None or u.password is not None or not u.hostname or
        any(ch not in "abcdefghijklmnopqrstuvwxyz0123456789.:-" for ch in u.netloc) or
        u.path or u.query or u.fragment or value != f"{u.scheme}://{u.netloc}"):
        raise ValueError("Origin must be exact http(s)://host[:port] of the app")
    if u.scheme == "http" and u.hostname in {"127.0.0.1", "localhost"} and u.port == port and not private_proxy:
        return value
    if u.scheme == "https" and private_proxy and u.hostname not in {"127.0.0.1", "localhost"}:
        return value
    raise ValueError("Use loopback HTTP or explicit operator-owned private authenticated HTTPS proxy")


class Server(ThreadingHTTPServer):
    request_queue_size = 8
    daemon_threads = False

    def __init__(self, address, settings):
        self.cfg = settings
        self.slots = threading.BoundedSemaphore(8)
        super().__init__(address, Handler)

    def get_request(self):
        connection, address = super().get_request()
        connection.settimeout(10.0)
        return connection, address

    def process_request(self, request, client_address):
        if not self.slots.acquire(False):
            self.shutdown_request(request)
            return
        try:
            super().process_request(request, client_address)
        except BaseException:
            self.slots.release()
            raise

    def process_request_thread(self, request, client_address):
        try:
            super().process_request_thread(request, client_address)
        finally:
            self.slots.release()


class Handler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.0"
    server_version = "AlanGaussian"
    sys_version = ""

    def log_message(self, *args):
        # A provider must also never retain source data or logs.
        pass

    @property
    def cfg(self):
        return self.server.cfg

    def send(self, code, content_type, length, more=()):
        self.send_response(code)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(length))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Cross-Origin-Resource-Policy", "same-origin")
        for k, v in more:
            self.send_header(k, v)
        self.end_headers()

    def json(self, code, body):
        data = json.dumps(body, ensure_ascii=False, separators=(",", ":")).encode()
        self.send(code, "application/json; charset=utf-8", len(data))
        if self.command != "HEAD":
            self.wfile.write(data)

    def error(self, error):
        self.json(error.status, {"error": error.code, "reason": error.message})

    def require_request(self, mutation=False):
        if self.cfg.proxy_secret:
            secrets = self.headers.get_all("X-Alan-Private-Proxy", [])
            if len(secrets) != 1 or not HASH.fullmatch(secrets[0]) or not hmac.compare_digest(secrets[0], self.cfg.proxy_secret):
                raise ApiError(403, "private_proxy_required", "请通过已认证的专用代理访问。")
        hosts = self.headers.get_all("Host", [])
        origins = self.headers.get_all("Origin", [])
        sites = self.headers.get_all("Sec-Fetch-Site", [])
        if (hosts != [self.cfg.host] or len(origins) > 1 or
                (mutation and origins != [self.cfg.origin]) or
                (origins and origins != [self.cfg.origin]) or
                (sites and sites not in (["same-origin"], ["none"]))):
            raise ApiError(403, "origin_denied", "只允许同源工作室访问。")

    def do_HEAD(self):
        self.do_GET()

    def do_GET(self):
        try:
            self.require_request()
            if self.path == CAPABILITY:
                self.json(200, self.cfg.capability())
                return
            if self.cfg.static_dir and not self.path.startswith("/api/"):
                parts = unquote(self.path.partition("?")[0]).split("/")
                if not parts or parts[0] != "" or any(p.startswith(".") or "\\" in p or "\x00" in p for p in parts):
                    raise ApiError(404, "not_found", "没有此资源。")
                path = self.cfg.static_dir.joinpath(*(p for p in parts[1:] if p))
                if path == self.cfg.static_dir or parts[-1] == "":
                    path /= "index.html"
                if (path.resolve() != path or not path.is_file() or
                    not path.is_relative_to(self.cfg.static_dir)):
                    raise ApiError(404, "not_found", "没有此资源。")
                with path.open("rb") as source:
                    kind = mimetypes.guess_type(path.name)[0] or "application/octet-stream"
                    self.send(200, kind, os.fstat(source.fileno()).st_size)
                    if self.command != "HEAD":
                        shutil.copyfileobj(source, self.wfile)
                return
            raise ApiError(404, "not_found", "没有此资源。")
        except ApiError as exc:
            self.error(exc)
        except (BrokenPipeError, ConnectionResetError, socket.timeout):
            pass

    def do_OPTIONS(self):
        self.error(ApiError(405, "method_denied", "不提供跨站访问。"))

    def do_POST(self):
        try:
            self.require_request(mutation=True)
            if self.path != GENERATE:
                raise ApiError(404, "not_found", "没有此资源。")
            if not self.cfg.verified():
                raise ApiError(503, "unavailable", self.cfg.capability()["reason"])
            types = self.headers.get_all("Content-Type", [])
            if types not in (["image/png"], ["image/jpeg"]) or self.headers.get("Content-Encoding") is not None:
                raise ApiError(415, "not_image", "仅接受未压缩传输的 PNG 或 JPEG 请求。")
            sizes = self.headers.get_all("Content-Length", [])
            if len(sizes) != 1 or not re.fullmatch(r"[1-9][0-9]{0,8}", sizes[0]) or self.headers.get("Transfer-Encoding") is not None:
                raise ApiError(411, "length_required", "必须携带唯一有效的文件长度。")
            size = int(sizes[0])
            if size > INPUT_MAX:
                raise ApiError(413, "input_limit", "图片超出允许大小。")
            if not self.cfg.lock.acquire(False):
                raise ApiError(429, "busy", "已有生成任务，完成后再重试。")
            try:
                body = bytearray()
                deadline = time.monotonic() + 15
                while len(body) < size:
                    self.connection.settimeout(max(0.001, min(5, deadline - time.monotonic())))
                    data = self.rfile.read1(min(65536, size - len(body)))
                    if not data:
                        raise ApiError(400, "truncated", "图片尚未上传完整。")
                    body.extend(data)
                    if time.monotonic() >= deadline:
                        raise ApiError(408, "upload_timeout", "图片上传超时。")
                self.connection.settimeout(10)
                try:
                    w, h = dimensions(body, types[0])
                except ValueError as exc:
                    raise ApiError(400, "image_header", "图片头与文件类型不符，或图片损坏。") from exc
                if not (0 < w <= 8192 and 0 < h <= 8192 and w * h <= PIXELS_MAX):
                    raise ApiError(413, "pixel_limit", "图片像素尺寸超出限制。")
                if not self.cfg.verified():
                    raise ApiError(503, "unavailable", SOURCE_FAIL)
                run_provider(self.cfg, body, types[0], self.reply_ply)
            finally:
                self.cfg.lock.release()
        except ApiError as exc:
            self.error(exc)
        except socket.timeout:
            try:
                self.error(ApiError(408, "timeout", "上传或传输超时。"))
            except OSError:
                pass
        except (BrokenPipeError, ConnectionResetError):
            pass
        except OSError:
            self.error(ApiError(502, "worker_io", "本机暂时不能返回模型。"))

    def reply_ply(self, f, size, input_sha, result_sha, axis, engine):
        try:
            self.send(200, "application/octet-stream", size, (
                ("X-Alan-Gaussian-Engine", engine), ("X-Alan-Input-SHA256", input_sha),
                ("X-Alan-Asset-SHA256", result_sha), ("X-Alan-Source-Axis", axis),
                ("Content-Disposition", 'attachment; filename="alan-gaussian.ply"'),
            ))
            shutil.copyfileobj(f, self.wfile)
        except (BrokenPipeError, ConnectionResetError, socket.timeout):
            pass  # Response already started; never append a JSON error to PLY bytes.


def main():
    if len(sys.argv) >= 3 and sys.argv[1] == "--internal-run":
        resource.setrlimit(resource.RLIMIT_FSIZE, (RESULT_MAX, RESULT_MAX))
        resource.setrlimit(resource.RLIMIT_CORE, (0, 0))
        try:
            os.execv(sys.executable, [sys.executable, "-B", "-E", "-s", *sys.argv[2:]])
        except OSError:
            return 126
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port", type=int, default=8768)
    parser.add_argument("--static-dir", type=Path, help="Exact built distribution; never repository or HOME")
    parser.add_argument("--temp-root", type=Path, help="Dedicated private scratch directory; tmpfs recommended")
    parser.add_argument("--private-auth-proxy", action="store_true",
                        help="Operator confirms an existing HTTPS proxy is private and authenticates EVERY request")
    args = parser.parse_args()
    if not 1 <= args.port <= 65535:
        parser.error("Invalid port")
    try:
        origin = safe_origin(os.environ.get("ALAN_GAUSSIAN_ORIGIN", f"http://127.0.0.1:{args.port}"),
                             args.port, args.private_auth_proxy)
        proxy_secret = os.environ.get("ALAN_GAUSSIAN_PROXY_SECRET") if args.private_auth_proxy else None
        if args.private_auth_proxy and not (proxy_secret and HASH.fullmatch(proxy_secret)):
            raise ValueError("Private proxy mode requires an operator-held 64 hex character proxy secret")
        timeout = int(os.environ.get("ALAN_GAUSSIAN_TIMEOUT_SECONDS", TIMEOUT_DEFAULT))
        if timeout not in range(1, 601):
            raise ValueError("Timeout must be 1..600 seconds")
        static = args.static_dir.resolve(strict=True) if args.static_dir else None
        if static and (not static.is_dir() or not (static / "index.html").is_file() or
                       (static / ".git").exists() or not (static / "index.html").resolve().is_relative_to(static)):
            raise ValueError("Use an isolated built directory with its own index.html; do not serve source")
        tmp = args.temp_root.resolve(strict=True) if args.temp_root else None
        if tmp and (not tmp.is_dir() or stat.S_IMODE(tmp.stat().st_mode) != 0o700 or tmp.stat().st_uid != os.getuid()):
            raise ValueError("Use a dedicated mode-0700 local temporary directory owned by the service user")
    except (ValueError, OSError) as exc:
        parser.error(str(exc))
    cfg = Settings(origin, static, timeout, tmp, proxy_secret)
    cfg.load(os.environ.get("ALAN_GAUSSIAN_PROVIDER_MANIFEST"), os.environ.get("ALAN_GAUSSIAN_PROVIDER_SHA256"))
    with Server(("127.0.0.1", args.port), cfg) as server:
        print(f"Alan Gaussian loopback API ready at {origin}; provider available: {cfg.verified()}", flush=True)
        def stop_on_term(_signum, _frame):
            raise KeyboardInterrupt
        signal.signal(signal.SIGTERM, stop_on_term)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
        finally:
            cfg.stopping.set()
    return 0


if __name__ == "__main__":
    sys.exit(main())
