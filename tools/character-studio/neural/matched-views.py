"""Proof plate from directly decoded source and Blender PNGs; never substitutes missing views."""
import argparse,hashlib,json,os
from pathlib import Path
from PIL import Image,ImageDraw,ImageFont
os.umask(0o077)
p=argparse.ArgumentParser(description=__doc__)
p.add_argument('--source',type=Path,required=True)
p.add_argument('--neural',type=Path,required=True)
p.add_argument('--baseline',type=Path)
p.add_argument('--out',type=Path,required=True)
a=p.parse_args()
a.out.mkdir(mode=0o700,exist_ok=False)
as_sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
src_sha=as_sha(a.source)
font='/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc'
def t(draw,xy,s,size,c):
    draw.text(xy,s,font=ImageFont.truetype(font,size,index=2),fill=c)
def load(path,expected):
    r=json.loads(path.read_bytes())
    assert r['sourceSha256']==src_sha, 'not the same original uploaded input bytes'
    assert r['declaredProvider']==expected and r['status']=='import-reopened-and-rendered'
    assert r['views']['evaluatedDisplayedHeightUnits']==1.0
    assert abs(r['views']['normalizedGroundOffset']-.0002)<1e-6
    keys=['front','quarter','side','back']
    u={}
    for v in r['views']['captures']:
        frame=path.parent/v['file']
        assert frame.name in {k+'.png' for k in keys} and as_sha(frame)==v['sha256'], 'bad render digest'
        u[frame.stem]=Image.open(frame).convert('RGB')
    assert set(u)==set(keys)
    return r,u
rr,ri=load(a.neural,'triposr')
if a.baseline:
    bb,bi=load(a.baseline,'v25-independent-cpu')
    same_fields=('fixedWorld','orthographicSize','resolution','samples','denoise','sourceUpAfterGlbImport','displayRecipe')
    assert all(rr['views'][k]==bb['views'][k] for k in same_fields),f'Unmatched rendering parameters: {same_fields}'
    assert [v['azimuthDegrees'] for v in rr['views']['captures']]==[v['azimuthDegrees'] for v in bb['views']['captures']]
    def box(path,r):
        a=r['views']['mask']
        f=path.parent/a['file']
        assert as_sha(f)==a['sha256']
        i=Image.open(f).convert('RGBA').getchannel('A').point(lambda x: 255 if x>=128 else 0)
        return i.getbbox()
    bneural=box(a.neural,rr);bold=box(a.baseline,bb)
    assert bneural and bold,'Invalid actual alpha'
    both_heights=[bneural[3]-bneural[1],bold[3]-bold[1]]
    assert abs(both_heights[0]-both_heights[1])<=max(both_heights)*.025, ('True pixel height mismatch',both_heights)
    assert abs(bneural[3]-bold[3])<=9, ('Not consistent visible floor height',bneural,bold)

else:
    bb,bi=None,None
size=340
source_width=295
margin=18
cols=4
width=margin*2+source_width+cols*size
y0=103
height=y0+(size+62)*(2 if bb else 1)+53
im=Image.new('RGB',(width,height),(17,24,36))
dr=ImageDraw.Draw(im)
t(dr,(20,12),'Alan V3 · A 阶段：真实网格四视角',27,(228,242,250))
t(dr,(20,52),'同一合成原图；Blender CPU 同焦距、同灯光。统一高度只用于排版；不把姿势或背面视作已匹配。',16,(176,193,211))
source=Image.open(a.source).convert('RGBA')
source.thumbnail((source_width-25,size+100),Image.Resampling.LANCZOS)
u=margin+(source_width-source.width)//2
im.paste(source,(u,y0+42),source)
t(dr,(u,y0+5),'输入：同一授权合成图',17,(193,225,224))
rows=[(ri,'V3 · TripoSR 原始网格，未绑定',rr)]
if bi: rows.append((bi,'V2.5 · 独立程序化模型，已绑定但仅显示基准姿势',bb))
for j,(images,caption,rec) in enumerate(rows):
    y=y0+j*(size+62)
    t(dr,(source_width+margin+6,y+3),caption,20,(143,229,232) if j==0 else (197,211,244))
    for i,(label,key) in enumerate([('正面','front'),('四十五度','quarter'),('侧面','side'),('背面','back')]):
        x=source_width+margin+i*size
        square=images[key].resize((size,size),Image.Resampling.LANCZOS)
        im.paste(square,(x,y+31))
        t(dr,(x+10,y+size+35),label,13,(183,201,223))
t(dr,(22,height-37),'所有视角均来自实际 GLB 的原生渲染。单图看不到的表面属于模型推断；原始网格不含骨骼、表情形变或动画。',15,(159,176,197))
dest=a.out/'same-source-four-views.png'
im.save(dest,optimize=True)
out={
 'sourceSha256':src_sha,'glbSha256':rr['glb']['sha256'],'declaredProvider':'triposr',
 'format':'PNG from four decoded native Blender renders per inspected asset',
 'matchingScope':'Original input SHA, fixed ortho angles/light/height normalization; NOT pose and NOT calibration.',
 'neuralCapture':rr['views'],'neuralMetrics':rr['blenderImport']['topologyAfterDiagnosticWeld'],
 'verifiedActualFrontHeightsPixels':both_heights if bb else None,
 'verifiedActualFrontBboxes':{'TripoSR':bneural,'V2.5':bold} if bb else None,
 'baselineSha256':bb['glb']['sha256'] if bb else None,'baselineCapture':bb['views'] if bb else None,
 'notClaimed':['actual hidden surfaces','identity-perfect','topology clean','rig/motion at V3','physical dimensions'],
 'visualPlate':{'file':dest.name,'sha256':as_sha(dest),'dimensions':[width,height]}
}
(a.out/'same-source-evidence.json').write_text(json.dumps(out,ensure_ascii=False,allow_nan=False,indent=2)+'\n')
print(out['visualPlate'],flush=True)
