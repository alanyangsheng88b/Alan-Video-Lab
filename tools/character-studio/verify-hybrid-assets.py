"""Audits owner-supplied GLB contracts and actual position deltas. No networking."""
from __future__ import annotations

import argparse
import hashlib
import json
import math
from pathlib import Path
import struct


def read_glb(path):
    raw = path.read_bytes()
    magic, version, length = struct.unpack_from('<4sII', raw)
    assert (magic, version, length) == (b'glTF', 2, len(raw)), path.name
    js_len, kind = struct.unpack_from('<I4s', raw, 12)
    assert kind == b'JSON'
    tree = json.loads(raw[20:20 + js_len])
    offset = 20 + js_len
    size, kind = struct.unpack_from('<I4s', raw, offset)
    assert kind == b'BIN\0' and size <= len(raw) - offset - 8
    return raw, tree, memoryview(raw)[offset + 8:offset + 8 + size]


def validated_positions(doc, binary, idx):
    a = doc['accessors'][idx]
    assert a['type'] == 'VEC3' and a['componentType'] == 5126
    view = doc['bufferViews'][a['bufferView']] if 'bufferView' in a else None
    if view is not None:
        assert view.get('buffer', 0) == 0
        start = view.get('byteOffset', 0) + a.get('byteOffset', 0)
        stride = view.get('byteStride', 12)
        end = start + max(0, a['count'] - 1) * stride + 12
        assert stride >= 12 and end <= view.get('byteOffset', 0) + view['byteLength']
        for i in range(a['count']):
            yield struct.unpack_from('<3f', binary, start + i * stride)
    if 'sparse' in a:
        s = a['sparse']
        sv = s['values']
        v = doc['bufferViews'][sv['bufferView']]
        start = v.get('byteOffset', 0) + sv.get('byteOffset', 0)
        assert start + s['count'] * 12 <= v.get('byteOffset',0) + v['byteLength']
        for i in range(s['count']):
            yield struct.unpack_from('<3f', binary, start+i*12)


def check(path, manifest, expected=None):
    source, doc, binary = read_glb(path)
    digest = hashlib.sha256(source).hexdigest()
    if expected:
        assert digest == expected, path.name
    assert not any('uri' in x and not x['uri'].startswith('data:') for x in doc.get('images',[])+doc.get('buffers',[])), 'external resource URI'
    nodes = doc['nodes']
    wanted=set(manifest['channels'])
    assert len(wanted) == 52
    assert len(doc['skins']) >= 1
    rigs=[{nodes[j]['name'] for j in s['joints']} for s in doc['skins']]
    assert len(rigs[0]) == 65 and all(r == rigs[0] for r in rigs)
    peaks = dict.fromkeys(wanted, 0.0)
    count = 0
    for mesh in doc['meshes']:
        names = mesh.get('extras', {}).get('targetNames', [])
        for part in mesh['primitives']:
            a = doc['accessors'][part.get('indices',part['attributes']['POSITION'])]
            if part.get('mode',4) == 4:
                count += a['count'] // 3
            targets = part.get('targets', [])
            if targets:
                assert len(targets) == len(names), mesh.get('name')
            for name, t in zip(names, targets):
                if name not in wanted or 'POSITION' not in t:
                    continue
                peak = peaks[name]
                for v in validated_positions(doc, binary, t['POSITION']):
                    assert all(math.isfinite(x) for x in v), name
                    peak = max(peak, abs(v[0]), abs(v[1]), abs(v[2]))
                peaks[name] = peak
    count_active = sum(p > 1e-6 for p in peaks.values())
    assert count_active == 52, [n for n, p in peaks.items() if p <= 1e-6]
    return {'filename': path.name,'sha256':digest,'bones':65,'activeFaceChannels':count_active,
            'indexedTriangleCount':count,'bytes':len(source),'peakComponentDeltaMeters':{
                'min':min(peaks.values()), 'max':max(peaks.values())},'embeddedImages':len(doc.get('images',[]))}


def main():
    p=argparse.ArgumentParser()
    p.add_argument('catalog',type=Path)
    p.add_argument('candidate',nargs='*',type=Path)
    args=p.parse_args()
    m=json.loads(args.catalog.read_text(encoding='utf8'))
    originals={}
    for k in ('low','medium','closeup'):
        row=m['models'][k]
        originals[k]=check(args.catalog.parent/Path(row['url']).name,m,row['sha256'])
    print(json.dumps({'scope':'shape POSITION deltas and original bind skeleton, not semantic/visual fidelity',
                      'originals':originals,'candidates':[check(f,m) for f in args.candidate]},indent=2))


if __name__=='__main__':
    main()
