#!/usr/bin/env python3
"""Bounded V5.3 adapter for the exact MLX TRELLIS native Gaussian ASCII exporter.

Original remains unchanged. Produces little-endian float32 alternate encoding,
no rescale, no recenter, no axis change, no reordering, pruning or quantization.
No generic ASN/raw coordinate/lift fallback. This is not an inference program.
"""
from pathlib import Path
import argparse
import hashlib
import json
import math
import os
import re
import stat
import struct
import tempfile
import time

FIELDS = "x y z nx ny nz f_dc_0 f_dc_1 f_dc_2 opacity scale_0 scale_1 scale_2 rot_0 rot_1 rot_2 rot_3".split()
FORMAT = struct.Struct("<17f")
LIMITS = {"desktop": (2_000_000, 160 * 1024**2), "mobile": (700_000, 96 * 1024**2)}
# Additional local input guard avoids unbounded ASCII ingestion. Actual
# backend never silently drops Gaussians to satisfy a screen-specific budget.
ASCII_BYTES = 320 * 1024**2
MAX_LINE = 1024
NUMBER = re.compile(rb"[+-]?(?:[0-9]+(?:\.[0-9]*)?|\.[0-9]+)(?:[eE][+-]?[0-9]+)?")
CAPS = (1e5, 1e5, 1e5, 2, 2, 2, 1000, 1000, 1000, 100, 25, 25, 25, 2, 2, 2, 2)

def convert(src, dst, profile="desktop"):
    start = time.monotonic()
    src, dst = Path(src), Path(dst)
    if dst.exists() or dst.is_symlink():
        raise FileExistsError(dst)
    tmp_path = None
    hash_in, hash_out = hashlib.sha256(), hashlib.sha256()
    limit_points, limit_bytes = LIMITS[profile]
    bytes_in = 0
    lo, hi = [math.inf] * 3, [-math.inf] * 3
    flags = os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK
    try:
        with os.fdopen(os.open(src, flags), "rb") as inp:
            s = os.fstat(inp.fileno())
            if not stat.S_ISREG(s.st_mode) or not 0 < s.st_size <= ASCII_BYTES:
                raise ValueError("input must be a bounded regular ASCII file")
            def line():
                nonlocal bytes_in
                b = inp.readline(MAX_LINE + 1)
                if len(b) > MAX_LINE or b and not b.endswith(b"\n"):
                    raise ValueError("overlong or unterminated line")
                bytes_in += len(b)
                if bytes_in > ASCII_BYTES:
                    raise ValueError("input exceeds ASCII byte limit")
                hash_in.update(b)
                return b.rstrip(b"\r\n")
            if line() != b"ply" or line() != b"format ascii 1.0":
                raise ValueError("expected TRELLIS MLX ASCII PLY")
            n = re.fullmatch(rb"element vertex ([1-9][0-9]{0,7})", line())
            if not n or int(n.group(1)) > limit_points:
                raise ValueError("vertex count missing or above device cap")
            count = int(n.group(1))
            props = ["property float " + f for f in FIELDS]
            if [line() for _ in props] != [p.encode() for p in props] or line() != b"end_header":
                raise ValueError("expected exact TRELLIS MLX float field order")
            head = "\n".join(["ply", "format binary_little_endian 1.0", f"element vertex {count}", *props, "end_header", ""]).encode("ascii")
            bytes_out = len(head) + count * FORMAT.size
            if bytes_out > limit_bytes:
                raise ValueError("binary output would exceed V5.3 byte cap")
            with tempfile.NamedTemporaryFile(dir=dst.parent, delete=False, prefix=".alan-trellis-") as out:
                tmp_path = Path(out.name)
                hash_out.update(head)
                out.write(head)
                for i in range(count):
                    words = line().split()
                    if len(words) != len(FIELDS) or any(not NUMBER.fullmatch(w) for w in words):
                        raise ValueError(f"record {i+1} has missing or invalid numbers")
                    vals = [float(x) for x in words]
                    if any(not math.isfinite(v) or abs(v)>cap for v, cap in zip(vals,CAPS)):
                        raise ValueError(f"record {i+1} violates V5.3 float bounds")
                    binary = FORMAT.pack(*vals)
                    reread = FORMAT.unpack(binary)
                    qn = sum(q*q for q in reread[-4:])
                    if not .01 < qn < 5:
                        raise ValueError(f"record {i+1} has an invalid quaternion")
                    for j in range(3):
                        lo[j], hi[j] = min(lo[j], reread[j]), max(hi[j], reread[j])
                    hash_out.update(binary)
                    out.write(binary)
                final = os.fstat(inp.fileno())
                if inp.read(1) or bytes_in != s.st_size or final.st_size != s.st_size or final.st_mtime_ns != s.st_mtime_ns or final.st_ctime_ns != s.st_ctime_ns:
                    raise ValueError("trailing bytes, incomplete records, or source mutation")
                out.flush()
                os.fsync(out.fileno())
        # No clobber at final publication, including a concurrent writer.
        os.link(tmp_path, dst)
    finally:
        if tmp_path is not None:
            tmp_path.unlink(missing_ok=True)
    return {"operation":"trellis-mlx-native-ascii-to-f32-le-v1","source_sha256":hash_in.hexdigest(),
            "output_sha256":hash_out.hexdigest(),"source_bytes":bytes_in,"output_bytes":bytes_out,
            "source_records":count,"output_records":count,"value_convention":"3DGS SH0, opacity logit, scale ln, quaternion wxyz",
            "axis_transform":"none (original export frame retained)","lo":lo,"hi":hi,
            "wall_seconds":time.monotonic()-start,"profile":profile}

if __name__ == "__main__":
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("source"); p.add_argument("target"); p.add_argument("--profile",choices=LIMITS,default="desktop")
    a=p.parse_args()
    print(json.dumps(convert(a.source,a.target,a.profile),indent=2,sort_keys=True))
