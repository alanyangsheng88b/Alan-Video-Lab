"""Offline exit ZIP for Alan avatars. No network or third-party code is loaded.

Structural inventory, NOT a claim of likeness, animation quality or training.
An archive hash is an integrity pin only when obtained via a trusted channel.
"""
from __future__ import annotations

import argparse
import hashlib
import io
import json
import math
import os
from pathlib import Path
import re
import shutil
import stat
import struct
import zipfile

MIB = 1024 * 1024
LIMIT = 256 * MIB
MANIFEST = "manifest.json"
GLB = "character.glb"
CAPS = {MANIFEST: 256*1024, GLB: 128*MIB, "master.blend": 192*MIB,
        "surface.agb": 8*MIB, "cloth.pc2": 64*MIB}
SPEC = "alan-offline-avatar/1"
TOOL = "4.0.0-alpha.1"
SCOPE = ("Structural inventory, not a rig, expression, playback, visual or provenance certification. "
         "Blend and cloth are optional archival copies; AGB1 is surface sampling, not trained 3DGS or 4DGS.")


def check(condition, message):
    if not condition:
        raise ValueError(message)


def sha(data):
    return hashlib.sha256(data).hexdigest()


def encode(obj):
    return json.dumps(obj, ensure_ascii=True, allow_nan=False, sort_keys=True, separators=(",", ":")).encode()


def decode(data):
    def strict(pairs):
        out = dict(pairs)
        check(len(out) == len(pairs), "duplicate JSON key")
        return out
    obj = json.loads(bytes(data).decode("utf8"), object_pairs_hook=strict)
    check(isinstance(obj, dict), "expected a JSON object")
    encode(obj)  # reject non-finite values
    return obj


def texture_path(name):
    check(isinstance(name, str) and re.fullmatch(
        r"(?:textures/)?[A-Za-z0-9][A-Za-z0-9_-]{0,95}\.(?:png|jpeg|jpg|webp)", name) and
        not re.fullmatch(r"(?:CON|PRN|AUX|NUL|COM[0-9]|LPT[0-9])", Path(name).stem, re.I),
        "only portable relative texture filenames are supported")
    return name


def read_file(path, cap, *, relative_to=None):
    """Read one regular file. Resolve texture components beneath a trusted model directory."""
    path = Path(path)
    flags = os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK
    parent_fd = None
    try:
        if relative_to is not None:
            texture_path(path.as_posix())
            parent_fd = os.open(relative_to, flags | os.O_DIRECTORY)
            if len(path.parts) == 2:
                sub = os.open("textures", flags | os.O_DIRECTORY, dir_fd=parent_fd)
                os.close(parent_fd)
                parent_fd = sub
            path = path.name
        with os.fdopen(os.open(path, flags, dir_fd=parent_fd), "rb") as f:
            info = os.fstat(f.fileno())
            check(stat.S_ISREG(info.st_mode) and 0 < info.st_size <= cap, "invalid asset type or size")
            data = f.read(info.st_size + 1)
            check(len(data) == info.st_size, "asset length changed during read")
            return data
    finally:
        if parent_fd is not None:
            os.close(parent_fd)


def digest(value, n=64):
    check(isinstance(value, str) and re.fullmatch(r"[a-f0-9]{%d}" % n, value), "invalid provenance hash")
    return value


