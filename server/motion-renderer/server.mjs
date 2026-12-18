// Short-lived, isolated CPU queue. Bind to loopback, not to an Internet interface.
// An authenticated reverse proxy or local CLI caller supplies one bearer per owner.
import {fork} from 'node:child_process';
import {randomUUID, createHash, timingSafeEqual} from 'node:crypto';
import {createReadStream} from 'node:fs';
import {mkdir, mkdtemp, writeFile, rm, readFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import {tmpdir} from 'node:os';
import {join, resolve} from 'node:path';
import {pipeline} from 'node:stream/promises';
import {fileURLToPath} from 'node:url';
import {maxInputBytes, normalizeProject} from './project.mjs';

const sha = data=>createHash('sha256').update(data).digest('hex');
async function hashFile(path) {
  const hash=createHash('sha256');
  for await(const chunk of createReadStream(path))hash.update(chunk);
  return hash.digest('hex');
}
const fail = (status,code)=>{throw Object.assign(Error(code),{status,code});};
function identity(req, allowed, origin) {
  const auth=req.headers.authorization??'';
  if(req.headersDistinct.authorization?.length!==1 || !/^Bearer [0-9A-Za-z_-]{32,128}$/.test(auth))
    fail(401,'authorization_required');
  const digest=Buffer.from(sha(auth.slice(7)),'hex');
  const owner=allowed.findIndex(d=>timingSafeEqual(d,digest));
  if(owner<0)fail(401,'authorization_required');
  const site=req.headers['sec-fetch-site'];
  const expected=origin??'http://127.0.0.1:'+req.socket.localPort;
  if((site && !['same-origin','none'].includes(site)) ||
    (req.headers.origin!==undefined && req.headers.origin!==expected))fail(403,'origin_forbidden');
  return owner;
}
async function parseJob(req) {
  const content=req.headers['content-type']??'';
  if(!/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(content) ||
    req.headers['content-encoding'])fail(415,'json_only');
  if(Number(req.headers['content-length'])>maxInputBytes)fail(413,'body_too_large');
  let size=0;
  const chunks=[];
  for await(const chunk of req.iterator({destroyOnReturn:false})) {
    size+=chunk.length;
    if(size>maxInputBytes)fail(413,'body_too_large');
    chunks.push(chunk);
  }
  const body=Buffer.concat(chunks);
  let raw, plan;
  try { raw=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(body)); }
  catch { fail(400,'invalid_json'); }
  try { plan=normalizeProject(raw); } catch { fail(422,'unsupported_motion_scene'); }
  return {body,frames:plan.frames,key:sha(JSON.stringify(plan))};
}

const childPath=fileURLToPath(new URL('./cli.mjs',import.meta.url));
const active = job=>job.status==='running'||job.status==='queued';
const resultPath = job=>join(job.dir,'result.mp4');
function describe(job) {
  const {id,status,rendered,frames,error,result}=job;
  return {id,status,rendered,frames,...(error?{error}:{}),...result};
}
function kill(job) {
  // Detached POSIX process group includes FFmpeg. Never signal a reused PID.
  if(job.child?.pid && job.child.exitCode===null && job.child.signalCode===null) {
    try { process.kill(-job.child.pid,'SIGKILL'); }
    catch(error){ if(error.code!=='ESRCH')throw error; }
  }
}
function launch(job,timeoutMs) {
  const env={};
  for(const key of ['PATH','ALAN_CJK_REGULAR','ALAN_CJK_BOLD','LANG','LC_ALL','FONTCONFIG_PATH'])
    if(process.env[key]) env[key]=process.env[key];
  env.HOME=job.dir; env.TMPDIR=job.dir; env.RAYON_NUM_THREADS='2';
  return new Promise((resolve,reject)=>{
    const child=job.child=fork(childPath,[join(job.dir,'scene.json'),resultPath(job)],{
      cwd:job.dir, env, detached:true, execArgv:['--max-old-space-size=256'], stdio:['ignore','ignore','ignore','ipc']
    });
    let result;
    const timer=setTimeout(()=>{job.error='timeout';kill(job);},timeoutMs).unref();
    child.on('message',m=>{
      if(Number.isInteger(m.rendered) && m.rendered<=job.frames)job.rendered=m.rendered;
      if(m.result)result=m.result;
    });
    child.on('error',()=>{job.error='worker_error';});
    child.once('close',code=>{
      clearTimeout(timer);
      delete job.child;
      if(code!==0 || !result || job.error || result.frames!==job.frames)reject(Error('render_failed'));
      else resolve(result);
    });
  });
}

