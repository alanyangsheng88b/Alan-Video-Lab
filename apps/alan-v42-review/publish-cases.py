"""Build a static, same-origin, no-upload review from real local receipts."""
import argparse
import hashlib
import html
import json
from pathlib import Path
import shutil

LABELS = {"jacket-cap":"夹克和鸭舌帽", "dress-glasses":"裙装和眼镜", "scarf-bag":"围巾和背包"}
ANGLES = {"front.png":("正面",0),"quarter.png":("45°",45),"side.png":("侧面",90),"back.png":("背面",180)}

def digest(p):
    return hashlib.sha256(p.read_bytes()).hexdigest()

def run():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--inputs",type=Path,required=True)
    p.add_argument("--outputs",type=Path,required=True)
    p.add_argument("--renders",type=Path,required=True)
    p.add_argument("--dest",type=Path,required=True)
    a=p.parse_args()
    report=json.loads((a.outputs/"report.json").read_bytes())
    fields=("restartRestoresExactGLBs","deletionSurvivesRestart","anonymousReadDenied",
            "crossOriginWriteDenied","unavailableHighQualityDenied","originalImagesAbsentAtSuccess")
    if report.get("provider")!="TripoSR" or not all(report.get(f) is True for f in fields):
        raise ValueError("Missing actual inference and access checks")
    cases=report["cases"]
    if len(cases)!=3 or set(c["case"] for c in cases)!=set(LABELS):
        raise ValueError("Expected three distinct cases")
    if len({c["model"]["sha256"] for c in cases})!=3:
        raise ValueError("Output signatures are not distinct")
    cards=[]
    for c in cases:
        id=c["case"]
        original=a.inputs/(id+".png")
        glb=a.outputs/(id+".glb")
        views=a.renders/id
        draw=json.loads((views/"inspection.json").read_bytes())
        if digest(original)!=c["inputSha256"] or digest(glb)!=c["model"]["sha256"]:
            raise ValueError("Preview source or output mismatched measured job")
        if (draw.get("sourceSha256")!=c["inputSha256"] or draw["glb"]["sha256"]!=c["model"]["sha256"]
                or draw.get("status")!="import-reopened-and-rendered"):
            raise ValueError("Wrong rendered evidence")
        if {(d["file"],d["azimuthDegrees"]) for d in draw["views"]["captures"]}!={
                (name, details[1]) for name,details in ANGLES.items()}:
            raise ValueError("Four renders missing")
        for frame in draw["views"]["captures"]:
            if digest(views/frame["file"])!=frame["sha256"]:
                raise ValueError("Render changed")
        target=a.dest/id
        target.mkdir(parents=True)
        shutil.copy2(original,target/"source.png")
        shutil.copy2(glb,target/"model.glb")
        for name in ANGLES:
            shutil.copy2(views/name,target/name)
        native=draw["nativeBlend"]
        if native["file"]!="Raw-neural-review.blend" or digest(views/native["file"])!=native["sha256"]:
            raise ValueError("Native pack mismatched")
        shutil.copy2(views/native["file"],target/"model.blend")
        shutil.copy2(views/"inspection.json",target/"inspection.json")
        figures="".join(f'<figure><a href="{id}/{name}"><img src="{id}/{name}" alt="{label}的实际 Blender 渲染" loading="lazy"></a><figcaption>{label}</figcaption></figure>' for name,(label,_) in ANGLES.items())
        seconds=float(c["seconds"]); n=int(c["model"]["triangles"]); size=int(c["model"]["bytes"])
        cards.append(f'<section class="panel"><h2>{html.escape(LABELS[id])}</h2>'
          f'<p>{seconds:.1f} 秒 · {n:,} 三角面 · {size/1024:.0f} KiB · 未绑骨</p><div class="angles">'
          f'<figure><a href="{id}/source.png"><img src="{id}/source.png" alt="原创合成测试输入" loading="lazy"></a><figcaption>原图</figcaption></figure>'
          f'{figures}</div><div class="links"><a download href="{id}/model.glb">GLB</a><a download href="{id}/model.blend">Blender</a><a href="{id}/inspection.json">视角与校验记录</a></div></section>')
    shutil.copy2(a.outputs/"report.json",a.dest/"report.json")
    (a.dest/"index.html").write_text('''<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="referrer" content="no-referrer"><meta http-equiv="Content-Security-Policy" content="default-src 'none';style-src 'self';img-src 'self'">
<title>Alan 3D Character Studio V4.2 · 私有生成验收</title><link rel="stylesheet" href="review.css"></head>
<body><main><p class="eyebrow">ALAN 3D CHARACTER STUDIO / V4.2</p>
<h1>三张新图，三次真实推理</h1>
<p>TripoSR 通过私有 HTTPS 回环服务逐张接收合成图。重启后恢复原 GLB，删除后再次重启不能找回；匿名访问、跨来源提交和未开放档位均被拒绝。</p>
<div class="note"><strong>这不是在线生成入口。</strong> 当前私有预览没有常驻计算后端，不接收用户上传。以下是验证时实际产生的带纹理静态网格及原生 Blender 渲染。背面属于模型推断；不等于高保真通过，不含绑定、表情、布料或动作。</div>
<p>独立视觉结论：三例都未通过高保真。夹克和鸭舌帽的侧脸偏平；裙装和眼镜出现头身断开；围巾和包在侧面仍呈薄片，肩带不是独立几何。</p>
<div class="links"><a href="report.json">查看可追溯运行报告</a><a href="https://github.com/alanyangsheng88b/Alan-Video-Lab/tree/feature/alan-v4.2-private-worker">查看部署源码</a></div>
'''+"\n".join(cards)+'''\n<footer><p>固定合成验收样本 · CPU 单机，无外部 GPU 或付费 API。</p></footer></main></body></html>''',encoding="utf8")
    shutil.copy2(Path(__file__).with_name("review.css"),a.dest/"review.css")

if __name__=="__main__":
    run()
