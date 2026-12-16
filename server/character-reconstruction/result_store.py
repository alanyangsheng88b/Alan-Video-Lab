"""Optional single-owner restart recovery for verified completed bytes only."""
import hashlib
import hmac
import json
import math
import os
import stat
import shutil
import time

from assets import MAX_OUTPUT, inspect_glb

RETENTION = "persist-completed-v1"
RECORD = "complete.json"
MAX_RECORD = 32 * 1024


def _encoded(record):
    return json.dumps(record, sort_keys=True, separators=(",", ":"), allow_nan=False).encode()


def _tag(token, payload):
    return hmac.digest(token.encode(), b"alan-complete-v1\x00" + _encoded(payload), "sha256").hex()


def _sync(path):
    fd = os.open(path, os.O_RDONLY | os.O_NOFOLLOW)
    try:
        os.fsync(fd)
    finally:
        os.close(fd)


def _private_file(path):
    st = path.lstat()
    return stat.S_ISREG(st.st_mode) and not st.st_mode & 0o077 and st.st_uid == os.getuid()


def save(source, path, state, cfg):
    """Called after all source files have been removed and the GLB validated."""
    model = path / "model.glb"
    if set(os.listdir(source)) != {"model.glb"}:
        raise ValueError("Unexpected completed job files")
    path.mkdir(mode=0o700)
    model_source = source / "model.glb"
    if not _private_file(model_source):
        raise ValueError("Missing verified asset")
    with model_source.open("rb") as original, os.fdopen(
        os.open(model, os.O_WRONLY | os.O_CREAT | os.O_EXCL | os.O_NOFOLLOW, 0o600), "wb"
    ) as retained:
        shutil.copyfileobj(original, retained)
    if inspect_glb(model) != state["artifact"]:
        raise ValueError("Copied result no longer matches its receipt")
    completed = time.time()
    payload = {"completed": completed, "expires": completed + min(cfg.ttl, 3600), "state": state}
    envelope = _encoded({"payload": payload, "hmac": _tag(cfg.token, payload)})
    if len(envelope) > MAX_RECORD:
        raise ValueError("Oversized job record")
    pending = path / "complete.pending"
    _sync(model)
    with os.fdopen(os.open(pending, os.O_WRONLY | os.O_CREAT | os.O_EXCL | os.O_NOFOLLOW, 0o600), "wb") as f:
        f.write(envelope)
        f.flush()
        os.fsync(f.fileno())
    pending.replace(path / RECORD)
    _sync(path)
    _sync(path.parent)


def recover(path, cfg):
    """Recover only atomic success records this owner authenticated before restart."""
    if path.is_symlink() or not path.is_dir() or path.stat().st_uid != os.getuid() or path.stat().st_mode & 0o077:
        return None
    model, receipt = path / "model.glb", path / RECORD
    if set(os.listdir(path)) != {"model.glb", RECORD} or not _private_file(receipt) or not _private_file(model):
        return None
    with receipt.open("rb") as f:
        encoded = f.read(MAX_RECORD + 1)
    if len(encoded) > MAX_RECORD:
        return None
    envelope = json.loads(encoded)
    payload, tag = envelope["payload"], envelope["hmac"]
    if type(tag) is not str or not hmac.compare_digest(tag, _tag(cfg.token, payload)):
        return None
    now = time.time()
    completed, expiry = float(payload["completed"]), float(payload["expires"])
    if not (math.isfinite(completed) and math.isfinite(expiry) and
            completed <= now < expiry <= completed + 3600):
        return None
    end = min(expiry, completed + cfg.ttl)
    if end <= now:
        return None
    state = payload["state"]
    if (state["id"] != path.name[4:] or state["status"] != "succeeded" or
        state["retention"] != RETENTION or inspect_glb(model) != state["artifact"]):
        return None
    # Recompute after decoding the GLB; validation cannot extend retention.
    remaining = end - time.time()
    return (state, time.monotonic() + remaining) if remaining > 0 else None


def read_model(path, expected):
    """Return only the exact validated bytes, including after a host-side change."""
    fd = os.open(path, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
    with os.fdopen(fd, "rb") as f:
        if not stat.S_ISREG(os.fstat(f.fileno()).st_mode):
            raise ValueError("Unexpected asset type")
        data = f.read(MAX_OUTPUT + 1)
    if (len(data) > MAX_OUTPUT or len(data) != expected["bytes"] or
        not hmac.compare_digest(hashlib.sha256(data).hexdigest(), expected["sha256"])):
        raise ValueError("Stored model no longer matches its receipt")
    return data

def purge(path, durable):
    # Invalidate a durable receipt before removing the tree. After a crash
    # between these operations, startup can only purge, never restore.
    if durable and path.is_dir() and not path.is_symlink():
        (path / RECORD).unlink(missing_ok=True)
        _sync(path)
    if path.exists():
        shutil.rmtree(path)
    if durable:
        _sync(path.parent)
