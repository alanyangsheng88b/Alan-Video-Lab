"""Cross-check actual embedded RGB bytes against signed inference receipt; never renders images."""
import argparse,hashlib,io,json,struct,sys
from pathlib import Path
from PIL import Image
p=argparse.ArgumentParser(description=__doc__)
p.add_argument('glb',type=Path);p.add_argument('receipt',type=Path);p.add_argument('source',type=Path);p.add_argument('role',choices=['neural','baseline'])
a=p.parse_args()
sha=lambda v:hashlib.sha256(v).hexdigest()
r=json.loads(a.receipt.read_bytes())
g=a.glb.read_bytes()
assert len(g)>=28 and g[:4]==b'glTF' and len(g)==struct.unpack_from('<I',g,8)[0]
assert sha(g)==r['glbSha256'] and sha(a.source.read_bytes())==(r.get('inputSha256') if a.role=='neural' else r.get('imageSha256'))
if a.role=='neural':
    assert r['provider']=='TripoSR-CPU' and r.get('rigged') is False
    # Recorded in the official-model runtime verification; the GLB is not a proof by itself.
    assert r['checkpoint']=='429e2c6b22a0923967459de24d67f05962b235f79cde6b032aa7ed2ffcd970ee'
    assert r['sourceCommit']=='107cefdc244c39106fa830359024f6a2f1c78871'
    n=struct.unpack_from('<I',g,12)[0]
    doc=json.loads(g[20:20+n])
    assert g[24+n:28+n]==b'BIN\0' and doc['images']
    assert not doc.get('skins') and not doc.get('animations')
    symbols=[]
    for im in doc['images']:
        v=doc['bufferViews'][im['bufferView']]
        off=28+n+v.get('byteOffset',0);ln=v['byteLength']
        assert 28+n<=off<off+ln<=len(g)
        p=g[off:off+ln]
        with Image.open(io.BytesIO(p)) as i:
            assert i.size==(r['textureSize'],r['textureSize'])
            rgb=i.convert('RGB').tobytes()
        symbols.append((sha(rgb),sha(p)))
    assert any(s[0]==r['textureRgbSha256'] for s in symbols), 'Decoded RGB does not match neural texture receipt'
    assert 0<r['coverageTexels']<=r['textureSize']**2
    summary={'inputSha256':r['inputSha256'],'glbSha256':r['glbSha256'],'checkpointSha256':r['checkpoint'],
       'rgbTextureSha256Proved':r['textureRgbSha256'],'embeddedTextureRecords':symbols,
       'coverageOfAtlas':r['coverageTexels']/r['textureSize']**2,
       'preprocessing':r.get('imageConditioning'),'sourceCommit':r['sourceCommit'],
       'runtimeProvenance':'Receipt cross-check, plus independent file validation; not inferred from file format alone.'}
else:
    assert r['provider']=='identity-cpu-mesh'
    summary={'inputSha256':r['imageSha256'],'glbSha256':r['glbSha256'],'settings':r.get('settings')}
print(json.dumps(summary,indent=2))
