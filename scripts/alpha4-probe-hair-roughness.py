"""Generate a private, non-default material probe for same-angle V11.3 review."""
import argparse
import copy
import hashlib
import json
import struct
from pathlib import Path

p = argparse.ArgumentParser(description=__doc__)
p.add_argument("original", type=Path)
p.add_argument("candidate", type=Path)
p.add_argument("sha256")
a = p.parse_args()
source = a.original.read_bytes()
if hashlib.sha256(source).hexdigest() != a.sha256:
    raise SystemExit("original SHA-256 mismatch")
magic, version, size, json_size, chunk = struct.unpack_from("<4sIII4s", source)
if (magic, version, size, chunk) != (b"glTF", 2, len(source), b"JSON"):
    raise SystemExit("unsupported GLB")
doc = json.loads(source[20:20 + json_size])
hair, = (m for m in doc["meshes"] if m.get("name") == "Alan_V113_SweptLocks")
brows, = (m for m in doc["meshes"] if m.get("name") == "Alan_V113_BrowFibres")
slots = {p["material"] for m in (hair, brows) for p in m["primitives"]}
slot, = slots
material = copy.deepcopy(doc["materials"][slot])
pbr = material["pbrMetallicRoughness"]
if material["name"] != "Alan_V113_CocoaGroom" or pbr["roughnessFactor"] != 0.57:
    raise SystemExit("unexpected V11.3 authoring material")
pbr["roughnessFactor"] = 0.63
for primitive in hair["primitives"]:
    primitive["material"] = len(doc["materials"])
doc["materials"].append(material)
text = json.dumps(doc, ensure_ascii=False, separators=(",", ":")).encode()
text += b" " * (-len(text) % 4)
binary = source[20 + json_size:]
data = struct.pack("<4sIII4s", b"glTF", 2, 20 + len(text) + len(binary), len(text), b"JSON") + text + binary
with a.candidate.open("xb") as f:
    f.write(data)
print("material-only probe SHA-256", hashlib.sha256(data).hexdigest())
