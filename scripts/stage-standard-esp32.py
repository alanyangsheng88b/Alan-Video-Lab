#!/usr/bin/env python3
"""Build a private standard ESP32 candidate from an immutable owner archive.
Run with LEGACY_ELECTRONICS_DIR and a new OUTPUT_ELECTRONICS_DIR. No network.
The default output is intentionally not discoverable. --test-fixture produces
a separate browser-QA directory, never an approval or production receipt.
"""
import argparse
import copy
import hashlib
import json
from pathlib import Path
import struct

CLAUDE_SHA = '4fa0519ba35d887c6d2ed24bfa5c9cc7d437f95742c206cdbf34fee81d99e5d9'
DOT_SHA = '1994fcea39f5b84cc41407c51243569caebc8bc06dfb970dc1006ea9ee631521'
GUIDE = 'https://docs.espressif.com/projects/esp-dev-kits/en/latest/esp32s3/esp32-s3-devkitc-1/user_guide_v1.1.html'
SCHEMATIC = 'https://dl.espressif.com/dl/schematics/SCH_ESP32-S3-DevKitC-1_V1.1_20221130.pdf'
DRAWING = 'https://dl.espressif.com/dl/schematics/esp_idf/DXF_ESP32-S3-DevKitC-1_V1.1_20220429.pdf'
PREFIX = 'electronics.esp32-s3-devkitc-1-v1.1'
NAMES = {
    'pcb': 'Main printed circuit board', 'headerJ1': 'J1 pin header',
    'headerJ3': 'J3 pin header', 'module-passives': 'Module passive components',
    'antenna': '2.4 GHz PCB antenna', 'shield': 'Radio shield',
    'soc': 'ESP32-S3 system on chip', 'flash': 'Flash memory',
    'xtal': 'Crystal oscillator', 'module': 'ESP32-S3-WROOM-1 module',
    'cp2102': 'USB-to-UART bridge', 'ldo': '3.3 V regulator',
    'rgb': 'Addressable RGB LED', 'pwr': 'Power LED', 'boot': 'BOOT button',
    'rst': 'RESET button', 'usbUart': 'USB-to-UART Micro-USB',
    'usbOtg': 'Native USB Micro-USB', 'autoprog': 'Automatic boot/reset circuit',
    'esd': 'USB electrostatic discharge protection', 'passives': 'Board passives',
}
INTERNAL = {'module-passives','shield','soc','flash','xtal','antenna'}
TEACHING = {'module-passives','soc','flash','xtal','antenna','passives','pcb'}
ZH = {'module-passives':'模组外围器件（示意）','soc':'ESP32-S3 主控（示意）',
      'flash':'模组 Flash（示意）','xtal':'模组晶振（示意）'}
EXPLAIN = {
    'module-passives': '模组外围的无源元件为教学示意；内部实物位号、排布及封装未核实。',
    'soc': 'ESP32-S3 是模组内的主控。屏蔽罩下的封装和位置为教学示意，不是内部制造资料。',
    'flash': 'Flash 用于固件与数据；容量随模组具体后缀变化。模型不指定该封装的实际位置或丝印。',
    'xtal': '晶体为时钟系统提供参考。位置和外观为教学示意。',
    'antenna': 'WROOM-1 使用 PCB 天线，WROOM-1U 使用外接天线接口；铜箔形状只作示意，不可用于射频制作。',
    'pcb': '载板承载元件及互连。外形图尺寸为 62.74 × 25.40 mm；本展品不是制造 CAD，走线、焊盘和层叠不作实物证据。',
    'cp2102': 'v1.1 原理图 U3 为 CP2102N，将 J2 USB 转为串口，用于下载和串口通信。',
    'usbUart': 'J2 是 Micro-USB，经 CP2102N 转串口；不同于 J4 原生 USB。',
    'usbOtg': 'J4 是 Micro-USB，连接 ESP32-S3 原生 USB，GPIO20 为 D+，GPIO19 为 D−。',
    'rgb': '可寻址 RGB LED 由 GPIO38 驱动；初版的 GPIO48 不适用于 v1.1。',
}

def digest(data): return hashlib.sha256(data).hexdigest()
def sha(path): return digest(path.read_bytes())
def glb_parts(data):
    magic, ver, total, length, jtag = struct.unpack_from('<4sIIII', data)
    if (magic, ver, total, jtag) != (b'glTF', 2, len(data), 0x4E4F534A):
        raise ValueError('bad canonical source GLB framing')
    doc = json.loads(data[20:20+length])
    if any('uri' in row for k in ('buffers','images') for row in doc.get(k, [])):
        raise ValueError('canonical GLB must be self-contained')
    return doc, data[20+length:]
def pack(doc, buf):
    js = json.dumps(doc, separators=(',',':'), ensure_ascii=True).encode()
    js += b' ' * (-len(js)%4)
    return struct.pack('<4sIIII', b'glTF', 2, 20+len(js)+len(buf), len(js), 0x4E4F534A)+js+buf