def provenance(receipt, data):
    """Copy only stable identifiers. Never copy raw jobs, login state, source paths or arbitrary settings."""
    if receipt is None:
        return {"kind": "unverified"}
    if "status" in receipt:
        check(receipt["status"] == "succeeded", "not a completed worker receipt")
        ref = receipt["artifact"]
        check(digest(ref["sha256"]) == sha(data) and ref.get("bytes", len(data)) == len(data),
              "worker result disagrees with GLB")
        metrics = receipt.get("metrics", {})
        out = {"kind": "worker", "sourceSha256": receipt["sourceSha256"]}
        for key in ("normalizedSha256", "viewSourceSha256", "checkpointSha256"):
            if key in receipt:
                out[key] = receipt[key]
    else:
        check(digest(receipt["glbSha256"]) == sha(data), "raw receipt disagrees with GLB")
        metrics = receipt
        out = {"kind": "provider", "sourceSha256": receipt["inputSha256"]}
        if "checkpoint" in receipt:
            out["checkpointSha256"] = receipt["checkpoint"]
    for key in ("sourceCommit", "weightRevision"):
        if key in metrics:
            out[key] = metrics[key]
    if "quality" in receipt:
        out["quality"] = receipt["quality"]
    out["provider"] = receipt["provider"]
    out["glbSha256"] = sha(data)
    return out


def check_origin(origin, data):
    if origin == {"kind": "unverified"}:
        return
    check(origin["kind"] in ("worker", "provider") and origin["glbSha256"] == sha(data),
          "provenance does not match GLB")
    digest(origin["sourceSha256"])
    check(origin["provider"] in {"TripoSR-CPU", "TripoSR-CUDA", "triposr-cpu", "triposr-cuda",
                                 "triposr-gpu", "identity-cpu-mesh"}, "unsupported provider id")
    if "quality" in origin:
        check(origin["quality"] in ("preview", "high", "standard", "quick", "low", "medium", "ultra",
                                    "fast", "balanced", "animation", "fidelity"), "invalid quality")
    for key in origin.keys() - {"kind", "provider", "quality", "sourceSha256", "glbSha256"}:
        check(key in ("normalizedSha256", "viewSourceSha256", "checkpointSha256", "sourceCommit", "weightRevision"),
              "unsupported provenance property")
        digest(origin[key], 40 if key in ("sourceCommit", "weightRevision") else 64)


def num(x, minimum=0):
    check(type(x) is int and x >= minimum, "invalid integer or reference")
    return x


def ref(seq, index):
    check(num(index) < len(seq), "reference out of range")
    return seq[index]


def fnv(data, value=2166136261):
    for b in data:
        value = ((value ^ b) * 16777619) & 0xffffffff
    return value


def check_agb(raw, topology):
    # Match the topology fingerprints and byte format of gaussian-binding.mjs.
    magic, count, size, checksum = struct.unpack_from("<4sIII", raw)
    end = 16 + size
    check(magic == b"AGB1" and 0 < count <= 300000 and end <= 262144 and
          end + count*16 == len(raw) and checksum == fnv(raw[16:]), "invalid AGB1")
    meta = decode(raw[16:end])
    check(meta["quality"] in ("low", "medium", "high", "ultra"), "invalid AGB1 quality")
    meshes = meta["meshes"]
    check(0 < len(meshes) <= 4096, "invalid AGB1 mesh count")
    bounds = []
    for name, signature, region in meshes:
        check(isinstance(name, str) and num(signature) in topology and num(region) <= 3,
              "AGB1 mesh not found in this GLB")
        bounds.append(topology[signature])
    for i, tri, x, y, w, h in struct.iter_unpack("<HIHH4xBB", memoryview(raw)[end:]):
        check(tri < ref(bounds, i) and x + y <= 65535 and w and h, "invalid AGB1 surface binding")
    return {"format": "AGB1", "count": count, "source": "procedural-mesh-bound",
            "check": "header, checksum, topology hashes and barycentrics; runtime pairing still required"}


