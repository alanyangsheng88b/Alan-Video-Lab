// SPDX-License-Identifier: GPL-3.0-or-later
// Standalone service glue. The frontend interacts only over HTTPS.
const LIMIT=2048, OUTPUT_LIMIT=2*1024*1024, ENGINE='sculta-3d@0.4.6';
const names={
 glb:['model.glb','model/gltf-binary'],
 stl:['model.stl','model/stl'],
 step:['model.step','model/step'],
 png:['preview.png','image/png'],
 svg:['blueprint.svg','image/svg+xml']
};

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
async function readBounded(request){
 let size=0;const chunks=[];const reader=request.body?.getReader();
 if(!reader)throw Error('Missing request');
 try{
  for(;;){
   const next=await reader.read();if(next.done)break;
   size+=next.value.byteLength;if(size>LIMIT){await reader.cancel();throw Error('Payload exceeds limit')}
   chunks.push(next.value);
  }
 }finally{reader.releaseLock()}
 const bytes=new Uint8Array(size);
 for(let at=0,i=0;i<chunks.length;i++){bytes.set(chunks[i],at);at+=chunks[i].byteLength}
 return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
}
function safeFile(format,bytes){
 if(!(bytes instanceof Uint8Array)||bytes.length<24||bytes.length>OUTPUT_LIMIT)throw Error('Invalid export');
 const text=new TextDecoder().decode(bytes.subarray(0,128));
 if(format==='glb'){
  const d=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  if(d.getUint32(0,true)!==0x46546c67||d.getUint32(4,true)!==2||d.getUint32(8,true)!==bytes.length)throw Error('Invalid GLB');
 }
 if(format==='stl'&&(bytes.length<84||new DataView(bytes.buffer,bytes.byteOffset,bytes.length).getUint32(80,true)*50+84!==bytes.length))throw Error('Invalid STL');
 if(format==='step'&&!text.startsWith('ISO-10303-21;'))throw Error('Invalid STEP');
 if(format==='png'&&!(bytes[0]===137&&text.slice(1,4)==='PNG'))throw Error('Invalid PNG');
 if(format==='svg'){
  const svg=new TextDecoder('utf-8',{fatal:true}).decode(bytes).replaceAll('url(#arr)','');
  if(!svg.includes('<svg xmlns="http://www.w3.org/2000/svg"')||/<\s*(?:script|foreignObject|iframe|image|use|animate|audio|video)\b|<!DOCTYPE|<!ENTITY|\bon[a-z]+\s*=|\b(?:href|src)\s*=|javascript\s*:|url\s*\(/i.test(svg))throw Error('Unsafe SVG');
 }
 return bytes;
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
 return {async fetch(request){
  // Hosting MUST be owner-only. Cloudflare Sites authenticates before forwarding.
  // Do not expose this same build on a public worker: Origin is not a credential.
  const origin=request.headers.get('Origin');
  const path=new URL(request.url).pathname;
  const headers=browserHeaders(front,origin);
  const json=(value,status=200)=>Response.json(value,{status,headers});
  if(origin&&origin!==front&&origin!==new URL(request.url).origin)return json({error:'Origin not approved'},403);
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
  const type=request.headers.get('content-type')?.split(';')[0].trim();
  if(type!=='application/json'&&type!=='text/plain')return json({error:'Unsupported content type'},415);
  if(Number(request.headers.get('content-length'))>LIMIT)return json({error:'Request too large'},413);
  let model,source;
  try{
   const raw=await readBounded(request);
   ({model,source}=compile(raw));
   if(!model||typeof source!=='string'||source.length>4096)throw Error('Invalid compiler output');
  }catch{return json({error:'Unsupported template or invalid metric parameters'},400)}
  let session, files;
  try{
   const engine=await loadEngine();
   session=engine.createSession();
   session.setUnit('mm');
   const result=session.eval(source,{strict:true});
   const ids=model.parts.map(part=>part.id).sort();
   if(result?.ok!==true||ids.join(',')!==Object.keys(result.parts??{}).sort().join(',')||
      ids.some(id=>{const p=result.parts[id];return !p.watertight||p.non_manifold_edges!==0||
        p.non_manifold_verts!==0||p.degenerate_faces!==0||p.nan_verts!==0;}))throw Error('Strict named geometry rejected');
   files={
    glb:safeFile('glb',session.exportSceneBytes('glb')).slice(),
    stl:safeFile('stl',session.exportSceneBytes('stl')).slice(),
    step:safeFile('step',session.exportSceneBytes('step')).slice(),
    png:safeFile('png',session.exportScenePngBytes(384,'quad')).slice(),
    svg:safeFile('svg',new TextEncoder().encode(session.exportSceneSvg()))
   };
   if(Object.values(files).reduce((sum,item)=>sum+item.length,0)>OUTPUT_LIMIT)throw Error('Export exceeds cap');
  }catch{return json({error:'Sculta strict export failed'},422)}
  finally{try{session?.free()}catch{/* upstream module state recovery is separate */}}
  return json({version:1,engine:ENGINE,model,source,files:Object.fromEntries(await Promise.all(Object.entries(files).map(async ([name,bytes])=>[name,await encode(name,bytes)])))});
 }};
}
