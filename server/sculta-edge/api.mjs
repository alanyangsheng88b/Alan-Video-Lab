// SPDX-License-Identifier: GPL-3.0-or-later
// Standalone service glue. The frontend interacts only over HTTPS.
import {bodyLimit as LIMIT,maxFile,formats as names,engine as ENGINE,checkCompilation,checkGeometry,checkOutputs} from '../sculta/checks.mjs';

function normalizedOrigin(url){
 const x=new URL(url);
 if(x.protocol!=='https:'||x.origin!==url||x.username||x.password)throw Error('Configure one exact HTTPS frontend origin');
 return x.origin;
}
function browserHeaders(front,origin){
 const h=new Headers({'Cache-Control':'private, no-store','Vary':'Origin','X-Content-Type-Options':'nosniff'});
 if(origin===front){
  h.set('Access-Control-Allow-Origin',front);
  h.set('Access-Control-Allow-Credentials','true');
 }
 return h;
}
class TooLarge extends Error {}
async function readBounded(request){
 const reader=request.body?.getReader();
 if(!reader)throw Error('Missing request');
 const bytes=new Uint8Array(LIMIT);
 let size=0,timer;
 const timeout=new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Body timeout')),5000)});
 try{
  for(;;){
   const next=await Promise.race([reader.read(),timeout]);
   if(next.done)break;
   if(size+next.value.byteLength>LIMIT)throw new TooLarge();
   bytes.set(next.value,size);size+=next.value.byteLength;
  }
 }catch(error){reader.cancel().catch(()=>{});throw error}
 finally{clearTimeout(timer);reader.releaseLock()}
 return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes.subarray(0,size)));
}
async function encode(format,bytes){
 const [name,mime]=names[format];
 const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',bytes));
 let binary='';
 for(let at=0;at<bytes.length;at+=8192)binary+=String.fromCharCode(...bytes.subarray(at,at+8192));
 return {name,mime,bytes:bytes.length,sha256:Array.from(digest,n=>n.toString(16).padStart(2,'0')).join(''),base64:btoa(binary)};
}

export function createCadWorker({frontendOrigin,compile,loadEngine}){
 const front=normalizedOrigin(frontendOrigin);
 let busy=false;
 return {async fetch(request){
  // Hosting MUST be owner-only. Cloudflare Sites authenticates before forwarding.
  // Do not expose this same build on a public worker: Origin is not a credential.
  const origin=request.headers.get('Origin');
  const target=new URL(request.url),path=target.pathname;
  const headers=browserHeaders(front,origin);
  const json=(value,status=200)=>Response.json(value,{status,headers});
  if(origin&&origin!==front&&origin!==target.origin)return json({error:'Origin not approved'},403);
  if(request.method==='GET'&&path==='/'){
   headers.set('Content-Type','text/html; charset=utf-8');
   headers.set('Content-Security-Policy',"default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
   return new Response('<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Sculta 建模服务</title><style>body{margin:0;background:#071323;color:#edf5ff;font:16px/1.7 system-ui}main{max-width:36rem;margin:15vh auto;padding:1.5rem}a{display:inline-block;padding:.65rem 1rem;background:#15506a;color:#ddfbff;border-radius:.7rem}</style><main><h1>Sculta 云建模服务已连接</h1><p>引擎：Sculta 0.4.6。返回科学 CAD，审阅尺寸后选择「服务生成」。无需在浏览器输入 API 密钥。</p><a href="'+front+'/?studio=cad">返回科学 CAD 工作室</a></main></html>',{headers});
  }
  if(request.method==='GET'&&path==='/health')return json({status:'ready',engine:ENGINE});
  if(path!=='/api/sculta/generate')return json({error:'Not found'},404);
  if(request.method==='OPTIONS'&&origin===front){
   headers.set('Access-Control-Allow-Methods','POST');
   headers.set('Access-Control-Allow-Headers','Content-Type');
   return new Response(null,{status:204,headers});
  }
  if(request.method!=='POST')return json({error:'POST required'},405);
  if(target.search||target.hash)return json({error:'Unsupported request path'},404);
  const type=request.headers.get('content-type')?.split(';')[0].trim().toLowerCase();
  if((type!=='application/json'&&type!=='text/plain')||request.headers.get('content-encoding'))
   return json({error:'Unsupported content type'},415);
  if(Number(request.headers.get('content-length'))>LIMIT)return json({error:'Request too large'},413);
  let model,source;
  try{
   const raw=await readBounded(request);
   ({model,source}=compile(raw));
   checkCompilation({model,source});
  }catch(e){
   if(e instanceof TooLarge)return json({error:'Request too large'},413);
   return json({error:'Unsupported template or invalid metric parameters'},400);
  }
  if(busy)return json({error:'Modeling service busy'},429);
  busy=true;
  let session;
  const start=Date.now(),signal=request.signal;
  // Worker time may not advance during synchronous WASM. These checks avoid
  // starting another stage; only the host can interrupt a running stage.
  const stopped=()=>signal?.aborted||Date.now()-start>20000;
  const guard=()=>{if(stopped())throw Error('Aborted')};
  try{
   guard();
   const engine=await loadEngine();
   guard();
   session=engine.createSession();
   session.setUnit('mm');
   const result=session.eval(source,{strict:true});
   if(result?.ok!==true||result.warnings?.length)throw Error('Strict geometry rejected');
   checkGeometry(model,result.parts);
   const files={};let total=0;
   for(const format of Object.keys(names)){
    guard();
    const data=format==='png'?session.exportScenePngBytes(384,'quad'):
      format==='svg'?new TextEncoder().encode(session.exportSceneSvg()):session.exportSceneBytes(format);
    if(!(data instanceof Uint8Array)||data.length>maxFile||(total+=data.length)>2*maxFile)
     throw Error('Export exceeds cap');
    files[format]=data.slice();
   }
   checkOutputs(model,result.parts,files);
   guard();
   const encoded=await Promise.all(Object.entries(files).map(async ([name,bytes])=>[name,await encode(name,bytes)]));
   guard();
   return json({version:1,engine:ENGINE,model,source,files:Object.fromEntries(encoded)});
  }catch{
   if(stopped())return json({error:'Modeling cancelled or timed out'},signal?.aborted?499:504);
   return json({error:'Sculta strict export failed'},422);
  }finally{
   try{session?.free()}catch{/* upstream module state recovery is separate */}
   busy=false;
  }
 }};
}
