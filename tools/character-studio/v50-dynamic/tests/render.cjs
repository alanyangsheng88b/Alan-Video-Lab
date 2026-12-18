const {webkit}=require(process.env.PLAYWRIGHT_MODULE);
const {readFile,mkdir,writeFile}=require('node:fs/promises');
const {join}=require('node:path');
const base=join(__dirname,'..','web'), output=join(__dirname,'..','out');
(async()=>{
 const browser=await webkit.launch();
 try{
 const page=await browser.newPage({viewport:{width:1440,height:820}}),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',async route=>{
  const u=new URL(route.request().url());
  if(u.origin!=='http://alan.local')return route.abort();
  const file=u.pathname.slice(1)||'index.html';
  await route.fulfill({contentType:{html:'text/html',css:'text/css',mjs:'text/javascript'}[file.split('.').at(-1)],body:await readFile(join(base,file))});
 });
 await page.goto('http://alan.local');await mkdir(join(output,'frames'),{recursive:true});
 const begin=Date.now(), values=[];
 for(let i=0;i<72;i++){
  const result=await page.evaluate(async i=>{
   const {render,defaults}=await import('/scene.mjs');
   const out=document.createElement('canvas');out.width=1440;out.height=600;const o=out.getContext('2d',{alpha:false});
   o.fillStyle='#131d24';o.fillRect(0,0,1440,600);
   const v=document.createElement('canvas');v.width=470;v.height=510;const c=v.getContext('2d',{alpha:false});
   const m=['mesh','splat','hybrid'], labels=['MESH','BOUND GAUSSIANS','HYBRID'], metrics=[];
   const state={...defaults,yaw:(-20+220*i/71),pitch:5,time:(i%36)/36,clip:i<36?'walk':'wave',smile:.30+.23*Math.sin(i/71*Math.PI)};
   for(let j=0;j<3;j++){
    const start=performance.now(),result=render(c,470,510,{...state,mode:m[j]});metrics.push({count:result.count,culled:result.culled,pose:result.checksum,ms:performance.now()-start});
    o.drawImage(v,5+j*480,50);o.fillStyle='#b0e8dd';o.font='bold 16px sans-serif';o.fillText(labels[j],20+j*480,34);
   }
   o.font='14px monospace';o.fillStyle='#c2cfd4';o.fillText(`CPU CANVAS 2D / SYNTHETIC, NOT TRAINED   |   IDENTICAL CAMERA / FRAME   |   ${state.clip.toUpperCase()}   |   VIEW ${state.yaw.toFixed(0)} DEG`,20,584);
   return {png:out.toDataURL('image/png').split(',')[1],metrics};
  },i);
  if(new Set(result.metrics.map(m=>m.pose)).size!==1)throw Error('Diverging pose between modes');
  values.push(result.metrics);await writeFile(join(output,'frames',String(i).padStart(3,'0')+'.png'),Buffer.from(result.png,'base64'));
 }
 if(errors.length)throw Error(errors.join(', '));
 const median=a=>a.sort((x,y)=>x-y)[Math.floor(a.length/2)];
 await writeFile(join(output,'render-receipt.json'),JSON.stringify({frames:values.length,totalWallMs:Date.now()-begin,renderSubmissionMedianMs:['mesh','splat','hybrid'].map((mode,i)=>({mode,ms:median(values.map(r=>r[i].ms))})),firstFrame:values[0],interpretation:'JavaScript Canvas draw-command submission timing; not FPS'},null,2));
 }finally{await browser.close()}
})().catch(x=>{console.error(x);process.exitCode=1});
