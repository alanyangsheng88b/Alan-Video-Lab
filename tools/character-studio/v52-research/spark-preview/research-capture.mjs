import {chromium} from 'playwright';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {join,dirname,resolve} from 'node:path';
import assert from 'node:assert/strict';
const [web,ply,meta,out]=process.argv.slice(2).map(x=>resolve(x));
await mkdir(out,{recursive:true});
const config=JSON.parse(await readFile(meta));
const fileTypes={'.ply':'application/octet-stream','.mjs':'text/javascript','.html':'text/html'};
const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const origin='https://v52-research.local';
try{
 const p=await b.newPage({viewport:{width:610,height:820}}),errors=[],outbound=[];
 p.on('pageerror',e=>errors.push(e.message));
 await p.route('**/*',async r=>{
  const u=new URL(r.request().url());if(u.origin!==origin||r.request().method()!=='GET'){outbound.push(u.origin);return r.abort();}
  const key=u.pathname;
  if(!['/','/renderer.mjs','/input.ply'].includes(key))return r.fulfill({status:404,body:''});
  const f=key==='/input.ply'?ply:join(web,key==='/'?'index.html':'renderer.mjs');
  await r.fulfill({path:f,contentType:fileTypes[key==='/'?'.html':key.slice(key.lastIndexOf('.'))]});
 });
 await p.goto(origin);await p.waitForFunction(()=>typeof window.loadResearchAsset==='function');
 const capture=async()=>Buffer.from((await p.evaluate(()=>document.querySelector("canvas").toDataURL("image/png"))).split(',')[1],'base64');
 let a=await capture();
 await p.evaluate(async cfg=>{await window.loadResearchAsset(cfg);},config);
 for(let i=0;i<30;i++){
  const next=await capture();
  if(!next.equals(a))break;
  if(i===29)throw Error('blank video canvas');
  await new Promise(r=>setTimeout(r,250));
 }
 const angles=[0,8,16,-16], start=Date.now();
 for(let i=0;i<angles.length;i++){
  await p.evaluate(a=>window.renderResearchAngle(a),angles[i]);
  await new Promise(r=>setTimeout(r,70));
  await writeFile(join(out,String(i).padStart(3,'0')+'.png'),await capture());
 }
 assert.deepEqual(errors,[]);
 await writeFile(join(out,'render-record.json'),JSON.stringify({angles,renderPath:'Spark 2.4.0 WebGL2; SwiftShader software, not Metal or hardware GPU',elapsedSceneCaptureMs:Date.now()-start,sourceFocal:'estimated from metadata, no new-view ground truth',outbound},null,2));
}finally{await b.close();}
