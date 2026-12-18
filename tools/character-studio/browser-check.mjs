// Build an opt-in browser acceptance module OUTSIDE the release. It contains
// no model bytes or tokens and never sends evidence anywhere. Mount only for
// an authenticated/private test run beneath an isolated test preview.
import {build} from 'vite';
import {mkdir, writeFile} from 'node:fs/promises';
import {resolve, relative} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=resolve(fileURLToPath(new URL('../../',import.meta.url)));
if(!process.argv[2])throw Error('Supply an empty, private test-only output directory');
const target=resolve(process.argv[2]);
if(!relative(root,target).startsWith('..'))throw Error('QA must not be shipped in the Studio');
await mkdir(target,{recursive:true});
await build({
  configFile:false,publicDir:false,base:'./',
  build:{emptyOutDir:false,outDir:target,reportCompressedSize:false,
    lib:{entry:resolve(root,'tools/character-studio/browser-fixture.mjs'),name:'check',formats:['es'],fileName:()=>'check.mjs'}}
});
await writeFile(resolve(target,'index.html'),`<!doctype html><html lang="zh-CN">
<meta charset="utf-8"><meta name="robots" content="noindex,nofollow,noarchive">
<meta name="referrer" content="no-referrer"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Alan SDK · 本地实模回读</title><style>body{background:#0c1828;color:#dfedf8;font:16px system-ui;margin:24px}
main{display:flex;gap:16px;flex-wrap:wrap}canvas{max-width:100%;height:auto}pre{white-space:pre-wrap;overflow-wrap:anywhere;max-width:56em}
a,button{font:inherit;padding:8px;color:#5ce4ce;background:#172e44;border:1px solid #3a6787}
</style><h1>Alan · 实模回读与资源释放</h1>
<p>仅用于受保护的验收环境。不上传模型、截图或测试结果。</p>
<nav><a href="/">工作室</a> <a href="/examples/">应用示例</a>
<a href="./layout.html">移动端布局</a> <button id="go">运行真实 GLB 检查</button></nav>
<main><canvas id="view" width="340" height="420" aria-label="实时验收画面"></canvas>
<pre id="out" role="log">准备就绪</pre></main>
<script type="module" src="./check.mjs"></script></html>`);

await writeFile(resolve(target,'layout.html'),`<!doctype html><html lang="zh-CN">
<meta charset="utf-8"><meta name="robots" content="noindex,nofollow,noarchive">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Alan Studio · 布局测试</title>
<style>
body{margin:0;display:grid;grid-template-columns:auto 1fr;align-content:start;background:#0c1828;color:#dfedf8;font:15px system-ui}
nav{max-width:200px;display:flex;flex-direction:column;gap:10px;padding:12px}
a,button{font:inherit;padding:8px;color:#5ce4ce;background:#172e44;border:1px solid #3a6787}
iframe{border:0;transform-origin:0 0}pre{white-space:pre-line}
</style>
<nav><b>视口模拟 · 非真机</b>
<button id="vertical">390 × 844</button><button id="wide">844 × 390</button>
<button id="desktop">1366 × 768</button><button id="workspace">工作室</button>
<button id="demo">三个示例</button><button id="measure">测量界面</button>
<a href="./">实模验收</a><pre id="out" role="log"></pre></nav>
<iframe title="独立工作室" id="host" width="390" height="844" src="/"></iframe>
<script type="module">
const f=document.getElementById('host'),out=document.getElementById('out');
const data=id=>document.getElementById(id);
function size(w,h){
  f.width=w;f.height=h;
  f.style.transform='scale('+Math.min(1,(innerWidth-230)/w,(innerHeight-4)/h)+')';
  out.textContent='等待布局完成';
}
function measure(){
  const d=f.contentDocument, c=d.querySelector('#model,#scene');
  const rows=['视口 '+d.documentElement.clientWidth+' × '+d.documentElement.clientHeight,
   '横向溢出 '+(d.documentElement.scrollWidth-d.documentElement.clientWidth)+' px'];
  if(c){
    const r=c.getBoundingClientRect();
    rows.push('画布 '+Math.round(r.width)+' × '+Math.round(r.height));
    rows.push('WebGL 缓冲 '+c.width+' × '+c.height);
    rows.push('已渲染 '+!!(c.dataset.rendered || c.dataset.frame));
    const images=[...d.querySelectorAll('[data-expression] canvas')].filter(c=>c.dataset.rendered);
    if(images.length)rows.push('有效表情卡片 '+new Set(images.map(c=>c.toDataURL())).size+'/'+images.length);
  }
  out.textContent=rows.join('\\n');
}
data('vertical').onclick=()=>size(390,844);data('wide').onclick=()=>size(844,390);
data('desktop').onclick=()=>size(1366,768);data('workspace').onclick=()=>f.src='/';
data('demo').onclick=()=>f.src='/examples/';data('measure').onclick=measure;
size(390,844);f.onload=measure;
</script></html>`);