def glb_parts(data):
    check(len(data) >= 32, "truncated GLB")
    magic, version, size, n, typ = struct.unpack_from("<4sIII4s", data)
    check((magic, version, size, typ) == (b"glTF", 2, len(data), b"JSON")
          and 0 < n <= min(8*MIB, size-28) and n % 4 == 0, "invalid GLB header")
    binary, kind = struct.unpack_from("<I4s", data, 20+n)
    check(binary + 28 + n == size and binary % 4 == 0 and kind == b"BIN\0", "invalid binary chunk")
    doc = decode(data[20:20+n])
    check(doc["asset"]["version"] == "2.0" and not doc.get("extensionsRequired"), "unsupported glTF profile")
    check(len(doc["buffers"]) == 1 and "uri" not in doc["buffers"][0], "external buffers forbidden")
    declared = num(doc["buffers"][0]["byteLength"], 1)
    check(0 <= binary-declared <= 3, "GLB buffer length mismatch")
    # Only allow image URIs. A nested extension must not introduce another resource.
    stack = [doc]
    images = {id(image) for image in doc.get("images", [])}
    while stack:
        obj = stack.pop()
        if isinstance(obj, dict):
            check("uri" not in obj or id(obj) in images, "unapproved URI")
            check(set(obj.get("extensions", {})) <= {"KHR_materials_unlit", "KHR_texture_transform",
                  "KHR_materials_ior", "KHR_materials_specular", "KHR_materials_clearcoat",
                  "KHR_materials_transmission", "KHR_materials_emissive_strength"}, "unsupported extension")
            stack.extend(obj.values())
        elif isinstance(obj, list):
            stack.extend(obj)
    return doc, memoryview(data)[28+n:28+n+declared]


