import {execFile, fork} from 'node:child_process';
import {constants as FS, createReadStream} from 'node:fs';
import {createHash} from 'node:crypto';
import {access, lstat, rm, writeFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {join} from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {promisify} from 'node:util';
import {CAPABILITY_SCHEMA} from '../../src/compute-routing.mjs';

const exec=promisify(execFile);
const root=new URL('../motion-renderer/',import.meta.url);
const childPath=fileURLToPath(new URL('./run-job.mjs',import.meta.url));
const defaultFonts=['/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc','/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc'];
export const MAX_RESULT_BYTES=96*1024*1024;
export const MAX_BODY_BYTES=520*1024;
export const MAX_MOTION_FRAMES=360;
export const PRESETS=Object.freeze({landscape:[640,360],portrait:[360,640]});

export function childEnv(home){
 // Controlled operator configuration only; do not inherit proxy URLs, NODE_OPTIONS, token or account variables.
 const env={HOME:home,TMPDIR:home,RAYON_NUM_THREADS:'2'};
 for(const k of ['PATH','LANG','LC_ALL','ALAN_CJK_REGULAR','ALAN_CJK_BOLD','FONTCONFIG_PATH'])
   if(process.env[k])env[k]=process.env[k];
 return env;
}
const run=(cmd,args,env)=>exec(cmd,args,{timeout:4000,maxBuffer:256*1024,env}).then(r=>r.stdout,()=>null);
const field=(text,prefix)=>text?.match(new RegExp('^'+prefix+' (?:version )?(\\d[0-9a-z.-]{0,29})(?=[+\\s]|$)','i'))?.[1]??null;

export async function inspectLocalTools(workdir){
 const env=childEnv(workdir);
 const [f,p,b,encoders,filters]=await Promise.all([
   run('ffmpeg',['-version'],env),run('ffprobe',['-version'],env),run('blender',['--version'],env),
   run('ffmpeg',['-hide_banner','-encoders'],env),run('ffmpeg',['-hide_banner','-filters'],env)
 ]);
 const tools={ffmpeg:field(f,'ffmpeg'),ffprobe:field(p,'ffprobe'),blender:field(b,'Blender')};
 const coders=(encoders&&/\blibx264\s/.test(encoders)&&/\baac\s/.test(encoders));
 const media=Boolean(tools.ffmpeg&&tools.ffprobe&&coders&&filters&&/\btestsrc2\b/.test(filters)&&/\bsine\b/.test(filters));
 let motion=false;
 if(media)try{
   const require=createRequire(new URL('encode.mjs',root));
   require.resolve('@napi-rs/canvas');
   for(const path of [env.ALAN_CJK_REGULAR??defaultFonts[0],env.ALAN_CJK_BOLD??defaultFonts[1]])
    await access(path,FS.R_OK);
   // Confirm the native Canvas dependency actually loads and the expected CJK faces can be registered.
   const [renderer,canvas]=await Promise.all([import(new URL('project.mjs',root)),import(pathToFileURL(require.resolve('@napi-rs/canvas')))]);
   const fonts=[env.ALAN_CJK_REGULAR??defaultFonts[0],env.ALAN_CJK_BOLD??defaultFonts[1]];
   motion=typeof renderer.normalizeProject==='function'&&fonts.every(path=>canvas.GlobalFonts?.registerFromPath(path,'Alan Local Capability'));
 }catch{/* Dependencies are optional. Merely finding a command never enables its jobs. */}
 function op(task,available,reason='dependency_missing'){return {task,available,reason:available?'ready':reason}}
 return {schema:CAPABILITY_SCHEMA,provider:'local',cost:'local',capturedAt:Date.now(),platform:process.platform,arch:process.arch,
  operations:[op('media-smoke',media,tools.ffmpeg&&tools.ffprobe?'tool_check_failed':'dependency_missing'),op('motion-render',motion),
   ...['scene-render','cad-export','voice-render','image-reconstruct'].map(task=>op(task,false,'unimplemented'))],tools};
}

const allowedKeys=(o,keys)=>o&&typeof o==='object'&&!Array.isArray(o)&&
 Object.keys(o).every(key=>keys.includes(key));
export async function normalizeJob(raw,capability){
 if(!allowedKeys(raw,['task','params'])||!allowedKeys(raw.params,['orientation','project']))throw Error('invalid_request');
 const op=capability.operations.find(o=>o.task===raw.task);
 if(!op?.available)throw Error(op?'capability_unavailable':'unsupported_task');
 if(raw.task==='media-smoke'){
  if(!allowedKeys(raw.params,['orientation'])||typeof raw.params.orientation!=='string'||!Object.hasOwn(PRESETS,raw.params.orientation))throw Error('invalid_preset');
  const [width,height]=PRESETS[raw.params.orientation];
  return {task:raw.task,params:{orientation:raw.params.orientation},key:raw.task+':'+raw.params.orientation,width,height,fps:30,frames:30};
 }
 if(raw.task==='motion-render'){
  if(!allowedKeys(raw.params,['project'])||!raw.params.project)throw Error('invalid_request');
  const {normalizeProject,maxInputBytes}=await import(new URL('project.mjs',root));
  const wire=JSON.stringify(raw.params.project);
  if(Buffer.byteLength(wire)>maxInputBytes)throw Error('body_too_large');
  const plan=normalizeProject(raw.params.project);
  if(plan.fps!==30||plan.frames>MAX_MOTION_FRAMES||plan.clips.length>8||
     plan.clips.some(c=>c.ir.motion.layers.length>6))throw Error('work_limit');
  return {task:raw.task,params:{project:raw.params.project},key:raw.task+':'+createHash('sha256').update(JSON.stringify(plan)).digest('hex'),
   frames:plan.frames,width:plan.width,height:plan.height,fps:plan.fps};
 }
 throw Error('unsupported_task');
}

export async function hashResult(path){
 const meta=await lstat(path);
 if(!meta.isFile()||meta.size<256||meta.size>MAX_RESULT_BYTES)throw Error('bad_result');
 const hash=createHash('sha256');
 for await(const bytes of createReadStream(path))hash.update(bytes);
 return {bytes:meta.size,sha256:hash.digest('hex')};
}

export async function launchLocalJob(job,signal,onProgress){
 const {task,params,dir,width,height,fps,frames}=job;
 const target=join(dir,'output.mp4'), input=join(dir,'job.json');
 await writeFile(input,JSON.stringify({task,params,width,height,fps,frames}),{flag:'wx',mode:0o600});
 signal.throwIfAborted();
 let child;
 try{
  const published=await new Promise((ok,bad)=>{
   child=fork(childPath,[input,target],{cwd:dir,env:childEnv(dir),detached:true,execArgv:['--max-old-space-size=256'],
      stdio:['ignore','ignore','ignore','ipc']});
   let reported;
   const stop=()=>{
    if(child.pid&&child.exitCode===null&&child.signalCode===null)try{process.kill(-child.pid,'SIGKILL')}catch(e){if(e.code!=='ESRCH')child.kill('SIGKILL')}
   };
   signal.addEventListener('abort',stop,{once:true});
   if(signal.aborted)stop();
   child.on('message',value=>{
    if(Number.isInteger(value?.rendered)&&value.rendered>=0&&value.rendered<=frames)onProgress(value.rendered);
    if(value?.result)reported=value.result;
   });
   child.on('error',()=>{});
   child.once('close',code=>{
    signal.removeEventListener('abort',stop);
    if(code===0&&reported&&!signal.aborted)ok(reported);
    else bad(Error('render_failed'));
   });
  });
  const result=await hashResult(target);
  if(published.width!==width||published.height!==height||published.fps!==fps||published.frames!==frames||
     published.bytes!==result.bytes||published.sha256!==result.sha256)throw Error('bad_result');
  return {...result,width,height,fps,frames};
 }finally{await rm(input,{force:true}).catch(()=>{})}
}
