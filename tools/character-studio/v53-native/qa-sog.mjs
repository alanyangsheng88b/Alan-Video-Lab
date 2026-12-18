// Independent offline benchmark only: uses a licensed local SOG asset supplied by the caller.
import { chromium } from '@playwright/test';
import { build } from 'esbuild';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { resolve, join } from 'node:path';
const base=resolve('tools/character-studio/v53-native'), path=resolve(process.argv[2]), out=resolve(process.argv[3]);
const hash=x=>createHash('sha256').update(x).digest('hex');
await mkdir(out,{recursive:true});
const built=await build({bundle:true,entryPoints:[join(base,'sog-bench-entry.mjs')],format:'esm',platform:'browser',write:false,plugins:[{name:'single-three',setup(b){b.onResolve({filter:/^three$/},()=>({path:resolve('tools/character-studio/spark-v51/node_modules/three/build/three.module.js')}))}}],nodePaths:[resolve('tools/character-studio/spark-v51/node_modules')]});
const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:process.env.ALAN_ALLOW_SOFTWARE==='1'?['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']:[]});
try{
 const p=await b.newPage({viewport:{width:640,height:420}}),expected='https://alan-v53-sog.local',bad=[],errs=[];
 p.on('pageerror',e=>errs.push(e.message));
 await p.route('**/*',async r=>{
  const u=new URL(r.request().url()); if(u.origin!==expected||r.request().method()!=='GET'){bad.push(u.origin);return r.abort();}
  if(u.pathname==='/')return r.fulfill({body:'<!doctype html><meta charset=utf-8><style>body{margin:0}</style><canvas></canvas><script type=module src=/view.mjs></script>',contentType:'text/html'});
  if(u.pathname==='/view.mjs')return r.fulfill({body:Buffer.from(built.outputFiles[0].contents),contentType:'text/javascript'});
  if(u.pathname==='/asset.sog')return r.fulfill({path,contentType:'application/octet-stream'});
  return r.fulfill({status:404});
 });
 await p.goto(expected);await p.waitForFunction(()=>typeof window.poseSOG==='function');
 const blank=await p.evaluate(()=>window.blank), r=await p.evaluate(async()=>window.loadSOG()), poses=[];
 const gl=await p.evaluate(()=>window.rendererInfo);
 if(r.points!==1710551)throw Error('unexpected original source count: '+r.points);
 for(const [i,a] of [0,.3,-.38].entries()){
  const f=await p.evaluate(a=>window.poseSOG(a),a);
  if(f.png===blank)throw Error('no real pixels at angle '+a);
  const x=Buffer.from(f.png,'base64');await writeFile(join(out,`angle-${i}.png`),x);poses.push({a,hash:hash(x),drawSortMs:f.ms});
 }
 if(new Set(poses.map(x=>x.hash)).size!==3||bad.length||errs.length)throw Error(JSON.stringify({poses,bad,errs}));
 const rec={asset:'Dok11 Bolton Priory; author-published SOG v2, quantized source; real architecture, not human',assetSHA256:hash(await readFile(path)),sourceURL:'https://superspl.at/scene/56496eab',browser:b.version(),gl,...r,poses,networkPosts:0};
 console.log(rec);await writeFile(join(out,'result.json'),JSON.stringify(rec,null,2)+'\n');
}finally{await b.close()}
