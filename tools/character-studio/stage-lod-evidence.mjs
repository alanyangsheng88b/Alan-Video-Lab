import {createHash} from 'node:crypto';
import {readFile,copyFile,mkdir,writeFile} from 'node:fs/promises';
import {resolve,join,relative} from 'node:path';
import {fileURLToPath} from 'node:url';
const ROOT=resolve(fileURLToPath(new URL('../../',import.meta.url)));
const [target,asset,receipt,visuals]=process.argv.slice(2);
if(!visuals||!relative(ROOT,resolve(target)).startsWith('..'))throw Error('Stage the private comparison outside the public source checkout');
const body=await readFile(asset);
const candidate='6708724a66cc036eb6d859cfb4c873294c809bf1c9497b51f9a6198be3125dba';
const stat=JSON.parse(await readFile(receipt,'utf8'));
const run=JSON.parse(await readFile(join(visuals,'render.json'),'utf8'));
if(createHash('sha256').update(body).digest('hex')!==candidate||
 stat.sha256!==candidate||run.models?.mobile?.sha256!==candidate||
 stat.triangles!==29600||stat.bones!==65||stat.channels!==52)throw Error('LOD evidence does not match the exact candidate');
const privatePath=join(target,'private','lod'),page=join(target,'lod');
await mkdir(privatePath,{recursive:true});await mkdir(page,{recursive:true});
await copyFile(asset,join(privatePath,'Alan-mobile-candidate.glb'));
await writeFile(join(privatePath,'candidate.json'),JSON.stringify({
 spec:'alan-mesh-candidate/1',scope:'owner-only',sha256:candidate,source:stat.source,bytes:stat.bytes,triangles:stat.triangles,bones:stat.bones,morphs:stat.channels,approvedDefault:false
},null,2));
await copyFile(join(visuals,'render.json'),join(privatePath,'performance.json'));
const views={full:'全身',bare:'脱帽',side:'侧面',neutral:'平静',smile:'微笑',happy:'开心',laugh:'大笑',excited:'兴奋',smug:'得意',surprised:'惊讶',curious:'疑惑',sad:'难过',angry:'生气',taunt:'挑衅',wink:'眨眼'};
for(const v of Object.keys(views))await copyFile(join(visuals,v+'.png'),join(privatePath,v+'.png'));
const table=[['特写基准',248722,run.models.closeup],['原 Low',91858,run.models.low],['移动候选',29600,run.models.mobile]];
await writeFile(join(page,'index.html'),`<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow,noarchive"><meta name="referrer" content="no-referrer"><title>Alan 移动模型候选 · 对照验收</title><style>
:root{color-scheme:dark}body{background:#0d1826;color:#e5eff8;font:16px/1.6 system-ui,sans-serif;margin:auto;padding:1rem;max-width:1100px}a{color:#75e7e0}h1{line-height:1.18}table{border-collapse:collapse;width:100%;margin:1rem 0}td,th{padding:8px;border-bottom:1px solid #304254;text-align:left;font-variant-numeric:tabular-nums}details{margin:1rem 0;background:#162637;padding:.6rem;border-radius:.5rem}img{width:100%;height:auto;display:block;border-radius:.4rem}summary{cursor:pointer;padding:.4rem}p{max-width:68ch}
</style><a href="/">返回角色工作室</a><h1>Alan 移动模型候选</h1><p>从现有 G4 特写模型做实质减面。保留原 65 根骨骼、52 个独立面部通道与五个服装插槽，适用于中远景。侧脸耳垂、下巴和脱帽发梢在特写中更硬；不覆盖原 Low，也不是正式 Ultra。</p>
<p><a href="/private/lod/Alan-mobile-candidate.glb" download>下载候选 GLB</a> · <a href="/private/lod/candidate.json">SHA‑256 及几何清单</a> · <a href="/private/lod/performance.json">实渲染记录</a></p>
<table><thead><tr><th>模型</th><th>三角面</th><th>文件</th><th>同步读回中位帧耗时</th></tr></thead><tbody>${table.map(([name,tri,m])=>`<tr><td>${name}</td><td>${tri.toLocaleString('en')}</td><td>${(m.bytes/1e6).toFixed(2)} MB</td><td>${m.syncFrameMedianMs.toFixed(1)} ms</td></tr>`).join('')}</tbody></table>
<p>同一云端 Chromium WebGL 2 / SwiftShader，420×420，16 帧行走同步读取。不代表实际 Mac 或 iPhone 的帧率。以下每张均为真实模型同光照、同镜头的渲染，左到右依次为特写基准、原 Low、移动候选。</p>
${Object.entries(views).map(([k,v])=>`<details ${['full','bare','side'].includes(k)?'open':''}><summary>${v}</summary><img loading="lazy" width="1260" height="420" src="/private/lod/${k}.png" alt="${v}视图；左为特写基准，中为原低档，右为移动候选"></details>`).join('')}\n`);