def inventory(doc, binary, files):
    views = []
    for item in doc["bufferViews"]:
        start = num(item.get("byteOffset", 0))
        end = start + num(item["byteLength"], 1)
        check(num(item["buffer"]) == 0 and end <= len(binary), "invalid GLB buffer view")
        views.append((binary[start:end], num(item.get("byteStride", 0))))

    # Dense GLB v2 accessors in the worker's uncompressed export profile.
    acc = []
    for a in doc["accessors"]:
        length = num(a["count"], 1)
        kind = {5120:"b", 5121:"B", 5122:"h", 5123:"H", 5125:"I", 5126:"f"}[a["componentType"]]
        width = struct.calcsize("<"+kind) * {"SCALAR":1, "VEC2":2, "VEC3":3, "VEC4":4, "MAT4":16}[a["type"]]
        buf, stride = ref(views, a["bufferView"])
        base = num(a.get("byteOffset", 0))
        stride = stride or width
        check("sparse" not in a and width <= stride <= 252 and base+(length-1)*stride+width <= len(buf),
              "unsupported or overflowing accessor")
        acc.append((length, a["type"], kind, buf[base:], stride))

    def attr(i, shape=None, kinds="bBhHIf", count=None):
        a = ref(acc, i)
        check((shape is None or a[1] == shape) and a[2] in kinds and (count is None or a[0] == count),
              "invalid mesh or animation attribute")
        return a

    hashes = []
    external = set()
    for image in doc.get("images", []):
        if "uri" in image:
            check("bufferView" not in image, "ambiguous texture")
            name = texture_path(image["uri"])
            external.add(name)
            check(name in files, "missing authorized texture")
            data = files[name]
            mime = "image/" + {"png":"png","jpg":"jpeg","jpeg":"jpeg","webp":"webp"}[name.split(".")[-1]]
            check(image.get("mimeType", mime) == mime, "texture extension mismatch")
        else:
            data, _ = ref(views, image["bufferView"])
            mime = image["mimeType"]
        check((mime == "image/png" and data[:8] == b"\x89PNG\r\n\x1a\n") or
              (mime == "image/jpeg" and data[:3] == b"\xff\xd8\xff") or
              (mime == "image/webp" and data[:4] == b"RIFF" and data[8:12] == b"WEBP"), "bad texture signature")
        hashes.append(sha(data))
    check(external == files.keys() - CAPS.keys(), "texture list differs from GLB")
    for texture in doc.get("textures", []):
        ref(hashes, texture["source"])
    nodes = doc["nodes"]
    pending = list(ref(doc["scenes"], doc.get("scene", 0))["nodes"])
    active = set()
    while pending:
        i = pending.pop()
        node = ref(nodes, i)
        check(i not in active, "scene cycle or repeated node")
        active.add(i)
        pending.extend(node.get("children", []))

    triangles = vertices = morphs = 0
    applied_images, skins, topology = set(), {}, {}
    for i in active:
        node = nodes[i]
        if "skin" in node:
            skin = ref(doc["skins"], node["skin"])
            joints = skin["joints"]
            check("mesh" in node and joints and len(set(joints)) == len(joints)
                  and all(num(j) in active for j in joints), "invalid skin")
            skins[node["skin"]] = len(joints)
            if "inverseBindMatrices" in skin:
                attr(skin["inverseBindMatrices"], "MAT4", "f", len(joints))
        if "mesh" not in node:
            continue
        for p in ref(doc["meshes"], node["mesh"])["primitives"]:
            check(p.get("mode", 4) == 4, "expected triangles")
            attrs = p["attributes"]
            n, _, _, positions, stride = attr(attrs["POSITION"], "VEC3", "f")
            vertices += n
            check(vertices <= 6000000, "vertex budget exceeded")
            if "skin" in node:
                attr(attrs["JOINTS_0"], "VEC4", "BH", n)
                attr(attrs["WEIGHTS_0"], "VEC4", "fBH", n)
            for target in p.get("targets", []):
                attr(target["POSITION"], "VEC3", "f", n)
            morphs = max(morphs, len(p.get("targets", [])))
            if "material" in p:
                mat = ref(doc["materials"], p["material"])
                pbr = mat.get("pbrMetallicRoughness", {})
                for key, source in (("baseColorTexture", pbr), ("metallicRoughnessTexture", pbr),
                                    ("normalTexture", mat), ("emissiveTexture", mat), ("occlusionTexture", mat)):
                    if key not in source:
                        continue
                    tex = source[key]
                    coord = tex.get("extensions", {}).get("KHR_texture_transform", {}).get(
                        "texCoord", tex.get("texCoord", 0))
                    attr(attrs[f"TEXCOORD_{num(coord)}"], "VEC2", "fBH", n)
                    applied_images.add(ref(doc["textures"], tex["index"])["source"])
            if "indices" in p:
                size, _, kind, buf, step = attr(p["indices"], "SCALAR", "BHI")
                indices = (struct.unpack_from("<"+kind, buf, j*step)[0] for j in range(size))
            else:
                size, indices = n, range(n)
            triangles += size // 3
            check(size % 3 == 0 and triangles <= 2000000, "triangle count or budget")
            signature = 2166136261
            agb = "surface.agb" in files
            for j in range(n):
                pos = positions[j*stride:j*stride+12]
                check(all(map(math.isfinite, struct.unpack("<3f", pos))), "non-finite position")
                if agb:
                    signature = fnv(pos, signature)
            for index in indices:
                check(index < n, "triangle outside geometry")
                if agb:
                    signature = fnv(struct.pack("<I", index), signature)
            if agb:
                topology[signature] = size // 3
    check(triangles and applied_images, "no visible textured mesh")
    clips = doc.get("animations", [])
    for clip in clips:
        check(clip["channels"], "empty animation")
        for channel in clip["channels"]:
            sampler = ref(clip["samplers"], channel["sampler"])
            target = channel["target"]
            check(num(target["node"]) in active and target["path"] in
                  ("translation", "rotation", "scale", "weights"), "invalid animation target")
            attr(sampler["input"], "SCALAR", "f")
            attr(sampler["output"], kinds="f")
    return {"triangles": triangles, "skinJointCounts": sorted(skins.values()),
            "maxMorphSlots": morphs, "clipCount": len(clips), "textureSha256": hashes}, topology


