// Optional single-operator local queue. The listener has NO TCP address.
import {createServer} from 'node:http';
import {createReadStream, constants as FS} from 'node:fs';
import {createHash, randomBytes, randomUUID, timingSafeEqual} from 'node:crypto';
import {chmod, lstat, mkdir, mkdtemp, open, rm, writeFile} from 'node:fs/promises';
import {homedir} from 'node:os';
import {join, resolve} from 'node:path';
import {pipeline} from 'node:stream/promises';
import {hashResult, inspectLocalTools, launchLocalJob, MAX_BODY_BYTES, normalizeJob} from './tools.mjs';

const HEADER='alan-local-worker';
const TOKEN=/^[A-Za-z0-9_-]{43}$/;
const route=/^\/v1\/compute\/jobs(?:\/([a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})(\/file)?)?$/;
const digest=value=>createHash('sha256').update(value).digest();
const active=job=>job&&(job.status==='queued'||job.status==='running');
const failure=(status,code)=>{throw Object.assign(Error(code),{status,code})};
const ownMode=(m,mask)=>m.uid===process.getuid()&&(m.mode&0o777)===mask;

export const computeDir=()=>resolve(process.env.ALAN_COMPUTE_HOME||join(homedir(),'.alan-compute'));
export const socketPath=dir=>join(dir,'worker.sock');
export const computeHost=HEADER;
const operatorPath=dir=>join(dir,'operator.key');

async function validDir(dir,create=false){
 if(process.platform!=='darwin'&&process.platform!=='linux')throw Error('Unix worker requires macOS or Linux');
 if(Buffer.byteLength(socketPath(dir))>100)throw Error('Use a shorter ALAN_COMPUTE_HOME path');
 if(create)await mkdir(dir,{mode:0o700}).catch(e=>{if(e.code!=='EEXIST')throw e;});
 const m=await lstat(dir);
 if(!m.isDirectory()||!ownMode(m,0o700))throw Error('Expected an operator-owned, real 0700 directory');
}
export async function loadOperator(dir,{create=false}={}){
 await validDir(dir,create);
 if(create){
  const name=operatorPath(dir);
  await writeFile(name,randomBytes(32).toString('base64url')+'\n',{flag:'wx',mode:0o600})
   .catch(e=>{if(e.code!=='EEXIST')throw e;});
 }
 const file=await open(operatorPath(dir),FS.O_RDONLY|FS.O_NOFOLLOW|FS.O_NONBLOCK);
 try{
  const m=await file.stat();
  if(!m.isFile()||!ownMode(m,0o600)||m.size!==44||m.nlink!==1)throw Error('Expected an operator-owned 0600 auth file');
  const value=(await file.readFile('ascii')).trim();
  if(!TOKEN.test(value))throw Error('Invalid local auth file');
  return value;
 }finally{await file.close()}
}
function authenticate(req,allowed){
 const value=req.headers.authorization??'';
 if(req.headersDistinct.authorization?.length!==1||!value.startsWith('Bearer ')||!TOKEN.test(value.slice(7))||
    !timingSafeEqual(allowed,digest(value.slice(7))))failure(401,'authorization_required');
 if(req.headers.host!==HEADER||req.headers.origin!==undefined||req.headers['sec-fetch-site']!==undefined)
  failure(403,'local_client_only');
}
async function parseBody(req){
 if(!/^application\/json(?:;\s*charset=utf-8)?$/i.test(req.headers['content-type']??'')||
    req.headers['content-encoding']!==undefined)failure(415,'json_only');
 if(Number(req.headers['content-length'])>MAX_BODY_BYTES)failure(413,'body_too_large');
 const chunks=[];let bytes=0;
 for await(const chunk of req.iterator({destroyOnReturn:false})){
  bytes+=chunk.length;
  if(bytes>MAX_BODY_BYTES)failure(413,'body_too_large');
  chunks.push(chunk);
 }
 try{return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks)))}
 catch{failure(400,'invalid_json')}
}
function describe(job){
 const {id,task,status,frames,rendered,createdAt,startedAt,finishedAt,error,result}=job;
 return {id,task,status,frames,rendered,createdAt,...(startedAt?{startedAt}:{}),...(finishedAt?{finishedAt}:{}),
   ...(error?{error}:{}),...(result?{result}:{})};
}

