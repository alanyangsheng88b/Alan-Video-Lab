"""Structural offline exit tests. Fixtures are not generated-character evidence."""
import hashlib
import io
import json
from pathlib import Path
import struct
import subprocess
import sys
import tempfile
import unittest
import warnings
import zipfile

from test_inspect_glb import fixture
from v4 import exit_package as ep

BASE = Path(__file__).resolve().parents[3]
ASSET = BASE / "public/models/Alan_textured.glb"
SHA = lambda data: hashlib.sha256(data).hexdigest()


def sample(uri=None, change=None):
    raw = fixture()
    n = struct.unpack_from("<I", raw, 12)[0]
    doc = json.loads(raw[20:20+n])
    doc.update(nodes=[{"mesh": 0}], scenes=[{"nodes": [0]}], scene=0)
    body = struct.pack("<9f", 0, 0, 0, 1, 0, 0, 0, 1, 0) + raw[28+n+36:]
    if uri:
        doc["images"] = [{"uri": uri}]
        doc["bufferViews"].pop()
        doc["buffers"][0]["byteLength"] = len(body := body[:60])
    if change:
        change(doc)
    meta = json.dumps(doc).encode()
    meta += b" " * (-len(meta) % 4)
    return (struct.pack("<4sIII4s", b"glTF", 2, 28+len(meta)+len(body), len(meta), b"JSON") +
            meta + struct.pack("<I4s", len(body), b"BIN\0") + body)


def png():
    src = fixture()
    doc = json.loads(src[20:20+struct.unpack_from("<I", src, 12)[0]])
    i = src.index(b"\x89PNG")
    return src[i:i+doc["bufferViews"][-1]["byteLength"]]


