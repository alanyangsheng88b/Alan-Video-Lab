import base64
import json
import struct
import tempfile
import unittest
from pathlib import Path

from inspect_glb import inspect


def fixture(has_uv=True, external=False):
    png = base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jDhQAAAAASUVORK5CYII=')
    bin_data = bytes(36 + 24) + png
    document = {"asset":{"version":"2.0"}, "buffers":[{"byteLength":len(bin_data)}],
                "bufferViews":[{"buffer":0,"byteOffset":0,"byteLength":36},
                               {"buffer":0,"byteOffset":36,"byteLength":24},
                               {"buffer":0,"byteOffset":60,"byteLength":len(png)}],
                "meshes":[{"primitives":[{"attributes":{"POSITION":0, **({"TEXCOORD_0":1} if has_uv else {})},
                                         "material":0}]}],
                "accessors":[{"bufferView":0,"componentType":5126,"count":3,"type":"VEC3"},
                             {"bufferView":1,"componentType":5126,"count":3,"type":"VEC2"}],
                "materials":[{"pbrMetallicRoughness":{"baseColorTexture":{"index":0}}}],
                "textures":[{"source":0}],
                "images":[{"uri":"https://example.com/texture.png"} if external else {"bufferView":2,"mimeType":"image/png"}]}
    raw = json.dumps(document).encode()
    raw += b' ' * (-len(raw) % 4)
    bin_data += bytes(-len(bin_data) % 4)
    return (struct.pack('<4sII', b'glTF', 2, 28 + len(raw) + len(bin_data)) +
            struct.pack('<I4s', len(raw), b'JSON') + raw +
            struct.pack('<I4s', len(bin_data), b'BIN\0') + bin_data)


class InspectTests(unittest.TestCase):
    def run_inspect(self, payload):
        with tempfile.TemporaryDirectory() as temp:
            p = Path(temp) / 'fixture.glb'
            p.write_bytes(payload)
            return inspect(p)

    def test_embedded_textured(self):
        info = self.run_inspect(fixture())
        self.assertEqual(info['textured_primitives'], 1)
        self.assertEqual(len(info['embedded_images']), 1)
        self.assertFalse(info['skins'])

    def test_missing_uv(self):
        with self.assertRaisesRegex(ValueError, 'no UVs'):
            self.run_inspect(fixture(has_uv=False))

    def test_external_image(self):
        with self.assertRaisesRegex(ValueError, 'not embedded'):
            self.run_inspect(fixture(external=True))

    def test_truncated(self):
        with self.assertRaisesRegex(ValueError, 'invalid GLB header'):
            self.run_inspect(fixture()[:-5])


if __name__ == '__main__':
    unittest.main()
