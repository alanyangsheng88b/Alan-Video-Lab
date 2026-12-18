const {webkit}=require(process.env.PLAYWRIGHT_MODULE);
const {readFile,writeFile}=require('node:fs/promises'),{join}=require('node:path');
(async()=>{const b=await webkit.launch();try{
const p=await b.newPage({viewport:{width:1440,height:750}});await p.route('**/*',async rt=>{const u=new URL(rt.request().url());if(u.pathname==='/')return rt.fulfill({contentType:'text/html',body:'<!doctype html><title>Render comparison</title>'}); const f=u.pathname;await rt.fulfill({contentType:f.endsWith('.mjs')?'text/javascript':f.endsWith('.css')?'text/css':'text/html',body:await readFile(join(__dirname,f))})});await p.goto('http://alan-bench.local/');
const side=process.argv[2]||'both';
let r=await p.evaluate(async side=>{
const dirs=side==='both'?['base','next']:[side], mods={};
for(const d of dirs)mods[d]=await import('/'+d+'/web/scene.mjs');
const c=document.createElement('canvas');c.width=470;c.height=510; const ctx=c.getContext('2d',{alpha:false,willReadFrequently:true});
const modes=['mesh','splat','hybrid'], values={}, stats={};const go=(dir,m,i)=>{const v=mods[dir];const cfg={...v.defaults,yaw:i*37-18,pitch:5,time:(i+.3)/13,clip:i>5?'wave':'walk',mode:m};const start=performance.now();const a=v.render(ctx,470,510,cfg,false);return {a,ms:performance.now()-start}};
for(const d of dirs)for(const m of modes){go(d,m,0);go(d,m,1);values[d+'-'+m]=[]}
for(let i=0;i<12;i++)for(const m of modes)for(const d of i%2===0?dirs:[...dirs].reverse()){const x=go(d,m,i);values[d+'-'+m].push(x.ms);stats[d+'-'+m]=x.a;}
const tracks={};for(const d of dirs)for(const m of modes){const t=values[d+'-'+m].slice().sort((a,b)=>a-b);tracks[d+'-'+m]={p50:(t[5]+t[6])/2,p90:t[10],times:t,metrics:stats[d+'-'+m]}}
return tracks;
},side);console.log(JSON.stringify(r,null,2)); await writeFile(join(__dirname,'evidence','bench-'+side+'.json'),JSON.stringify(r,null,2));
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1})
