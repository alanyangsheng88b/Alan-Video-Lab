// Node-only boundary: no browser imports, engine linkage, shell or user-supplied filenames.
import {spawn} from 'node:child_process';
import {createHash} from 'node:crypto';
import {lstat,mkdtemp,readFile,realpath,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {compileScultaRequest} from '../../src/sculta-model.mjs';
import {checkOutputs,formats} from './checks.mjs';

const engine='sculta-3d@0.4.6';
const root=fileURLToPath(new URL('./node_modules/sculta-3d',import.meta.url));
const hash=b=>createHash('sha256').update(b).digest('hex');
const maxFile=1<<20;
export const bodyLimit=4096;
export class ProviderError extends Error {
 constructor(code,message,status=500){super(message);this.code=code;this.status=status}
}
export function failure(error){
 return error instanceof ProviderError?error:new ProviderError('GENERATION_FAILED','生成失败，未提交部分结果');
}
const invalid=()=>new ProviderError('INVALID_REQUEST','只接受指定模板及范围内的数值参数',400);
const tooLarge=()=>new ProviderError('BODY_TOO_LARGE','请求超过 4096 字节',413);
const denied=()=>new ProviderError('ENGINE_UNAVAILABLE','请先安装锁定的 Sculta 0.4.6 服务依赖',503);
const cancelled=()=>new ProviderError('CANCELLED','已取消生成',499);
const timeout=()=>new ProviderError('TIMEOUT','建模超时，任务已终止',504);

export async function readRequest(stream){
 const buffers=[];let length=0;
 for await(const b of stream.iterator({destroyOnReturn:false})){
  length+=b.length;
  if(length>bodyLimit)throw tooLarge();
  buffers.push(b);
 }
 try{return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(buffers)))}
 catch{throw invalid()}
}
function compile(input){
 try{
  const result=compileScultaRequest(input);
  if(result.model.engine!==engine||result.model.unit!=='mm'||result.source.length>8192||
   /\b(load|import|read|exec|open|include|export)\s*\(/i.test(result.source))throw invalid();
  return result;
 }catch{throw invalid()}
}
// npm ci authenticates the complete release via SRI. Check the execution subset
// again before each job, including the optional bridge imported by the CLI.
const pinned={
 'bin/sculta.mjs':'400d1d9256c8f22156babce7c170d29d1be823c2570b9d26a72c36a8f2e0bde8',
 'bin/blend-bridge.mjs':'b288daeb505759e64e5f10b5dae15ecbca3ea566e2b612350a18bef1c9b6b451',
 'lib/index.mjs':'ea8bf5ed94d6e9ab26a75b762e4c8164b5fc46aab882f284df094b10e6070ed8',
 'lib/edge.mjs':'4c73b5e9549e013d5504ea6e3fe70de6c7cf0b5a159bd4196a613e59f2d7ee1f',
 'wasm/sculta.wasm':'ecc2059dc9b40a2a5a0be4de0147a12227dbd45405714ecfccac6bb23f4513d3'
};
async function verifyEngine(){
 try{
  const p=JSON.parse(await readFile(join(root,'package.json'),'utf8'));
  if(p.name+'@'+p.version!==engine||await realpath(root)!==root)throw denied();
  for(const [path,sha] of Object.entries(pinned)){
   const file=join(root,path);
   if(await realpath(file)!==file||hash(await readFile(file))!==sha)throw denied();
  }
 }catch{throw denied()}
}
async function getFile(dir,name){
 const path=join(dir,name),meta=await lstat(path);
 if(!meta.isFile()||meta.size<100||meta.size>maxFile)throw failure();
 return readFile(path);
}
function run(dir,source,format,signal){
 const args=['--permission','--allow-fs-read='+root,'--allow-fs-read='+dir,'--allow-fs-write='+dir,
  '--max-old-space-size=96','--wasm-max-mem-pages=2048',join(root,'bin/sculta.mjs'),
  'eval','--strict','--scene','--unit','mm','--json','--out',formats[format][0]];
 if(format==='glb')args.push('--render','preview.png','--size','384','--view','quad','--draw','blueprint.svg');
 return new Promise((resolve,reject)=>{
  signal.throwIfAborted();
  const child=spawn(process.execPath,[...args,'-'],{cwd:dir,env:{},shell:false,windowsHide:true,stdio:'pipe'});
  const stdout=[];let bytes=0,fault;
  const kill=()=>{if(child.exitCode===null)child.kill('SIGKILL')};
  signal.addEventListener('abort',kill,{once:true});
  child.on('error',()=>{fault=denied()});
  child.stdin.on('error',()=>{fault=failure()});
  for(const stream of [child.stdout,child.stderr])stream.on('data',b=>{
   bytes+=b.length;
   if(bytes>65536){fault=failure();kill()}
   else if(stream===child.stdout)stdout.push(b);
  });
  child.once('close',code=>{
   signal.removeEventListener('abort',kill);
   if(signal.aborted)return reject(signal.reason);
   if(fault)return reject(fault);
   try{
    const report=JSON.parse(Buffer.concat(stdout).toString());
    if(code!==0||!report.ok||report.warnings?.length)throw failure();
    resolve(report.parts);
   }catch{reject(new ProviderError('GEOMETRY_FAILED','严格实体检查或导出失败',422))}
  });
  child.stdin.end(source);
 });
}

// One slot per service process. Reject instead of building an unbounded queue.
// Options are available solely to the host, not derived from the JSON request.
let active=false;
export async function generateSculta(input,{signal,timeoutMs=20000}={}){
 const {model,source}=compile(input);
 if(signal?.aborted)throw cancelled();
 if(active)throw new ProviderError('BUSY','服务正忙，请稍后重试',429);
 if(!Number.isInteger(timeoutMs)||timeoutMs<1||timeoutMs>20000)throw invalid();
 active=true;
 const controller=new AbortController(),abort=()=>controller.abort(cancelled());
 signal?.addEventListener('abort',abort,{once:true});
 const timer=setTimeout(()=>controller.abort(timeout()),timeoutMs);
 let dir;
 try{
  await verifyEngine();
  controller.signal.throwIfAborted();
  dir=await mkdtemp(join(await realpath(tmpdir()),'alan-sculta-'));
  const parts=await run(dir,source,'glb',controller.signal);
  for(const fmt of ['stl','step'])await run(dir,source,fmt,controller.signal);
  const raw={},files={};let total=0;
  for(const [key,[name,mime]] of Object.entries(formats)){
   const data=await getFile(dir,name);total+=data.length;
   if(total>2*maxFile)throw failure();
   raw[key]=data;
   files[key]={name,mime,bytes:data.length,sha256:hash(data),base64:data.toString('base64')};
  }
  checkOutputs(model,parts,raw);
  controller.signal.throwIfAborted();
  return {version:1,engine,model,source,files};
 }catch(error){throw failure(error)}
 finally{
  clearTimeout(timer);signal?.removeEventListener('abort',abort);
  try{if(dir)await rm(dir,{recursive:true,force:true,maxRetries:2})}
  finally{active=false}
 }
}
