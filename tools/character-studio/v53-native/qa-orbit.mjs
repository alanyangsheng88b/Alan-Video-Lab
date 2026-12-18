// For an already-verified, curator-supplied asset only; never accepts remote or user uploads.
import {chromium} from '@playwright/test';
import {build} from 'esbuild';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve,join,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=dirname(fileURLToPath(import.meta.url));
const [asset,out,requested='36',axis='z+']=process.argv.slice(2);
if(!asset||!out||!Number.isInteger(+requested)||+requested<3||+requested>96||!['y+','y-','z+','z-'].includes(axis))throw new Error('usage: node qa-orbit.mjs absolute/local.ply frames-dir [3..96] [z+]');
const count=+requested,W=780,H=780;
const sha=x=>createHash('sha256').update(x).digest('hex'), rpath=resolve(asset), outPath=resolve(out);
const camera=process.env.ALAN_ORBIT_CAMERA?JSON.parse(process.env.ALAN_ORBIT_CAMERA):null;
if(camera&&(!(camera.radius>=.01&&camera.radius<=10000)||!Array.isArray(camera.centre)||camera.centre.length!==3||!camera.centre.every(x=>Number.isFinite(x)&&Math.abs(x)<=10000)))throw Error('invalid camera preset');
const src=await readFile(rpath); if(src.length>180*1024*1024)throw Error('curated asset too large');
await mkdir(outPath,{recursive:true});
const dep=resolve('tools/character-studio/spark-v51/node_modules');
const built=await build({entryPoints:[join(root,'orbit-entry.mjs')],bundle:true,format:'esm',platform:'browser',write:false,nodePaths:[dep],plugins:[{name:'single-three',setup(b){b.onResolve({filter:/^three$/},()=>({path:join(dep,'three/build/three.module.js')}))}}]});
const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:process.env.ALAN_SOFTWARE_WEBGL==='1'?['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']:[]});
try{
 const origin='https://alan-v53-render.local',p=await b.newPage({viewport:{width:W,height:H}}),bad=[],errs=[];
 p.on('pageerror',e=>errs.push(e.message));
 await p.route('**/*',async r=>{
  const u=new URL(r.request().url());if(u.origin!==origin||r.request().method()!=='GET'){bad.push(u.origin);return r.abort();}
  if(u.pathname==='/')return r.fulfill({contentType:'text/html',body:`<html><body style="margin:0"><canvas width="${W}" height="${H}"></canvas><script type="module" src="/view.mjs"></script></body></html>`});
  if(u.pathname==='/view.mjs')return r.fulfill({contentType:'text/javascript',body:Buffer.from(built.outputFiles[0].contents)});
  if(u.pathname==='/asset.ply')return r.fulfill({contentType:'application/octet-stream',body:src});
  return r.fulfill({status:404});
 });
 await p.goto(origin);await p.waitForFunction(()=>typeof window.captureOrbit==='function');
 const blank=await p.evaluate(()=>window.blankRaster);
 const meta=await p.evaluate(x=>window.loadOrbitAsset(x),{axis,camera});
 if(!meta.points)throw Error('No exact decoded point count');
 const frames=[];
 for(let i=0;i<count;i++){
  const angle=i*2*Math.PI/count;
  let f;
  for(let j=0;j<3;j++){
    f=await p.evaluate(a=>window.captureOrbit(a),angle);
    if(f.img!==blank&&f.points===meta.points)break;
  }
  if(f.img===blank||f.points!==meta.points)throw Error('No distinct sorted asset at frame '+i);
  const png=Buffer.from(f.img,'base64');await writeFile(join(outPath,String(i).padStart(4,'0')+'.png'),png);
  frames.push({i,angle,sha256:sha(png)});
 }
 if(bad.length||errs.length||new Set(frames.map(x=>x.sha256)).size<count*.9)throw Error(JSON.stringify({bad,errs,frameDiversity:new Set(frames.map(x=>x.sha256)).size}));
 const rec={scope:'Actual WebGL2 rendered orbit of a static local Gaussian asset; never a motion/video capture, 4D or character animation claim',assetSHA256:sha(src),browser:b.version(),...meta,frames,outboundRequests:0};
 await writeFile(join(outPath,'orbit-receipt.json'),JSON.stringify(rec,null,2)+'\n');console.log({frames:frames.length,...meta,sha256:rec.assetSHA256});
}finally{await b.close()}