export async function createMotionService({tokens,origin,timeoutMs=240_000,ttlMs=900_000}={}) {
  if(process.platform==='win32')throw Error('This queue requires Linux or macOS');
  if(!Array.isArray(tokens)||!tokens.length||tokens.length>128||
    !tokens.every(t=>typeof t==='string'&&/^[a-f0-9]{64}$/.test(t))||new Set(tokens).size!==tokens.length)
    throw Error('Expected unique SHA-256 digests, one per operator');
  if(origin!==undefined && (!/^https:\/\//.test(origin) || new URL(origin).origin!==origin))
    throw Error('Expected a canonical HTTPS origin with no path');
  if(!Number.isInteger(timeoutMs)||timeoutMs<1||timeoutMs>240_000||
    !Number.isInteger(ttlMs)||ttlMs<1||ttlMs>900_000)throw Error('Invalid lifetime');
  const allowed=tokens.map(t=>Buffer.from(t,'hex'));
  const root=await mkdtemp(join(tmpdir(),'alan-motion-'));
  const jobs=new Map();
  let running,closing=false;

  async function drop(job) {
    jobs.delete(job.id);
    if(job===running){
      kill(job);
      await job.finished;
    }
    await rm(job.dir,{force:true,recursive:true});
  }
  function next(){
    if(running||closing)return;
    const job=[...jobs.values()].find(j=>j.status==='queued');
    if(!job)return;
    running=job;
    job.status='running';
    job.finished=(async()=>{
      try {
        await mkdir(job.dir,{mode:0o700});
        await writeFile(join(job.dir,'scene.json'),job.body,{mode:0o600,flag:'wx'});
        delete job.body;
        if(!jobs.has(job.id))return;
        job.result=await launch(job,timeoutMs);
        await rm(join(job.dir,'scene.json'),{force:true});
        job.status='completed';
      } catch {
        job.status='failed';
        job.error??='render_failed';
        delete job.body; delete job.result;
        await rm(job.dir,{recursive:true,force:true}).catch(()=>{});
      } finally {
        job.expires=Date.now()+ttlMs;
        running=null;
        next();
      }
    })();
  }
  const expired=job=>!active(job)&&Date.now()>=job.expires;
  const gc=setInterval(()=>{
    for(const job of jobs.values())if(expired(job))drop(job).catch(()=>{});
  },Math.min(ttlMs,30_000)).unref();

  const server=createServer({maxHeaderSize:8192,headersTimeout:5_000,requestTimeout:10_000,connectionsCheckingInterval:1000},async(req,res)=>{
    const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'",'Connection':'close'};
    function reply(status,body){
      res.writeHead(status,{...headers,'Content-Type':'application/json; charset=utf-8'});
      res.end(body?JSON.stringify(body):undefined);
    }
    try{
      const owner=identity(req,allowed,origin);
      const route=/^\/v1\/motion\/jobs(?:\/([a-f0-9-]{36})(\/file)?)?$/.exec(req.url);
      if(!route)fail(404,'not_found');
      const [,id,file]=route;
      if(!id) {
        if(req.method!=='POST')fail(405,'method_not_allowed');
        const input=await parseJob(req);
        const list=()=>[...jobs.values()];
        const duplicate=list().find(j=>j.owner===owner && j.key===input.key && !expired(j) && j.status!=='failed');
        if(duplicate) {
          if(active(duplicate))return reply(202,describe(duplicate));
          if(await hashFile(resultPath(duplicate)).catch(()=>null)===duplicate.result.sha256 && jobs.has(duplicate.id))
            return reply(200,describe(duplicate));
          await drop(duplicate);
          fail(409,'bad_cache_repost');
        }
        if(closing)fail(503,'stopping');
        if(list().filter(active).length>=5 || list().filter(j=>j.owner===owner && active(j)).length>=2 ||
          jobs.size>=12)fail(429,'queue_full');
        const uid=randomUUID();
        const job={id:uid,owner,status:'queued',rendered:0,dir:join(root,uid),...input};
        jobs.set(job.id,job);
        reply(202,describe(job));
        next();
        return;
      }
      const job=jobs.get(id);
      if(!job||job.owner!==owner||expired(job))fail(404,'not_found');
      if(req.method==='DELETE' && !file){await drop(job);return reply(204);}
      if(req.method!=='GET')fail(405,'method_not_allowed');
      if(!file)return reply(200,describe(job));
      if(job.status!=='completed')fail(409,'result_not_ready');
      if(await hashFile(resultPath(job)).catch(()=>null)!==job.result.sha256 || !jobs.has(job.id)){
        await drop(job);
        fail(409,'bad_cache_repost');
      }
      res.writeHead(200,{...headers,'Content-Type':'video/mp4','Content-Length':job.result.bytes,
        'Content-Disposition':'attachment; filename="alan-motion.mp4"'});
      await pipeline(createReadStream(resultPath(job)),res);
    } catch(error) {
      if(res.headersSent)return res.destroy();
      if(error.status)reply(error.status,{error:error.code});
      else reply(500,{error:'internal_error'});
    }
  });
  server.maxConnections=16;
  server.setTimeout(60_000);
  return {server,async close(){
    if(closing)return;
    closing=true;
    clearInterval(gc);
    server.close();server.closeAllConnections();
    await Promise.all([...jobs.values()].map(drop));
    await rm(root,{recursive:true,force:true});
  }};
}

if (process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  const port=Number(process.env.ALAN_MOTION_PORT??8794);
  if(!Number.isInteger(port)||port<1024||port>65535)throw Error('Invalid ALAN_MOTION_PORT');
  const tokenPath=process.env.ALAN_MOTION_DIGESTS;
  if(!tokenPath)throw Error('Set ALAN_MOTION_DIGESTS to a protected file of SHA-256 hashes');
  const tokens=(await readFile(tokenPath,'utf8')).trim().split(/\r?\n/);
  const service=await createMotionService({tokens,origin:process.env.ALAN_MOTION_ORIGIN});
  const host=process.env.ALAN_MOTION_CONTAINER==='1'?'0.0.0.0':'127.0.0.1';
  service.server.listen(port,host,()=>console.log('Alan Motion CPU queue listening on '+host+':'+port));
  for(const signal of ['SIGINT','SIGTERM'])process.once(signal,()=>void service.close());
}
