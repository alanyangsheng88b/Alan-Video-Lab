"""Audit a GLB as a self-contained static mesh. No source image contents are emitted."""
from __future__ import annotations

import argparse
import hashlib
import json
import struct
from pathlib import Path


def inspect(path: Path, require_texture: bool = True) -> dict:
    size = path.stat().st_size
    if not 32 <= size <= 256 * 1024 * 1024:
        raise ValueError("invalid GLB size")
    with path.open("rb") as stream:
        if struct.unpack("<4sII", stream.read(12)) != (b"glTF", 2, size):
            raise ValueError("invalid GLB header")
        length, chunk = struct.unpack("<I4s", stream.read(8))
        if chunk != b"JSON" or not 4 <= length <= min(size - 28, 8 * 1024 * 1024):
            raise ValueError("invalid GLB JSON chunk")
        document = json.loads(stream.read(length))
        data_len, chunk = struct.unpack("<I4s", stream.read(8))
        if chunk != b"BIN\0" or stream.tell() + data_len != size:
            raise ValueError("missing or malformed GLB binary data")
        bin_start = stream.tell()
        if len(document.get("buffers", [])) != 1 or document["buffers"][0].get("uri"):
            raise ValueError("self-contained GLB requires one embedded buffer")
        declared = document["buffers"][0]["byteLength"]
        if not 0 <= data_len - declared <= 3:
            raise ValueError("embedded buffer size disagrees with binary chunk")
        views = document.get("bufferViews", [])
        for view in views:
            start = view.get("byteOffset", 0)
            if view.get("buffer") != 0 or not (0 <= start < start + view["byteLength"] <= declared):
                raise ValueError("buffer view exceeds embedded buffer")
        accessors = document.get("accessors", [])
        materials = document.get("materials", [])
        images = document.get("images", [])
        textures = document.get("textures", [])
        image_info = []
        for img in images:
            if "uri" in img or not 0 <= img.get("bufferView", -1) < len(views):
                raise ValueError("image is not embedded")
            view = views[img["bufferView"]]
            stream.seek(bin_start + view.get("byteOffset", 0))
            payload = stream.read(view["byteLength"])
            mime = img.get("mimeType")
            valid = ((mime == "image/png" and payload.startswith(b"\x89PNG\r\n\x1a\n")) or
                     (mime == "image/jpeg" and payload.startswith(b"\xff\xd8\xff")) or
                     (mime == "image/webp" and payload[:4] == b"RIFF" and payload[8:12] == b"WEBP"))
            if not valid:
                raise ValueError("invalid texture signature")
            image_info.append({"mime": mime, "bytes": len(payload),
                               "sha256": hashlib.sha256(payload).hexdigest()})
        triangles = vertices = uv_primitives = textured_primitives = 0
        for mesh in document.get("meshes", []):
            for p in mesh.get("primitives", []):
                if p.get("mode", 4) != 4 or "POSITION" not in p.get("attributes", {}):
                    continue
                attrs = p["attributes"]
                pos = accessors[attrs["POSITION"]]
                if pos["type"] != "VEC3" or pos["count"] < 3:
                    raise ValueError("invalid vertex data")
                count = accessors[p["indices"]]["count"] if "indices" in p else pos["count"]
                if count < 3 or count % 3:
                    raise ValueError("invalid triangle count")
                triangles += count // 3
                vertices += pos["count"]
                if "TEXCOORD_0" in attrs:
                    uv = accessors[attrs["TEXCOORD_0"]]
                    if uv["type"] != "VEC2" or uv["count"] != pos["count"]:
                        raise ValueError("incompatible texture coordinates")
                    uv_primitives += 1
                if "material" not in p:
                    continue
                tex = materials[p["material"]].get("pbrMetallicRoughness", {}).get("baseColorTexture")
                if tex is not None:
                    if f'TEXCOORD_{tex.get("texCoord", 0)}' not in attrs:
                        raise ValueError("base color texture has no UVs")
                    source = textures[tex["index"]].get("source", -1)
                    if not 0 <= source < len(image_info):
                        raise ValueError("base color texture has no embedded image")
                    textured_primitives += 1
    if not triangles or (require_texture and not textured_primitives):
        raise ValueError("no usable textured triangular mesh" if require_texture else "no triangular mesh")
    with path.open("rb") as stream:
        sha = hashlib.file_digest(stream, "sha256").hexdigest()
    return {"sha256": sha, "bytes": size, "triangles": triangles, "vertex_accessor_count": vertices,
            "uv_primitives": uv_primitives, "textured_primitives": textured_primitives,
            "embedded_images": image_info, "skins": len(document.get("skins", [])),
            "animations": len(document.get("animations", [])),
            "scope": "Structural checks only; no likeness, rendering or rig quality claim."}


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("asset", type=Path)
    parser.add_argument("--allow-untextured", action="store_true")
    args = parser.parse_args()
    try:
        result = inspect(args.asset, require_texture=not args.allow_untextured)
    except (ValueError, KeyError, IndexError, struct.error) as exc:
        parser.error(str(exc))
    print(json.dumps(result, indent=2))


if __name__ == "__main__":
    main()
