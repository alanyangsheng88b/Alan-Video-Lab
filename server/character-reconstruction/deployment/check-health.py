"""Private container liveness + authorization barrier, not model readiness."""
import http.client
import json
import os
from urllib.parse import urlsplit


def check(origin, port=8080):
    url = urlsplit(origin)
    if url.scheme != "https" or not url.hostname or url.username or url.password or (
        f"https://{url.netloc}" != origin
    ):
        return False
    conn = http.client.HTTPConnection("127.0.0.1", port, timeout=2)
    try:
        conn.request("GET", "/v1/capabilities", headers={"Host": url.netloc})
        result = conn.getresponse()
        # A generic 200, missing auth, wrong origin, or unrelated process is not healthy.
        return (result.status == 401 and "no-store" in result.getheader("Cache-Control", "")
                and "Alan private studio" in result.getheader("WWW-Authenticate", "")
                and json.loads(result.read(256)) == {"error": "unauthorized"})
    except (OSError, http.client.HTTPException, ValueError):
        return False
    finally:
        conn.close()


if __name__ == "__main__":
    raise SystemExit(0 if check(os.environ.get("ALAN_STUDIO_ORIGIN", "")) else 1)