class ExitTests(unittest.TestCase):
    def setUp(self):
        d = tempfile.TemporaryDirectory()
        self.addCleanup(d.cleanup)
        self.folder = Path(d.name)
        self.model = self.folder / "local.glb"
        self.model.write_bytes(sample())
        self.archive = self.folder / "exit.zip"
        self.out = self.folder / "restored"
        self.job = {"status": "succeeded", "provider": "triposr-cpu",
                    "sourceSha256": "4"*64, "quality": "high", "checkpointSha256": "2"*64,
                    "metrics": {"sourceCommit": "1"*40, "weightRevision": "3"*40},
                    "artifact": {"sha256": SHA(sample()), "bytes": len(sample())},
                    "cookie": "do-not-serialize", "id": "private-job", "upload": "source.png"}

    def pack(self, **kwargs):
        return ep.pack(self.model, self.archive, **kwargs)

    def rewrite(self, transform):
        with zipfile.ZipFile(self.archive) as z:
            files = {k: z.read(k) for k in z.namelist()}
        transform(files)
        with zipfile.ZipFile(self.archive, "w") as z:
            for name, data in files.items():
                z.writestr(name, data)

    def test_pack_verify_after_removing_source(self):
        result = self.pack(receipt=self.job)
        self.assertEqual(result["sha256"], SHA(self.archive.read_bytes()))
        self.model.unlink()
        self.assertEqual(ep.verify(self.archive, expected_sha256=result["sha256"], output=self.out), result)
        self.assertEqual((self.out/"character.glb").read_bytes(), sample())
        manifest = json.loads((self.out/"manifest.json").read_bytes())
        self.assertEqual(manifest["provenance"]["sourceSha256"], self.job["sourceSha256"])
        self.assertEqual(manifest["provenance"]["sourceCommit"], "1"*40)
        self.assertEqual(manifest["present"], ["mesh", "textures"])
        for s in ["do-not-serialize", "private-job", "source.png", str(self.folder)]:
            self.assertNotIn(s, json.dumps(manifest))
        self.assertEqual(manifest["model"]["textureSha256"], [SHA(png())])

    def test_raw_receipt(self):
        r = {"provider": "TripoSR-CPU", "inputSha256": "a"*64, "glbSha256": SHA(sample()),
             "checkpoint": "f"*64, "sourceCommit": "0"*40, "rigged": False}
        self.assertEqual(self.pack(receipt=r)["manifest"]["provenance"]["sourceSha256"], "a"*64)

    def test_not_a_success_or_wrong_asset(self):
        for patch in [{"status": "running"}, {"artifact": {"sha256": "0"*64}},
                      {"sourceSha256": "oops"}, {"provider": "not allowed token"},
                      {"artifact": {"sha256": SHA(sample()), "bytes": 7}}]:
            with self.subTest(patch=patch), self.assertRaises(ValueError):
                self.pack(receipt=self.job | patch)
            self.assertFalse(self.archive.exists())

    def test_allow_exact_textures_only(self):
        (self.folder/"textures").mkdir()
        src = self.folder/"textures/front.png"
        src.write_bytes(png())
        self.model.write_bytes(sample("textures/front.png"))
        for declared in [[], ["textures/back.png"], ["textures/front.png", "textures/back.png"]]:
            with self.assertRaises(ValueError):
                self.pack(allow_textures=declared)
        self.pack(allow_textures=["textures/front.png"])
        src.unlink()
        ep.verify(self.archive, output=self.out)
        self.assertEqual((self.out/"textures/front.png").read_bytes(), png())
        self.assertEqual((self.out/"character.glb").read_bytes(), sample("textures/front.png"))
        self.rewrite(lambda files: files.pop("textures/front.png"))
        with self.assertRaises(ValueError):
            ep.verify(self.archive)

    def test_symlinked_directory_and_file(self):
        self.model.write_bytes(sample("textures/front.png"))
        hidden = self.folder/"other"
        hidden.mkdir()
        (hidden/"front.png").write_bytes(png())
        link = self.folder/"textures"
        link.symlink_to(hidden, target_is_directory=True)
        with self.assertRaises((OSError, ValueError)):
            self.pack(allow_textures=["textures/front.png"])
        link.unlink()
        link.mkdir()
        (link/"front.png").symlink_to(hidden/"front.png")
        with self.assertRaises((OSError, ValueError)):
            self.pack(allow_textures=["textures/front.png"])

    def test_no_untrusted_uri_or_extensions(self):
        for path in ["../a.png", "textures/../a.png", "data:image/png;base64,123", "x.png?foo",
                     "/tmp/a.png", "//example.com/x.png", "x%2Fy.png", "C:\\x.png", "con.png",
                     "https://example.com/p.png", "t.png#abc", "textures/t.png\x00.jpeg"]:
            self.model.write_bytes(sample(path))
            with self.subTest(path=path), self.assertRaises(ValueError):
                self.pack(allow_textures=[path])
        self.model.write_bytes(sample(change=lambda d: d.update(extensionsRequired=["custom_fetch"])))
        with self.assertRaises(ValueError):
            self.pack()

    def test_missing_or_forged_capability(self):
        for missing in ["skin", "morph", "animation", "blend", "gaussian", "cloth", "trained3DGS"]:
            with self.assertRaises(ValueError):
                self.pack(require=[missing])
        self.pack()
        with self.assertRaises(ValueError):
            ep.verify(self.archive, require=["skin"])
        def forge(files):
            meta = json.loads(files["manifest.json"])
            meta["present"].append("skin")
            files["manifest.json"] = json.dumps(meta).encode()
        self.rewrite(forge)
        with self.assertRaises(ValueError):
            ep.verify(self.archive, output=self.out)
        self.assertFalse(self.out.exists())

    def test_invalid_glb_and_omissions(self):
        for mutate in [lambda d: d["accessors"][0].update(count=5000),
                       lambda d: d["meshes"][0]["primitives"][0]["attributes"].update(POSITION=-1),
                       lambda d: d["buffers"][0].update(uri="https://example.test"),
                       lambda d: d["nodes"][0].update(children=[0]),
                       lambda d: d["nodes"][0].update(skin=0),
                       lambda d: d.update(animations=[{}]),
                       lambda d: d["scenes"][0].update(nodes=[])]:
            self.model.write_bytes(sample(change=mutate))
            with self.assertRaises(ValueError):
                self.pack()
        for bad in [sample()[:-4], b"not a glb"]:
            self.model.write_bytes(bad)
            with self.assertRaises(ValueError):
                self.pack()

    def test_no_overwrite_pin_or_extraction_before_validation(self):
        self.pack()
        with self.assertRaises(FileExistsError):
            self.pack()
        with self.assertRaises(ValueError):
            ep.verify(self.archive, expected_sha256="0"*64, output=self.out)
        self.assertFalse(self.out.exists())
        self.out.mkdir()
        (self.out/"character.glb").write_bytes(b"mine")
        with self.assertRaises(FileExistsError):
            ep.verify(self.archive, output=self.out)
        self.assertEqual((self.out/"character.glb").read_bytes(), b"mine")

    def test_reject_modified_archive(self):
        self.pack()
        clean = self.archive.read_bytes()
        for update in [lambda x: x.update({"../bad": b"escape"}),
                       lambda x: x.update({"raw.png": png()}),
                       lambda x: x.pop("character.glb"),
                       lambda x: x.update({"character.glb":sample()[:-1] + b"!"}),
                       lambda x: x.update({"manifest.json": b'{"spec":1,"spec":2}'})]:
            self.archive.write_bytes(clean)
            self.rewrite(update)
            with self.assertRaises(ValueError):
                ep.verify(self.archive, output=self.out)
            self.assertFalse(self.out.exists())
        self.archive.write_bytes(clean)
        with warnings.catch_warnings(), zipfile.ZipFile(self.archive, "a") as z:
            warnings.simplefilter("ignore")
            z.writestr("character.glb", sample())
        with self.assertRaises(ValueError):
            ep.verify(self.archive)

    def test_real_repo_asset_through_cli(self):
        script = Path(ep.__file__)
        def run(*args):
            return json.loads(subprocess.check_output([sys.executable, "-I", script, *args], cwd=self.folder))
        result = run("pack", ASSET, self.archive, "--require", "skin")
        self.assertEqual(result["manifest"]["model"]["skinJointCounts"], [65])
        self.assertNotIn("morph", result["manifest"]["present"])
        self.assertEqual(run("verify", self.archive, "--output", self.out, "--sha256", result["sha256"]), result)
        self.assertEqual((self.out/"character.glb").read_bytes(), ASSET.read_bytes())
        repeat = run("pack", ASSET, self.folder/"other.zip")
        self.assertEqual(repeat, result)