def manifest(files, origin, require):
    check_origin(origin, files[GLB])
    doc, binary = glb_parts(files[GLB])
    model, topology = inventory(doc, binary, files)
    present = ["mesh", "textures"]
    for key, label in (("skinJointCounts", "skin"), ("maxMorphSlots", "morph"), ("clipCount", "animation")):
        if model[key]:
            present.append(label)
    if "master.blend" in files:
        blend = files["master.blend"]
        check(len(blend) > 12 and re.match(rb"BLENDER[-_][vV][0-9]{3}", blend), "expected uncompressed Blender file")
        present.append("blend")
    if "cloth.pc2" in files:
        data = files["cloth.pc2"]
        magic, version, points, start, step, frames = struct.unpack_from("<12siiffi", data)
        check(magic == b"POINTCACHE2\0" and version == 1 and math.isfinite(start) and
              math.isfinite(step) and step > 0 and points > 0 and frames > 0 and
              len(data) == 32 + 12*points*frames, "invalid PC2 cache")
        present.append("cloth")
    if "surface.agb" in files:
        model["surface"] = check_agb(files["surface.agb"], topology)
        present.append("gaussian")
    check(set(require) <= set(present), "required component missing")
    return {"spec": SPEC, "toolVersion": TOOL, "scope": SCOPE, "provenance": origin,
            "model": model, "present": present, "files": {
                name: {"bytes": len(data), "sha256": sha(data)} for name, data in files.items()}}


def serialize(files, meta):
    # A fixed storage profile avoids compression bombs and ambiguous ZIP operations.
    stream = io.BytesIO()
    with zipfile.ZipFile(stream, mode="w", compression=zipfile.ZIP_STORED) as z:
        for name in sorted([*files, MANIFEST]):
            member = zipfile.ZipInfo(name)
            member.create_system = 3
            member.external_attr = (stat.S_IFREG | 0o600) << 16
            z.writestr(member, encode(meta) if name == MANIFEST else files[name])
    check(stream.tell() <= LIMIT, "exit ZIP exceeds budget")
    return stream.getvalue()


def read_zip(data):
    check(len(data) >= 22, "truncated ZIP")
    magic, first, last, local, total, size, offset, comment = struct.unpack_from("<4s4H2IH", data, len(data)-22)
    check(magic == b"PK\x05\x06" and first == last == comment == 0 and local == total and
          2 <= total <= 40 and size <= 8192 and size + offset == len(data)-22, "invalid ZIP directory")
    files = {}
    with zipfile.ZipFile(io.BytesIO(data)) as z:
        entries = z.infolist()
        check(len(entries) == total and len({x.filename.casefold() for x in entries}) == total,
              "duplicate or inconsistent ZIP directory")
        check(sum(x.file_size for x in entries) <= LIMIT, "unpacked budget exceeded")
        for entry in entries:
            name = entry.filename
            if name not in CAPS:
                texture_path(name)
            check(name == entry.orig_filename and stat.S_ISREG(entry.external_attr >> 16) and
                  0 < entry.file_size <= CAPS.get(name, 32*MIB) and
                  entry.compress_type == zipfile.ZIP_STORED and entry.file_size == entry.compress_size and
                  not entry.flag_bits and not entry.extra, "unsupported ZIP member")
            files[name] = z.read(entry)
    return files


def validate(data, require):
    files = read_zip(data)
    stored = files.pop(MANIFEST)
    meta = manifest(files, decode(stored)["provenance"], require)
    check(stored == encode(meta), "manifest, content or capability mismatch")
    # Reject unindexed local members, alternate headers, prepended payloads and duplicate metadata.
    check(serialize(files, meta) == data, "archive differs from deterministic exit ZIP profile")
    files[MANIFEST] = stored
    return files, {"sha256": sha(data), "manifest": meta}


