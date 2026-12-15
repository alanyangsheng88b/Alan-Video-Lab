"""Closed input/output envelopes for the CPU reconstruction service."""
import hashlib
import io
import json
import math
import struct
from pathlib import Path

from PIL import Image, ImageOps

MAX_BYTES = 10 * 1024**2
MAX_PIXELS = 12_000_000
MAX_OUTPUT = 64 * 1024**2
MIMES = {"image/png": "PNG", "image/jpeg": "JPEG", "image/webp": "WEBP"}


def sha256(path: Path):
    with path.open("rb") as f:
        return hashlib.file_digest(f, "sha256").hexdigest()


def normalize(data, mime, path, alpha):
    with Image.open(io.BytesIO(data), formats=[MIMES[mime]]) as image:
        w, h = image.size
        if min(w, h) < 32 or max(w, h) > 8192 or w * h > MAX_PIXELS:
            raise ValueError("size")
        if getattr(image, "n_frames", 1) != 1:
            raise ValueError("animation")
        rgba = ImageOps.exif_transpose(image).convert("RGBA")
        rgba.info.clear()  # drop EXIF, ICC and all PNG text fields
        low, high = rgba.getchannel("A").getextrema()
        if high == 0:
            raise ValueError("empty")
        if alpha and (low > 32 or high < 128):
            return False
        rgba.save(path, format="PNG", compress_level=1)
        return True


def inspect_glb(path: Path):
    """Reject malformed, untextured, external or oversized results, fail closed.

    This checks our own trusted adapter's output contract, not arbitrary uploaded GLBs.
    """
    if path.is_symlink() or not path.is_file():
        raise ValueError("not a regular asset")
    size = path.stat().st_size
    if size > MAX_OUTPUT:
        raise ValueError("size")
    with path.open("rb") as f:
        magic, version, length, n, kind = struct.unpack("<4sIII4s", f.read(20))
        if (magic, version, length, kind) != (b"glTF", 2, size, b"JSON") or n > 4 * 1024**2:
            raise ValueError("header")
        meta = json.loads(f.read(n))
        binary_size, kind = struct.unpack("<I4s", f.read(8))
        base = f.tell()
        if kind != b"BIN\0" or base + binary_size != size:
            raise ValueError("binary")
        if len(meta["buffers"]) != 1 or not 0 < meta["buffers"][0]["byteLength"] <= binary_size:
            raise ValueError("buffer")
        if any("uri" in x for x in meta["buffers"] + meta["images"]):
            raise ValueError("external")
        if meta.get("skins") or meta.get("animations"):
            raise ValueError("unexpected rig")

        def ref(seq, i):
            if type(i) is not int or i < 0:
                raise ValueError("reference")
            return seq[i]

        def region(i):
            view = ref(meta["bufferViews"], i)
            off, count = view.get("byteOffset", 0), view["byteLength"]
            if view.get("buffer", 0) != 0 or min(off, count) < 0 or off + count > binary_size:
                raise ValueError("view")
            return off, count, view.get("byteStride")

        def accessor(i, components, valid):
            item = ref(meta["accessors"], i)
            count = item["count"]
            c = item["componentType"]
            if item["type"] != components or c not in valid or count < 1 or count > 6_000_000:
                raise ValueError("accessor")
            width = {5126: 4, 5125: 4, 5123: 2, 5121: 1}[c] * {"VEC3": 3, "VEC2": 2, "SCALAR": 1}[components]
            offset, length, stride = region(item["bufferView"])
            start = item.get("byteOffset", 0)
            stride = stride or width
            if stride < width or start < 0 or start + (count - 1) * stride + width > length:
                raise ValueError("accessor overflow")
            return count, base + offset + start, stride, c

        triangles = 0
        image_ids = set()
        for mesh in meta["meshes"]:
            for prim in mesh["primitives"]:
                if prim.get("mode", 4) != 4:
                    raise ValueError("not triangles")
                pos = accessor(prim["attributes"]["POSITION"], "VEC3", (5126,))
                uv = accessor(prim["attributes"]["TEXCOORD_0"], "VEC2", (5126, 5123, 5121))
                if pos[0] != uv[0]:
                    raise ValueError("UV count")
                for num, offset, stride, c in [pos, uv]:
                    if c != 5126:
                        continue
                    for j in (0, num // 2, num - 1):
                        f.seek(offset + j * stride)
                        length = 12 if offset == pos[1] else 8
                        if not all(map(math.isfinite, struct.unpack("<" + "f" * (length//4), f.read(length)))):
                            raise ValueError("non-finite attribute")
                count = accessor(prim["indices"], "SCALAR", (5125, 5123, 5121))[0] if "indices" in prim else pos[0]
                if count % 3:
                    raise ValueError("indices")
                triangles += count // 3
                mat = ref(meta["materials"], prim["material"])
                tex_index = mat["pbrMetallicRoughness"]["baseColorTexture"]["index"]
                tex = ref(meta["textures"], tex_index)
                image_ids.add(tex["source"])
        if not 1 <= triangles <= 2_000_000:
            raise ValueError("triangle budget")
        for image_id in image_ids:
            img = ref(meta["images"], image_id)
            offset, length, _ = region(img["bufferView"])
            f.seek(base + offset)
            with Image.open(io.BytesIO(f.read(length)), formats=["PNG", "JPEG"]) as image:
                if img["mimeType"] != Image.MIME[image.format] or image.width * image.height > 4096**2:
                    raise ValueError("texture")
                image.load()
    return {"sha256": sha256(path), "bytes": size, "appearance": "embedded-uv",
            "triangles": triangles, "textures": len(image_ids)}
