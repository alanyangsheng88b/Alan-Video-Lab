"""Opt-in single-owner, same-origin front end for an authenticated TLS gateway."""
import base64
import binascii
import hashlib
import hmac
import os
import re
from pathlib import Path
from urllib.parse import urlsplit

from starlette.responses import JSONResponse, RedirectResponse, Response

import worker

# No general filesystem access from URL paths; never serve an input or secret here.
FILES = {
    "/neural/": ("index.html", "text/html"),
    "/neural/studio-neural.css": ("studio-neural.css", "text/css"),
    **{"/neural/" + name + ".mjs": (name + ".mjs", "text/javascript")
       for name in ("studio-neural", "worker-client", "preview-webgl")},
}
HEADERS = {
    "Cache-Control": "private, no-store",
    "Referrer-Policy": "no-referrer",
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Cross-Origin-Resource-Policy": "same-origin",
}

def application(cfg=None, ui=None, origin=None, owner_digest=None):
    cfg = cfg or worker.Config.load()
    ui = Path(ui or os.environ["ALAN_STUDIO_UI"])
    origin = origin or os.environ["ALAN_STUDIO_ORIGIN"]
    owner_digest = owner_digest or Path(os.environ["ALAN_STUDIO_OWNER_DIGEST_FILE"]).read_text().strip()
    u = urlsplit(origin)
    loopback = u.hostname in ("127.0.0.1", "localhost", "::1")
    if not u.hostname or u.username or u.password or origin != f"{u.scheme}://{u.netloc}" or (
        u.scheme != "https" and not (u.scheme == "http" and loopback)
    ):
        raise ValueError("Use one canonical https:// origin (http://localhost for isolated tests)")
    if not re.fullmatch("[0-9a-f]{64}", owner_digest):
        raise ValueError("Owner digest must be the SHA256 of alan:<random password>")
    owner_digest = bytes.fromhex(owner_digest)
    frontend = {}
    for path, (name, mime) in FILES.items():
        file = ui / name
        if file.is_symlink() or not file.is_file() or file.stat().st_size > 8 * 1024**2:
            raise RuntimeError(f"Missing or invalid built frontend asset: {name}")
        frontend[path] = (file.read_bytes(), mime)
    inner = worker.application(cfg)

    async def asgi(scope, receive, send):
        if scope["type"] != "http":
            return await inner(scope, receive, send)
        raw = scope["headers"]
        headers = dict(raw)
        def single(key):
            return sum(k == key for k, _ in raw) <= 1
        for field in (b"authorization", b"host", b"origin", b"sec-fetch-site"):
            if not single(field):
                return await JSONResponse({"error":"ambiguous_headers"},400,HEADERS)(scope,receive,send)
        if headers.get(b"host") != u.netloc.encode("ascii"):
            return await JSONResponse({"error":"unexpected_host"},400,HEADERS)(scope,receive,send)
        auth = headers.get(b"authorization",b"")
        permitted = False
        if auth.startswith(b"Basic ") and len(auth) <= 300:
            try:
                cred = base64.b64decode(auth[6:],validate=True)
                permitted = hmac.compare_digest(hashlib.sha256(cred).digest(),owner_digest)
            except binascii.Error:
                pass
        if not permitted:
            return await JSONResponse({"error":"unauthorized"},401,{
                **HEADERS, "WWW-Authenticate":'Basic realm="Alan private studio", charset="UTF-8"'
            })(scope,receive,send)
        path, method = scope["path"],scope["method"]
        if path.startswith("/v1/"):
            # No CORS. For a write, the browser has to assert the precise
            # effective public origin; a cross-site navigational GET is denied too.
            sec = headers.get(b"sec-fetch-site",b"none")
            if sec not in (b"same-origin",b"none") or (
                method in ("POST","DELETE") and headers.get(b"origin") != origin.encode("ascii")
            ):
                return await JSONResponse({"error":"cross_origin_denied"},403,HEADERS)(scope,receive,send)
            bridged = {**scope, "headers":[(k,v) for k,v in raw if k != b"authorization"] +
                       [(b"authorization",b"Bearer " + cfg.token.encode())]}
            return await inner(bridged,receive,send)
        if method in ("GET","HEAD"):
            if path in ("/", "/neural"):
                return await RedirectResponse("/neural/",307,HEADERS)(scope,receive,send)
            if path in frontend:
                data,mime = frontend[path]
                response = Response(data if method == "GET" else b"",media_type=mime,
                                    headers={**HEADERS,"Content-Length":str(len(data))})
                return await response(scope,receive,send)
        return await JSONResponse({"error":"not_found"},404,HEADERS)(scope,receive,send)
    return asgi