export async function createLocalController({dir=computeDir(),ttlMs=600_000,timeoutMs=180_000,
 inspect=inspectLocalTools,launch=launchLocalJob}={}){
 dir=resolve(dir);
 if(!Number.isSafeInteger(ttlMs)||ttlMs<10||ttlMs>900_000||!Number.isSafeInteger(timeoutMs)||timeoutMs<10||
    timeoutMs>240_000)throw Error('Invalid worker limits');
 const allowed=digest(await loadOperator(dir,{create:true}));
 const root=await mkdtemp(join(dir,'session-'));
 const jobs=new Map();
 let running,closing=false,receipt,probing;
 const getReceipt=async()=>{
  if(receipt&&Date.now()-receipt.capturedAt<60_000)return receipt;
  probing??=Promise.resolve().then(()=>inspect(root)).then(value=>receipt=value).finally(()=>probing=undefined);
  return probing;
 };
 const expire=job=>!active(job)&&!!job.finishedAt&&Date.now()-job.finishedAt>=ttlMs;
 const drop=async job=>{
  jobs.delete(job.id);
  await rm(job.dir,{recursive:true,force:true});
 };
 const gc=()=>Promise.allSettled([...jobs.values()].filter(expire).map(drop));
 function next(){
  if(closing||running)return;
  const job=[...jobs.values()].find(item=>item.status==='queued');
  if(!job)return;
  running=job;job.status='running';job.startedAt=Date.now();
  job.controller=new AbortController();
  const deadline=setTimeout(()=>{job.error='timeout';job.controller.abort()},timeoutMs).unref();
  job.finished=(async()=>{
   try{
    await mkdir(job.dir,{mode:0o700});
    job.controller.signal.throwIfAborted();
    const result=await launch(job,job.controller.signal,n=>job.rendered=Math.max(job.rendered,n));
    job.controller.signal.throwIfAborted();
    job.result=result;job.rendered=job.frames;job.status='completed';
   }catch{
    if(job.error==='cancelled')job.status='cancelled';
    else {job.status='failed';job.error??='render_failed'}
    await rm(job.dir,{recursive:true,force:true}).catch(()=>{});
   }finally{
    clearTimeout(deadline);
    delete job.params;
    job.finishedAt=Date.now();running=undefined;next();
   }
  })();
 }
 async function cancel(job){
  if(job.status==='queued'){
   delete job.params;job.status='cancelled';job.error='cancelled';job.finishedAt=Date.now();
  }else if(job.status==='running'){
   if(!job.controller.signal.aborted){job.error='cancelled';job.controller.abort()}
   await job.finished;
  }
 }
 const verified=async job=>{
  const info=await hashResult(join(job.dir,'output.mp4')).catch(()=>null);
  return info?.sha256===job.result.sha256&&info.bytes===job.result.bytes&&jobs.get(job.id)===job;
 };
 const gcTimer=setInterval(()=>{void gc()},Math.min(ttlMs,30_000)).unref();
 const headers={'Cache-Control':'private, no-store','Content-Security-Policy':"default-src 'none'",'X-Content-Type-Options':'nosniff','Connection':'close'};
 const handle=async(req,res)=>{
  function reply(status,body){
   res.writeHead(status,{...headers,'Content-Type':'application/json; charset=utf-8'});
   res.end(body!==undefined?JSON.stringify(body):undefined);
  }
  try{
   authenticate(req,allowed);
   if(req.url==='/v1/compute/capabilities'){
    if(req.method!=='GET')failure(405,'method_not_allowed');
    return reply(200,await getReceipt());
   }
   const match=route.exec(req.url??'');
   if(!match)failure(404,'not_found');
   const [,id,file]=match;
   if(!id){
    if(req.method!=='POST')failure(405,'method_not_allowed');
    if(closing)failure(503,'stopping');
    const raw=await parseBody(req);
    const cap=await getReceipt();
    let plan;
    try{plan=await normalizeJob(raw,cap)}
    catch(e){
     if(e.message==='body_too_large')failure(413,'body_too_large');
     if(e.message==='capability_unavailable')failure(409,e.message);
     failure(422,['invalid_request','unsupported_task','invalid_preset','work_limit'].includes(e.message)?e.message:'invalid_project');
    }
    await gc();
    const duplicate=[...jobs.values()].find(j=>j.key===plan.key&&(active(j)||j.status==='completed'));
    if(duplicate){
     if(active(duplicate))return reply(202,{...describe(duplicate),reused:true});
     if(!await verified(duplicate)){await drop(duplicate);failure(409,'result_integrity_failed')}
     return reply(200,{...describe(duplicate),reused:true});
    }
    if(closing)failure(503,'stopping');
    if([...jobs.values()].filter(active).length>=3||jobs.size>=6)failure(429,'queue_full');
    const uid=randomUUID();
    const job={...plan,id:uid,status:'queued',rendered:0,dir:join(root,uid),createdAt:Date.now()};
    jobs.set(uid,job);
    reply(202,describe(job));next();return;
   }
   const job=jobs.get(id);
   if(!job||expire(job))failure(404,'not_found');
   if(req.method==='DELETE'&&!file){await cancel(job);return reply(200,describe(job))}
   if(req.method==='DELETE'&&file){
    if(active(job))failure(409,'still_running');
    await drop(job);return reply(204);
   }
   if(req.method!=='GET')failure(405,'method_not_allowed');
   if(!file)return reply(200,describe(job));
   if(job.status!=='completed')failure(409,'result_not_ready');
   if(!await verified(job)){await drop(job);failure(409,'result_integrity_failed')}
   res.writeHead(200,{...headers,'Content-Type':'video/mp4','Content-Length':job.result.bytes,
     'Content-Disposition':'attachment; filename="alan-result.mp4"','X-Alan-SHA256':job.result.sha256});
   await pipeline(createReadStream(join(job.dir,'output.mp4')),res);
  }catch(error){
   if(res.headersSent)return res.destroy();
   reply(error.status??500,{error:error.code&&error.status?error.code:'internal_error'});
  }
 };
 let cleanup;
 return {handle,close:()=>cleanup??=(async()=>{
  closing=true;clearInterval(gcTimer);
  for(const job of jobs.values())if(job.status==='queued')await cancel(job);
  if(running)await cancel(running);
  if(probing)await probing.catch(()=>{});
  jobs.clear();await rm(root,{recursive:true,force:true});
 })()};
}

export async function startLocalWorker(options={}){
 const dir=resolve(options.dir??computeDir());
 const controller=await createLocalController({...options,dir});
 const http=createServer({maxHeaderSize:4096,headersTimeout:5000,requestTimeout:10000,connectionsCheckingInterval:1000},controller.handle);
 http.maxConnections=12;
 http.setTimeout(12_000);
 const socket=socketPath(dir);
 try{
  await new Promise((ok,bad)=>{
   http.once('error',bad);
   http.listen(socket,()=>{http.removeListener('error',bad);ok()});
  });
  await chmod(socket,0o600);
 }catch(e){
  if(http.listening)await new Promise(ok=>http.close(ok));
  await controller.close();
  throw Object.assign(Error(e.code==='EADDRINUSE'?'Local socket already exists; use the running worker or check the documented stale-socket recovery.':e.message),{code:e.code});
 }
 let closed;
 return {socket,close:()=>closed??=(async()=>{
  const stopped=new Promise(ok=>http.close(ok));
  await controller.close();
  http.closeAllConnections();await stopped;
 })()};
}
