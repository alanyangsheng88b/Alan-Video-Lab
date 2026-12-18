// Offline codec QA for the curator-controlled HSRD-derived PLY. No arbitrary-format uploads.
import {chromium} from '@playwright/test';
import {build} from 'esbuild';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import {resolve,join} from 'node:path';
const src=await readFile(resolve(process.argv[2]));if(src.length>36*1024*1024)throw Error('Codec QA preview asset budget');
const out=resolve(process.argv[3]);
await mkdir(out,{recursive:true});
const deps=resolve('tools/character-studio/spark-v51/node_modules');
const pkg=await build({entryPoints:[resolve('tools/character-studio/v53-native/spz-human-entry.mjs')],format:'esm',bundle:true,platform:'browser',write:false,nodePaths:[deps],
 plugins:[{name:'single-three',setup(b){b.onResolve({filter:/^three$/},()=>({path:join(deps,'three/build/three.module.js')}))}}]});
const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
 const p=await b.newPage({viewport:{width:542,height:542}}),origin='https://alan-v53-spz.local',blocked=[],errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 await p.route('**/*',async r=>{
  const u=new URL(r.request().url());
  if(u.origin!==origin||r.request().method()!=='GET'){blocked.push(u.origin);return r.abort();}
  if(u.pathname==='/')return r.fulfill({contentType:'text/html',body:'<!doctype html><meta charset=utf-8><body style="margin:0"><canvas width=542 height=542></canvas><script type=module src=/bench.mjs></script></body>'});
  if(u.pathname==='/bench.mjs')return r.fulfill({contentType:'text/javascript',body:Buffer.from(pkg.outputFiles[0].contents)});
  if(u.pathname==='/asset.ply')return r.fulfill({contentType:'application/octet-stream',body:src});
  return r.fulfill({status:404});
 });
 await p.goto(origin);await p.waitForFunction(()=>typeof window.compareSPZ==='function');
 const {original,transcoded,spz,...result}=await p.evaluate(()=>window.compareSPZ());
 if(blocked.length||errors.length)throw Error(JSON.stringify({blocked,errors}));
 const raw=Buffer.from(spz,'base64'),sha=x=>createHash('sha256').update(x).digest('hex');
 await Promise.all([writeFile(join(out,'ply.png'),Buffer.from(original,'base64')),writeFile(join(out,'spz.png'),Buffer.from(transcoded,'base64')),writeFile(join(out,'curated-v3.spz'),raw)]);
 const evidence={...result,plyGzipBytes:gzipSync(src, {level:9}).length,spzSHA256:sha(raw),plySHA256:sha(src),browser:b.version(),backend:'Chrome SwiftShader software WebGL',networkPosts:0};await writeFile(join(out,'spz-human.json'),JSON.stringify(evidence,null,2)+'\n');console.log(evidence);
}finally{await b.close()}
