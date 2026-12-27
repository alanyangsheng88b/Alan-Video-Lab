// Bounded native encoder feed; publish only after FFmpeg succeeds and the complete frame count was received.
import {mkdtemp,rm,lstat,link} from 'node:fs/promises';
import {dirname,resolve,join} from 'node:path';
import {spawn} from 'node:child_process';
import {Readable} from 'node:stream';
import {pipeline} from 'node:stream/promises';

const PNG_SIGNATURE=Buffer.from([137,80,78,71,13,10,26,10]);
const cancelled=signal=>{if(signal?.aborted)throw Error('Cancelled')};
async function mustNotExist(path){
 try{await lstat(path)}catch(e){if(e.code==='ENOENT')return;throw e}
 throw Error('Output already exists');
}
export async function encodePngStream({outputPath,fps,frameCount,frames,narrationFile,audioFilter,signal}){
 if(![30,60].includes(fps)||!Number.isSafeInteger(frameCount)||frameCount<1)throw Error('Invalid frame plan');
 if(Boolean(narrationFile)!==Boolean(audioFilter))throw Error('Incomplete narration plan');
 const target=resolve(outputPath);
 cancelled(signal);await mustNotExist(target);
 // Stage alongside output so linking never overwrites an existing target and never crosses a filesystem.
 // Do not create or delete user-selected parent folders.
 const stage=await mkdtemp(join(dirname(target),'.alan-encode-'));
 const staged=join(stage,'final.mp4');
 let child,closed,pumped,exitWitness,exitSeen=false,committed=false,cleanupWarning=false,result;
 const waitBounded=async(p,ms)=>{let t;try{return await Promise.race([p.then(()=>true,()=>true),new Promise(r=>t=setTimeout(()=>r(false),ms))])}finally{clearTimeout(t)}};
 try{
  cancelled(signal);
  const args=['-hide_banner','-loglevel','error','-xerror','-n','-f','image2pipe','-framerate',String(fps),'-c:v','png','-i','pipe:0'];
  if(narrationFile)args.push('-protocol_whitelist','file','-f','wav','-i',narrationFile,
    '-map','0:v:0','-map','1:a:0','-map_metadata','-1','-af',audioFilter,'-c:a','aac','-ar','48000','-b:a','160k');
  args.push('-c:v','libx264','-crf','18','-pix_fmt','yuv420p','-movflags','+faststart',staged);
  child=spawn('ffmpeg',args,{stdio:['pipe','inherit','inherit'],signal});
  exitWitness=new Promise(ok=>child.once('close',()=>{exitSeen=true;ok()}));
  closed=new Promise((ok,bad)=>{
   child.once('error',bad);
   child.once('close',(code,sig)=>code===0?ok():bad(Error('FFmpeg exit '+(code??sig))));
  });
  let count=0;
  async function* checked(){
   for await(const png of frames){
    cancelled(signal);
    if(count>=frameCount)throw Error('Too many input frames');
    if(!Buffer.isBuffer(png)||png.length<=PNG_SIGNATURE.length||!png.subarray(0,8).equals(PNG_SIGNATURE))throw Error('Invalid PNG frame');
    count++;yield png;
   }
   if(count!==frameCount)throw Error('Incomplete input frames');
  }
  // pipeline propagates backpressure, errors and abort; no unbounded frame queue.
  pumped=pipeline(Readable.from(checked(),{objectMode:false,highWaterMark:1}),child.stdin,{signal});
  await Promise.all([pumped,closed]);
  cancelled(signal);
  const f=await lstat(staged);if(!f.isFile()||f.size<=0)throw Error('No finalized output');
  // The commit begins at link(); cancellation after submission cannot revoke publication.
  // Hard-link publication is atomic and no-clobber; if unsupported, fail safely.
  cancelled(signal);
  await link(staged,target);
  committed=true;result={frames:count,bytes:f.size};
 }catch(e){
  if(child&&!exitSeen){
   child.kill('SIGTERM');
   if(!await waitBounded(exitWitness,2000)){
    child.kill('SIGKILL');
    if(!await waitBounded(exitWitness,2000))throw Error('Encoder cleanup unconfirmed; staged output not published');
   }
  }
  if(pumped&&!await waitBounded(pumped,2000))throw Error('Frame feed cancellation unconfirmed; staged output not published');
  throw e;
 }finally{
  if(!child||exitSeen)try{await rm(stage,{recursive:true,force:true})}
  catch(e){if(!committed)throw e;cleanupWarning=true}
 }
 return {...result,cleanupWarning};
}
