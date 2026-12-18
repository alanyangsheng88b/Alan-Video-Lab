import {chromium,expect} from '@playwright/test';
import {gzipSync} from 'node:zlib';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve,join,basename} from 'node:path';
import assert from 'node:assert/strict';
function diagnosticSPZ(){
 const n=180,b=Buffer.alloc(16+n*20);
 b.write('NGSP');b.writeUInt32LE(3,4);b.writeUInt32LE(n,8);b[13]=12;
 const pos=16,alpha=pos+9*n,color=alpha+n,scale=color+3*n,rot=scale+3*n;
 for(let i=0;i<n;i++){
  const a=2*Math.PI*i/n,h=2*(i/n-.5);
  const xyz=[.43*Math.cos(a*3),h,.43*Math.sin(a*3)];
  for(let k=0;k<3;k++)b.writeIntLE(Math.round(4096*xyz[k]),pos+9*i+3*k,3);
  b[alpha+i]=197;[112,145,191].forEach((x,k)=>b[color+3*i+k]=x);
  b.fill(108,scale+3*i,scale+3*i+3);b.writeUInt32LE(0xc0000000,rot+4*i);
 }
 return gzipSync(b);
}
const input=process.argv[2],data=input?await readFile(input):diagnosticSPZ(),count=input?Number(process.argv[3]):180;
const output=resolve(process.env.ALAN_V53_EVIDENCE||'artifacts-v53/spz');
const src=resolve('dist/character-studio'),origin='https://alan-v53-spz-app.local',errors=[],outbound=[];
await mkdir(output,{recursive:true});
const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
 const p=await b.newPage({viewport:{width:950,height:640},acceptDownloads:true});
 p.on('pageerror',e=>errors.push(e.message));
 await p.route('**/*',async r=>{
   const u=new URL(r.request().url());
   if(u.origin!==origin||r.request().method()!=='GET'){outbound.push(u.origin);return r.abort();}
   const f=u.pathname.endsWith('/')?u.pathname+'index.html':u.pathname;
   if(f.includes('..'))return r.abort();
   try{await r.fulfill({path:join(src,f),contentType:f.endsWith('.mjs')?'text/javascript':undefined});}
   catch{await r.fulfill({status:404});}
 });
 await p.goto(origin+'/gaussian/');const upload=p.locator('#photo'),draw=p.locator('#view');
 await expect(upload).toBeEnabled();
 const before=await draw.screenshot(),name=input?basename(input):'original-diagnostic.spz';
 const inputFile=(name,buffer)=>upload.setInputFiles({name,mimeType:'application/octet-stream',buffer});
 await inputFile(name,data);
 await expect(draw).toHaveAttribute('data-displayed-points',String(count),{timeout:90000});
 await expect(p.locator('#status')).toContainText('量化资产');
 if(input)await p.locator('#axis').selectOption('z+');
 const drawn=await draw.screenshot({path:join(output,'spz-drawn.png'),timeout:90000});
 assert.ok(!drawn.equals(before));
 await inputFile('invalid-truncated.spz',data.subarray(0,-9));
 await expect(p.locator('#status')).toContainText(/SPZ：|保留上次资产/);
 await expect(draw).toHaveAttribute('data-displayed-points',String(count));
 await p.locator('#save-local').click();await expect(p.locator('#session')).toContainText('已保存');
 await p.reload();await expect(p.locator('#reopen-local')).toBeEnabled();await p.locator('#reopen-local').click();
 await expect(draw).toHaveAttribute('data-displayed-points',String(count),{timeout:90000});
 await expect(p.locator('#status')).toContainText('量化资产');
 if(input)await expect(p.locator('#axis')).toHaveValue('z+');
 const next=p.waitForEvent('download');await p.locator('#download').click();const file=await next;
 assert.equal(file.suggestedFilename(),name);assert.deepEqual(await readFile(await file.path()),data);
 await p.locator('#clear-local').click();await expect(p.locator('#session')).toContainText('已清除');
 assert.equal(outbound.length,0);assert.deepEqual(errors,[]);
 const r={count,bytes:data.length,sha:createHash('sha256').update(data).digest('hex'),declared:'legacy SPZ v3 (lossy codec, original compressed file preserved)',source:input?'authorized static human reconstruction, curated':'original synthetic diagnostic, not trained',
   browser:b.version(),backend:'WebGL2 SwiftShader software',screenshot:true,invalidRetainsPrior:true,explicitReloadWorks:true,byteExactExport:true,networkPosts:0};
 await writeFile(join(output,'spz-native.json'),JSON.stringify(r,null,2)+'\n');console.log(r);
}finally{await b.close()}