def checked(fn):
    def wrapped(*args, **kwargs):
        try:
            return fn(*args, **kwargs)
        except (IndexError, TypeError, KeyError, AttributeError, RecursionError, OverflowError,
                struct.error, zipfile.BadZipFile, NotImplementedError) as exc:
            raise ValueError("malformed asset or receipt") from exc
    return wrapped


def write_new(path, data):
    with os.fdopen(os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), "wb") as f:
        try:
            f.write(data)
            f.flush()
        except OSError:
            path.unlink(missing_ok=True)
            raise


@checked
def pack(model, output, *, receipt=None, allow_textures=(), blend=None, gaussian=None, cloth=None, require=()):
    """Write to a new path only. Model input must be an authorized asset, never a raw user upload."""
    model = Path(model)
    data = read_file(model, CAPS[GLB])
    origin = provenance(receipt, data)
    check_origin(origin, data)
    doc, _ = glb_parts(data)
    allowed = [texture_path(n) for n in allow_textures]
    names = {texture_path(im["uri"]) for im in doc.get("images", []) if "uri" in im}
    check(set(allowed) == names and len({name.casefold() for name in allowed}) == len(allowed)
          and len(allowed) <= 32, "external textures need an exact, explicit allow-list")
    files = {GLB: data}
    room = LIMIT - len(data)
    for name in allowed:
        files[name] = read_file(name, min(room, 32*MIB), relative_to=model.parent)
        room -= len(files[name])
    for name, path in [("master.blend", blend), ("surface.agb", gaussian), ("cloth.pc2", cloth)]:
        if path is not None:
            files[name] = read_file(path, min(room, CAPS[name]))
            room -= len(files[name])
    meta = manifest(files, origin, require)
    archive = serialize(files, meta)
    # Read back the generated container before publishing it.
    check(len(encode(meta)) <= CAPS[MANIFEST] and read_zip(archive) == {**files, MANIFEST: encode(meta)},
          "roundtrip mismatch")
    write_new(Path(output), archive)
    return {"sha256": sha(archive), "manifest": meta}


@checked
def verify(archive, *, expected_sha256=None, output=None, require=()):
    """Check every member before making a fresh, private output directory under a trusted parent."""
    data = read_file(archive, LIMIT)
    if expected_sha256 is not None:
        check(digest(expected_sha256) == sha(data), "archive SHA-256 mismatch")
    files, result = validate(data, require)
    if output is not None:
        dest = Path(output)
        dest.mkdir(mode=0o700, exist_ok=False)
        try:
            if any(n.startswith("textures/") for n in files):
                (dest/"textures").mkdir(mode=0o700)
            for name, payload in files.items():
                write_new(dest/name, payload)
        except BaseException:
            shutil.rmtree(dest)
            raise
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    sub = parser.add_subparsers(dest="action", required=True)
    p = sub.add_parser("pack")
    p.add_argument("model")
    p.add_argument("output")
    p.add_argument("--receipt", type=Path, help="completed worker status JSON or native TripoSR receipt")
    p.add_argument("--allow-texture", action="append", default=[], dest="allow_textures")
    for name in ("blend", "gaussian", "cloth"):
        p.add_argument("--"+name, type=Path)
    v = sub.add_parser("verify")
    v.add_argument("archive")
    v.add_argument("--sha256", dest="expected_sha256", help="archive hash from a separate trusted record")
    v.add_argument("--output", help="unpack only after verification; destination must not exist")
    for command in (p, v):
        command.add_argument("--require", action="append", default=[],
                             choices=["skin", "morph", "animation", "blend", "gaussian", "cloth"])
    args = vars(parser.parse_args())
    action = args.pop("action")
    try:
        if args.get("receipt") is not None:
            args["receipt"] = decode(read_file(args["receipt"], 128*1024))
        print(json.dumps((pack if action == "pack" else verify)(**args), indent=2))
    except (OSError, ValueError) as exc:
        parser.error(type(exc).__name__ if isinstance(exc, OSError) else str(exc))


if __name__ == "__main__":
    main()
