import {createHash} from 'node:crypto';
import {access, stat, lstat, realpath, mkdir, readFile, writeFile, rename, rm, mkdtemp} from 'node:fs/promises';
import {constants} from 'node:fs';
import {spawn} from 'node:child_process';
import {resolve, join} from 'node:path';
import {pathToFileURL, fileURLToPath} from 'node:url';
import {canonicalVoice,VOICE_RATE} from '../src/production-pcm.mjs';

const sha=b=>createHash('sha256').update(b).digest('hex');
const settingsKey=/^[a-f0-9]{64}$/;
const languages=new Set(['Chinese','English','Auto']);
const MAX=60*VOICE_RATE;
const QWEN_SIZES={"qwen-0.6b":"0b6","qwen-1.7b":"1b7"};
const BACKENDS=new Set(['pytorch','mlx']);
export function resolveLocalVoiceBackend(config, checkpoint){
 const backend=config.backend??'pytorch', id=config.id;
 if(!BACKENDS.has(backend))throw Error('Unknown local voice backend; cloud fallback is disabled');
 const device=config.device??'cpu';
 if(!Object.hasOwn(QWEN_SIZES,id)||checkpoint.tts_model_size!==QWEN_SIZES[id]||checkpoint.tts_model_type!=='base')
  throw Error('Provider requires the matching Base checkpoint');
 if(backend==='mlx'){
  if(id!=='qwen-1.7b'||device!=='metal'||checkpoint.quantization?.bits!==4||checkpoint.quantization?.group_size!==64||
     (checkpoint.quantization.mode??'affine')!=='affine')
   throw Error('MLX requires an explicit Metal device and Qwen3-TTS 1.7B Base affine 4-bit weights');
  return {backend,device,script:'qwen_mlx.py'};
 }
 if(!['cpu','mps'].includes(device)||checkpoint.quantization)
  throw Error('PyTorch requires CPU or MPS and an unquantized Base checkpoint');
 return {backend,device,script:'qwen_local.py'};
}
function analyze(bytes){
 const raw=bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength);
 const data=canonicalVoice(raw,(bytes.length-44)/2);
 if(!data.length||data.length>MAX)throw Error('Invalid length; maximum is 60 seconds');
 let peak=0;for(const v of data)peak=Math.max(peak,Math.abs(v));
 if(peak<.001)throw Error('No audible waveform');
 return {duration:data.length/VOICE_RATE,peak,sha256:sha(bytes),sampleRate:VOICE_RATE};
}
function approved(raw){
 const text=String(raw?.text??'').normalize('NFC').trim();
 const language=raw?.language??'Chinese',seed=raw?.seed??42;
 if(!text||[...text].length>500||/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(text)||
  !languages.has(language)||!Number.isInteger(seed)||seed<0||seed>0xffffffff)throw Error('Unsupported script, language or seed');
 return {text,language,seed};
}
export async function makeVoiceEngine({root,provider,timeoutMs=900000}){
 const backend=provider?.backend??'pytorch';
 if(!provider||!Object.hasOwn(QWEN_SIZES,provider.id)||!settingsKey.test(provider.fingerprint)||
  !BACKENDS.has(backend)||(backend==='mlx'&&provider.id!=='qwen-1.7b')||
  !['icl','x-vector'].includes(provider.mode)||typeof provider.run!=='function')throw Error('Unverified local provider; cloud fallback is disabled');
 await mkdir(root,{recursive:true,mode:0o700});root=await realpath(root);
 const st=await stat(root);if((st.mode&0o077)!==0)throw Error('Use a private (0700) result directory');
 let busy=false;
 async function one(raw,work){
  const query=approved(raw);
  // V1 cache namespace always meant PyTorch. Keep its exact digest; MLX uses a disjoint backend + adapter namespace.
  const target=backend==='mlx'?{backend:'mlx',adapter:1}:{};
  const key=sha(JSON.stringify({version:1,provider:provider.id, fingerprint:provider.fingerprint,mode:provider.mode,...target,...query}));
  const dest=join(root,key+'.wav');
  let b;try{
   const entry=await lstat(dest);if(!entry.isFile()||entry.size<44||entry.size>MAX*2+44)throw Error('Invalid cache asset');
   b=await readFile(dest);const result=analyze(b);
   const proof=JSON.parse(await readFile(dest+'.sha.json','utf8'));
   if(proof.sha256!==result.sha256||proof.key!==key)throw Error('Cache integrity mismatch');
   return {...result,engine:provider.id,backend,mode:provider.mode,cache:true,file:dest,alignment:'not-aligned'};
  }catch(e){if(e.code!=='ENOENT')throw e}
  const tmp=join(work,key+'.wav');
  const started=Date.now();
  await provider.run({...query,out:tmp},timeoutMs);
  const info=await lstat(tmp);
  if(!info.isFile()||info.size<44||info.size>MAX*2+44)throw Error('Invalid fresh waveform');
  b=await readFile(tmp);const result=analyze(b);
  const receipt=join(work,key+'.json');
  await writeFile(receipt,JSON.stringify({key,sha256:result.sha256}),{mode:0o600,flag:'wx'});
  await rename(tmp,dest);await rename(receipt,dest+'.sha.json');
  return {...result,engine:provider.id,backend,mode:provider.mode,cache:false,elapsedMs:Date.now()-started,file:dest,alignment:'not-aligned'};
 }
 return {async batch(items){
  if(busy)throw Error('A local inference batch is already running');
  if(!Array.isArray(items)||!items.length||items.length>8)throw Error('Batch must contain 1 to 8 requests');
  items.forEach(approved);busy=true;let wd=null, acquired=false;
  const lock=join(root,'.voice-active');
  try {
   try{await mkdir(lock,{mode:0o700});acquired=true}catch(e){if(e.code==='EEXIST')throw Error('Another process owns the local voice queue; check any stopped run before recovery');throw e}
   wd=await mkdtemp(join(root,'.job-'));
   const result=[];for(const request of items)result.push(await one(request,wd));return result;
  } finally {
   try{if(wd)await rm(wd,{force:true,recursive:true})}
   finally{try{if(acquired)await rm(lock,{recursive:true,force:true})}finally{busy=false}}
  }
 }};
}
export function fixedPython(path,runner,config){
 return (input,ms)=>new Promise((ok,fail)=>{
  const child=spawn(path,['-B',runner],{shell:false,stdio:['pipe','ignore','ignore'],env:{
   PATH:process.env.PATH??'/usr/bin:/bin',HOME:process.env.HOME,
   TOKENIZERS_PARALLELISM:'false',PYTHONNOUSERSITE:'1',
   HF_HUB_OFFLINE:'1',TRANSFORMERS_OFFLINE:'1',HF_HUB_DISABLE_TELEMETRY:'1',
   OMP_NUM_THREADS:'4',PYTORCH_ENABLE_MPS_FALLBACK:'0'
  }});
  let timeout=false,kill=0;
  const timer=setTimeout(()=>{timeout=true;child.kill('SIGTERM');kill=setTimeout(()=>child.kill('SIGKILL'),3000)},ms);
  child.once('error',e=>{clearTimeout(timer);clearTimeout(kill);fail(e)});
  child.once('close',code=>{clearTimeout(timer);clearTimeout(kill);if(code===0&&!timeout)ok();else fail(Error(timeout?'Local synthesis timed out':'Local Qwen runner failed; no cloud fallback'))});
  child.stdin.on('error',()=>{});
  child.stdin.end(JSON.stringify({...config,...input}));
 });
}
async function cli(){
 const [configPath,jobPath]=process.argv.slice(2);
 if(!configPath||!jobPath||process.argv.length!==4)throw Error('node server/voice-engine.mjs PRIVATE_CONFIG.json PRIVATE_BATCH.json');
 const c=JSON.parse(await readFile(configPath,'utf8'));
 if(!settingsKey.test(c.modelFingerprint))throw Error('Pin a local model artifact fingerprint');
 const reference=await realpath(c.reference), model=await realpath(c.model);
 const referenceInfo=await stat(reference);
 if(!referenceInfo.isFile()||referenceInfo.size>24*1024*1024)throw Error('Expected approved local reference below 24 MB');
 const referenceText=c.referenceTranscriptFile?(await readFile(c.referenceTranscriptFile,'utf8')).trim():'';
 if(referenceText.length>2000)throw Error('Reference transcript too long');
 const kind=JSON.parse(await readFile(join(model,'config.json'),'utf8'));
 const {backend,device,script}=resolveLocalVoiceBackend(c,kind);
 const fingerprint=sha(JSON.stringify([c.modelFingerprint,sha(await readFile(reference)),sha(referenceText),device,c.id]));
 const config={model,reference,referenceText,device};
 const python=resolve(c.python);await access(python,constants.X_OK);
 const engine=await makeVoiceEngine({root:resolve(c.results),provider:{id:c.id,backend,fingerprint,mode:referenceText?'icl':'x-vector',run:fixedPython(python,fileURLToPath(new URL('../tools/voice-engine/'+script,import.meta.url)),config)}});
 console.log(JSON.stringify(await engine.batch(JSON.parse(await readFile(jobPath,'utf8'))),null,2));
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url)cli().catch(e=>{console.error(e.message);process.exitCode=1});
