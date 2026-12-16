// Local terminal only. Never put the operator credential in a command, project or browser.
import {request} from 'node:http';
import {createWriteStream} from 'node:fs';
import {link, lstat, mkdtemp, readFile, rm} from 'node:fs/promises';
import {join, dirname, resolve} from 'node:path';
import {pipeline} from 'node:stream/promises';
import {computeDir, computeHost, loadOperator, socketPath, startLocalWorker} from './worker.mjs';
import {hashResult} from './tools.mjs';

const usage='Usage: node server/compute-local/cli.mjs serve | capabilities | submit media-smoke [landscape|portrait] | submit motion-render INPUT.json | status ID | cancel ID | download ID NEW.mp4 | forget ID';
const dir=computeDir();
const base='/v1/compute';
const validId=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
async function call(method,path,input){
 const token=await loadOperator(dir);
 const bytes=input===undefined?null:Buffer.from(JSON.stringify(input));
 return new Promise((ok,bad)=>{
  const req=request({method,path,socketPath:socketPath(dir),headers:{Host:computeHost,Authorization:'Bearer '+token,
    ...(bytes?{'Content-Type':'application/json','Content-Length':bytes.length}:{})}},ok);
  req.setTimeout(12_000,()=>req.destroy(Error('local_worker_timeout')));
  req.once('error',err=>bad(err.code==='ECONNREFUSED'||err.code==='ENOENT'?Error('local_worker_not_running'):err));req.end(bytes);
 });
}
async function json(response){
 const parts=[];let size=0;
 for await(const bytes of response){size+=bytes.length;if(size>16_384)throw Error('invalid_local_reply');parts.push(bytes)}
 if(response.statusCode===204)return {};
 const data=JSON.parse(Buffer.concat(parts).toString('utf8'));
 if(response.statusCode<200||response.statusCode>=300)throw Error(typeof data?.error==='string'?data.error:'local_worker_failed');
 return data;
}
async function download(id,output){
 const destination=resolve(output);
 if(!/\.mp4$/i.test(destination))throw Error('Choose a new .mp4 filename');
 const stage=await mkdtemp(join(dirname(destination),'.alan-download-'));
 const local=join(stage,'result.mp4');
 try{
  const response=await call('GET',base+'/jobs/'+id+'/file');
  if(response.statusCode!==200)return await json(response);
  if(response.headers['content-type']!=='video/mp4'||!/^[a-f0-9]{64}$/.test(response.headers['x-alan-sha256']??'')){
   response.destroy();throw Error('invalid_local_result');
  }
  await pipeline(response,createWriteStream(local,{flags:'wx',mode:0o600}));
  const info=await hashResult(local);
  if(String(info.bytes)!==response.headers['content-length']||info.sha256!==response.headers['x-alan-sha256'])throw Error('invalid_local_result');
  await link(local,destination);
  return info;
 }finally{await rm(stage,{recursive:true,force:true})}
}

async function main(args){
 const [command,a,b]=args;
 if(command==='serve'&&args.length===1){
  const worker=await startLocalWorker({dir});
  for(const signal of ['SIGINT','SIGTERM'])process.once(signal,()=>{void worker.close().catch(()=>{process.exitCode=1})});
  return {status:'running',transport:'unix-socket',publicNetwork:false};
 }
 if(command==='capabilities'&&args.length===1)return json(await call('GET',base+'/capabilities'));
 if(command==='submit'&&a==='media-smoke'&&(args.length===2||args.length===3)&&['landscape','portrait'].includes(b??'landscape'))
  return json(await call('POST', base+'/jobs',{task:a,params:{orientation:b??'landscape'}}));
 if(command==='submit'&&a==='motion-render'&&args.length===3){
  const meta=await lstat(b);
  if(!meta.isFile()||meta.size>512*1024)throw Error('Use a regular motion project up to 512 KiB');
  const project=JSON.parse(await readFile(b,'utf8'));
  return json(await call('POST',base+'/jobs',{task:a,params:{project}}));
 }
 if(validId.test(a??'')){
  if(command==='status'&&args.length===2)return json(await call('GET',base+'/jobs/'+a));
  if(command==='cancel'&&args.length===2)return json(await call('DELETE',base+'/jobs/'+a));
  if(command==='download'&&args.length===3)return download(a,b);
  if(command==='forget'&&args.length===2)return json(await call('DELETE',base+'/jobs/'+a+'/file'));
 }
 throw Error(usage);
}
try{console.log(JSON.stringify(await main(process.argv.slice(2))))}
catch(e){console.error(e.message);process.exitCode=1}
