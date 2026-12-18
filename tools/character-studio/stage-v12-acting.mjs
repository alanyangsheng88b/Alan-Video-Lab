import assert from 'node:assert/strict';
import {resolve,relative,join} from 'node:path';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
const [dist,privateRenders]=process.argv.slice(2);
assert.ok(privateRenders&&relative(process.cwd(),resolve(dist)).startsWith('..'),'Use protected output outside source');
const dir=join(dist,'private','acting'),view=join(dist,'acting');
await mkdir(dir,{recursive:true});await mkdir(view,{recursive:true});
const groups=[
  ['同一微笑下的 /aa/ 与闭唇 /mbp/',[['old-aa','V1.1 /aa/'],['new-aa','V1.2 /aa/'],['new-mbp','V1.2 /mbp/']]],
  ['疑惑 → 领悟 → 开心：同镜头实渲',['new-0.75','new-1.155','new-1.2975','new-1.5','new-2.3','new-3'].map(x=>[x,x.slice(4)+' s'])]
];
for(const [name] of groups.flatMap(([,g])=>g)){
 const b=await readFile(join(privateRenders,name+'.png'));
 assert.ok(b.length<2000000&&b.subarray(0,8).toString('hex')==='89504e470d0a1a0a');
 await writeFile(join(dir,name+'.png'),b);
}
await writeFile(join(view,'index.html'),`<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow,noarchive"><meta name="referrer" content="no-referrer"><title>Alan V1.2 表情与口型实渲验证</title>
<style>:root{color-scheme:dark}body{padding:1rem;margin:auto;max-width:1080px;background:#0a1522;color:#e6f0f9;font:16px/1.65 system-ui}a{color:#78ece1}.row{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:12px}figure{background:#162436;border-radius:.7rem;margin:0;overflow:hidden}img{display:block;width:100%;height:auto}figcaption{padding:.4rem .7rem}p{max-width:66ch}</style>
<a href="/?studio=director">回工作室</a><h1>Alan · 真实表情和口型对照</h1>
<p>同一 V11.3 G4 Medium、同一微笑权重、同一光照与镜头。中心唇缝 /aa/ 从 3.08 mm 增至 12.10 mm，/mbp/ 两版保持闭合。图片是云端 Chromium 软件 WebGL 实渲，不是设定图或生成概念图。</p>
<p>片段以拼音规则估时，不代表声学强制对齐。校验覆盖所抽样的唇部、牙齿及眼睑区域，不代表任意动画均无穿模。</p>
${groups.map(([name,pictures])=>`<section><h2>${name}</h2><div class="row">${pictures.map(([key,label])=>`<figure><img src="/private/acting/${key}.png" width="410" height="410" loading="lazy" alt="${label} 的 Alan G4 实渲画面"><figcaption>${label}</figcaption></figure>`).join('')}</div></section>`).join('')}
`);
