const {webkit}=require(process.env.PLAYWRIGHT_MODULE);
const {readFile,mkdir}=require('node:fs/promises'), {join}=require('node:path'),{strict:assert}=require('node:assert');
const base=join(__dirname,'..','web'),out=join(__dirname,'..','out');
(async()=>{
 const b=await webkit.launch({headless:true});
 try{
 await mkdir(out,{recursive:true});const requests=[];
 for(const [width,height] of [[1440,900],[390,844],[844,390]]){
  const context=await b.newContext({viewport:{width,height},acceptDownloads:true});const p=await context.newPage(),errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  await p.route('**/*',async route=>{
   const u=new URL(route.request().url()); if(u.hostname!=='alan-v50.local'){requests.push(u.href);return route.abort()}
   const file=u.pathname==='/'?'index.html':u.pathname.substring(1);
   const type={html:'text/html',css:'text/css',mjs:'text/javascript'}[file.split('.').at(-1)]||'text/plain';
   await route.fulfill({contentType:type,body:await readFile(join(base,file))});
  });
  await p.goto('http://alan-v50.local/');await p.waitForFunction(()=>!!document.querySelector('canvas').dataset.pose);
  const pose=()=>p.locator('canvas').getAttribute('data-pose');const start=await pose();
  const mode=(x)=>p.locator('[data-mode='+x+']').click();
  for(const m of ['mesh','splat','hybrid']){await mode(m);await p.waitForFunction(m=>document.querySelector('canvas').dataset.mode===m,m);assert.equal(await pose(),start);}
  const invariant=await p.evaluate(async()=>{
   const {render,defaults}=await import('/scene.mjs');
   const cn=document.createElement('canvas');cn.width=250;cn.height=275;
   const ctx=cn.getContext('2d',{willReadFrequently:true});
   const state={...defaults,yaw:39.4,time:.57,clip:'wave'};
   const pixels=()=>ctx.getImageData(0,0,250,275).data;
   render(ctx,250,275,{...state,mode:'mesh'});
   const mesh=pixels();
   render(ctx,250,275,{...state,mode:'hybrid',opacity:0});
   const identical=pixels().every((v,i)=>v===mesh[i]);
   const live=render(ctx,250,275,{...state,mode:'hybrid'});
   const changes=pixels().some((v,i)=>v!==mesh[i]);
   return {identical,changes,occluded:live.occluded};
  });
  assert.equal(invariant.identical,true);
  assert.equal(invariant.changes,true);
  assert.ok(invariant.occluded>0);
  for(const [i,title] of ['人物重建','高斯编辑','骨骼绑定','面部表演','服装编辑','数字演员'].entries()){
   await p.getByRole('button',{name:title,exact:true}).click();await p.waitForFunction(n=>document.querySelector('h1').textContent===n,title);
   assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   if(width===1440 || i===3)await p.screenshot({path:join(out,width+'-'+i+'.png'),fullPage:true});
  }
  await p.getByRole('button',{name:'面部表演',exact:true}).click();const old=await pose();
  await p.locator('#smile').fill('0.9');await p.waitForFunction(old=>document.querySelector('canvas').dataset.pose!==old,old);
  await p.locator('#jaw').fill('0.8');await p.locator('#blink').fill('0.2');
  await p.getByRole('button',{name:'保存本机状态'}).click();
  await p.reload();await p.waitForFunction(()=>document.querySelector('#smile')?.value==='0.9');
  assert.equal(await p.locator('#jaw').inputValue(),'0.8');
  const download=p.waitForEvent('download');await p.getByRole('button',{name:'导出实验 JSON'}).click();const handle=await download;
  const report=JSON.parse(await readFile(await handle.path(),'utf8'));assert.equal(report.provenance,'synthetic'); assert.equal(report.state.jaw,.8);
  await p.getByRole('button',{name:'数字演员',exact:true}).click();await p.locator('#clip').selectOption('wave');
  await p.locator('#time').fill('.1');await p.waitForFunction(()=>document.querySelector('canvas').dataset.frame==='0.100');const t=await pose();
  await p.locator('#time').fill('.25');await p.waitForFunction(()=>document.querySelector('canvas').dataset.frame==='0.250');assert.notEqual(await pose(),t);
  assert.deepEqual(errors,[]);await context.close();console.log(width+'x'+height+' pass');
 }
 assert.deepEqual(requests,[]);
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
