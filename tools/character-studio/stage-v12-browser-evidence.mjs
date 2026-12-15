import assert from 'node:assert/strict';
import {resolve,relative,join} from 'node:path';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
const [dist,proof]=process.argv.slice(2);
assert.ok(proof&&relative(process.cwd(),resolve(dist)).startsWith('..'),'Use separate protected output');
const report=JSON.parse(await readFile(join(proof,'report-B-C-A-D.json'),'utf8'));
assert.equal(report.build.version,'1.2.0');
assert.equal(report.physicalDevice,false);
for(const id of ['A','B','C','D'])assert.ok(report.results?.[id]?.ok,'Missing verified case '+id);
const dir=join(dist,'private','evidence'), page=join(dist,'qa');
await mkdir(dir,{recursive:true});await mkdir(page,{recursive:true});
const images={
 A:[['A-approved','场景 A：抓板与指向芯片']],
 B:[['B-question','场景 B：疑惑'],['B-smile','场景 B：领悟后微笑']],
 C:[['C-locked-final','场景 C：手改、锁住右手再接力']],
 D:[['D-beat-3.35','场景 D：拿起电路板'],['D-beat-9.6','场景 D：向镜头展示']]
};
for(const [f] of Object.values(images).flat()){
 const bytes=await readFile(join(proof,f+'.png'));
 assert.ok(bytes.length<2000000&&bytes.subarray(0,8).toString('hex')==='89504e470d0a1a0a');
 await writeFile(join(dir,f+'.png'),bytes);
}
await writeFile(join(dir,'browser-report.json'),JSON.stringify(report,null,2)+'\n');
await writeFile(join(page,'index.html'),`<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow,noarchive"><meta name="referrer" content="no-referrer"><title>Alan V1.2 四场景真实浏览器验收</title><style>
:root{color-scheme:dark}body{max-width:1150px;margin:auto;background:#0a1622;color:#e8f0fa;padding:1rem;font:16px/1.65 system-ui,sans-serif}a{color:#72e4d5}figure{background:#192c40;margin:0;border-radius:.5rem;overflow:hidden}figcaption{padding:.45rem .6rem}img{width:100%;height:auto;display:block}.row{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,430px),1fr));gap:.7rem}
</style><a href="/?studio=director">回工作室</a><h1>四场景真实浏览器验收</h1><p>Linux Chromium + SwiftShader，使用直接从受保护 GLB 载入的 Alan G4，不是静态原型。浏览器测试使用本地固定构建的资源，不代表 Mac、iPhone 真机、语音强制对齐、外部硬件或服务器推理测试。</p>
<p><a href="/private/evidence/browser-report.json">浏览器验收记录</a> · <a href="/acting/">同镜头口型对照</a> · <a href="/portable/">用示例 ZIP 独立复现</a></p>
${Object.entries(images).map(([k,items])=>`<section><h2>场景 ${k}</h2><div class="row">${items.map(([f,label])=>`<figure><img loading="lazy" alt="${label}" src="/private/evidence/${f}.png"><figcaption>${label}</figcaption></figure>`).join('')}</div></section>`).join('')}`);