def load(legacy_dir):
    manifest=json.loads((legacy_dir/'manifest.json').read_text())
    rows={r['id']:r for r in manifest['assets']}
    c, d=rows[PREFIX+'.claude'],rows[PREFIX+'.dot']
    for name,row,pin in [('claude',c,CLAUDE_SHA),('dot',d,DOT_SHA)]:
        if row['model']['sha256']!=pin or sha(legacy_dir/name/'model.glb')!=pin:
            raise ValueError('refusing unexpected legacy model '+name)
    return c,d
def build(legacy, out, fixture):
    if out.exists(): raise FileExistsError('choose a new output directory')
    c,d=load(legacy)
    glb,binary=glb_parts((legacy/'claude/model.glb').read_bytes())
    original=copy.deepcopy(glb)
    original_clips=[a['name'] for a in glb.get('animations',[])]
    if not {'explode','assemble'}.issubset(original_clips): raise ValueError('missing original clips')
    parts=[]
    dot_parts = {p['id']:p for p in d['parts']}
    for p in c['parts']:
        rid=p['id']; node=glb['nodes'][p['nodeIndex']]
        if node.get('extras',{}).get('assetPartId')!=rid: raise ValueError('node identity mismatch '+rid)
        node['extras']['selectionId']=rid  # resolve the archived module/module-passives pick collision
        part={'id':rid,'selectionId':rid,'nodeIndex':p['nodeIndex'],'parentId':'module' if rid in INTERNAL else ('pcb' if rid!='pcb' else None),
              'label':ZH.get(rid,p['label']),'labelEn':NAMES[rid],'explanation':EXPLAIN.get(rid,p['explanation']),
              'evidence':'teaching' if rid in TEACHING else 'official-documented','sources':[GUIDE,SCHEMATIC]}
        if rid in {'headerJ1','headerJ3'}:
            pins=p['pins']
            if pins!=dot_parts['j1' if rid=='headerJ1' else 'j3']['pins'] or len(pins)!=22:
                raise ValueError('archived pin tables disagree')
            part['pins']=pins
        parts.append(part)
    root=glb['nodes'][glb['scenes'][glb.get('scene',0)]['nodes'][0]]
    root['extras']['assetId']=PREFIX
    root['extras']['assetVersion']='1.1-standard.1'
    root['extras']['visualScope']='illustrative carrier-board model; not production CAD'
    for k in ('meshes','materials','textures','images','animations','accessors','bufferViews'):
        if original.get(k)!=glb.get(k): raise ValueError('original visual data changed: '+k)
    rendered=pack(glb,binary)
    poster=(legacy/'claude/assembled.webp').read_bytes()
    if digest(poster)!=c['thumbnail']['sha256']: raise ValueError('unexpected preview image')
    dest=out/'standard'/'esp32-s3-devkitc-1-v11'
    dest.mkdir(parents=True)
    for name,data in [('model.glb',rendered),('assembled.webp',poster)]: (dest/name).write_bytes(data)
    public_path='/electronics/standard/'+dest.name
    entry={'id':PREFIX,'version':'1.1-standard.1','title':'ESP32-S3-DevKitC-1 v1.1','visibility':'owner-only',
           'status':'verified' if fixture else 'candidate','fixture':fixture,'runtimeUnit':'m','upAxis':'Y',
           'keywords':['ESP32','ESP32-S3','开发板','MCU','乐鑫','微控制器'],
           'model':{'path':public_path+'/model.glb','sha256':digest(rendered),'bytes':len(rendered)},
           'thumbnail':{'path':public_path+'/assembled.webp','sha256':digest(poster),'bytes':len(poster)},
           'parts':parts,'capabilities':{'animationClips':original_clips,'circuitSimulation':False},
           'hardware':{'module':'ESP32-S3-WROOM-1','pcbOutlineMm':[62.74,25.40],
                       'headerPitchMm':2.54,'pinsPerHeader':22,'rgbGPIO':38,'sources':[GUIDE,SCHEMATIC,DRAWING]},
           'provenance':{'geometryFromArchivedRuntime':CLAUDE_SHA,'pinTableCrossReadArchivedRuntime':DOT_SHA,
                         'scope':'Derived candidate retains geometry, materials and clips; validated datasheet measurements are separate from visual mesh.'}}
    (dest.parent/'manifest.json').write_text(json.dumps({'schema':'electronics-asset-catalog/standard-v1','assets':[entry]},ensure_ascii=False,indent=2)+'\n')
    check, payload=glb_parts((dest/'model.glb').read_bytes())
    assert payload==binary and check['animations']==original['animations']
    print(json.dumps({'parts':len(parts),'sha256':entry['model']['sha256'],'bytes':len(rendered),'fixture':fixture,'status':entry['status']},ensure_ascii=False))

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('legacy',type=Path);parser.add_argument('output',type=Path)
    parser.add_argument('--test-fixture',action='store_true')
    args=parser.parse_args()
    build(args.legacy,args.output,args.test_fixture)
