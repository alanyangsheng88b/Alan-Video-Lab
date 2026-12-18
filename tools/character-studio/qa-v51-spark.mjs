import {chromium,expect} from '@playwright/test';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import * as assert from 'node:assert/strict';
import {fixture} from './spark-v51/fixture.mjs';
const app=resolve('dist/character-studio'),out=resolve(process.env.ALAN_V51_OUTPUT||'artifacts-v51'),origin='https://alan-v51-spark.local';
await mkdir(out,{recursive:true});
const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
 const c=await b.newContext({viewport:{width:1200,height:770},serviceWorkers:'block'}),bad=[],errors=[];
 await c.route('**/*',async r=>{const u=new URL(r.request().url());if(u.origin!==origin||r.request().method()!=='GET'){bad.push(u.href);return r.abort()}
  const f=u.pathname.endsWith('/')?u.pathname+'index.html':u.pathname;
  if(!/^\/[a-z./-]+$/i.test(f)||f.includes('..'))return r.abort();
  try{await r.fulfill({path:join(app,f)})}catch{await r.fulfill({status:404,body:''})}
 });
 const p=await c.newPage();p.on('pageerror',e=>errors.push(e.message));
 await p.goto(origin+'/gaussian/');
 const c0=await p.locator('canvas').screenshot();const data=fixture();
 await p.locator('#photo').setInputFiles({name:'test-gaussian.ply',mimeType:'application/octet-stream',buffer:data});
 await expect(p.locator('canvas')).toHaveAttribute('data-points','180',{timeout:30000});
 await expect.poll(async()=>!c0.equals(await p.locator('canvas').screenshot())).toBe(true);
 await p.screenshot({path:join(out,'07-Spark本机PLY加载.png')});
 await p.locator('#opacity').fill('0');
 await expect.poll(async()=>c0.equals(await p.locator('canvas').screenshot())).toBe(true);
 await p.locator('#photo').setInputFiles({name:'truncated.ply',mimeType:'application/octet-stream',buffer:data.subarray(0,-1)});
 await expect(p.locator('#status')).toContainText('保留上次资产');
 await expect(p.locator('canvas')).toHaveAttribute('data-points','180');
 assert.deepEqual(bad,[]);assert.deepEqual(errors,[]);
 await writeFile(join(out,'spark-qa.json'),JSON.stringify({browser:b.version(),fixturePoints:180,provenance:'synthetic Gaussian format fixture; not trained',rendered:true,zeroOpacityReturnsOriginalPixels:true,invalidRetainsPrevious:true,networkPosts:0},null,2));
 console.log(await readFile(join(out,'spark-qa.json'),'utf8'));
}finally{await b.close()}
