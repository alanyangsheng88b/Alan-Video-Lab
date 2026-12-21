// Independent candidate. Explicit local input only, no provider, old CLI,
// renderer, project mutation or inferred file paths. All temporary files are
// private, fingerprinted before decode, and removed when use() settles.
import {constants} from 'node:fs';
import {mkdtemp,open,lstat,realpath,writeFile,rm} from 'node:fs/promises';
import {isAbsolute,normalize,join} from 'node:path';
import {tmpdir} from 'node:os';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {sampleRate} from '../src/browser-export-plan.mjs';
import {planPortableLocalMedia,verifyOfflineMediaBytes,localAudioSpans} from './local-media-plan.mjs';
const run=promisify(execFile),MAX_BYTES=64*1024*1024,MAX_SAMPLES=60*sampleRate;
const fail=(pin,message)=>{throw Error('Offline local media '+pin.key+': '+message)};
const demux={wav:'wav',mp3:'mp3',webm:'matroska'};

function stopped(signal){signal?.throwIfAborted()}
export async function readVerifiedLocalMediaBytes(path,pin,signal){
 // No path is derived from a project field. Caller deliberately supplies an
 // absolute canonical local path; refuse traversal, UNC paths, symlinks.
 if(typeof path!=='string'||!isAbsolute(path)||path.startsWith('//')||path.includes('\\')||
    path.includes('\0')||normalize(path)!==path||path.split('/').some(x=>x==='..'||x==='.'))fail(pin,'explicit canonical local regular file required');
 let fd;
 try{
  stopped(signal);const pre=await lstat(path);
  if(!pre.isFile()||await realpath(path)!==path||pre.size!==pin.bytes)fail(pin,'local regular file/length check failed');
  fd=await open(path,constants.O_RDONLY|constants.O_NOFOLLOW);
  const info=await fd.stat();
  if(!info.isFile()||info.dev!==pre.dev||info.ino!==pre.ino||info.size!==pin.bytes)fail(pin,'local file changed before read');
  const b=Buffer.alloc(pin.bytes);let pos=0;
  while(pos<b.length){
   stopped(signal);
   const r=await fd.read(b,pos,Math.min(65536,b.length-pos),pos);
   if(!r.bytesRead)fail(pin,'local file was truncated');pos+=r.bytesRead;
  }
  const extra=await fd.read(Buffer.alloc(1),0,1,pos);
  if(extra.bytesRead)fail(pin,'local file length grew');
  verifyOfflineMediaBytes(pin,b);return b;
 }catch(e){stopped(signal);fail(pin,'cannot read exact verified local regular file')}
 finally{await fd?.close()}
}
function mimeSignature(pin,b){
 let ok=false;
 if(pin.decoder==='wav')ok=b.length>=44&&b.subarray(0,4).toString() ==='RIFF'&&b.subarray(8,12).toString()==='WAVE';
 if(pin.decoder==='mp3')ok=b.length>=4&&(b.subarray(0,3).toString()==='ID3'||b[0]===255&&(b[1]&224)===224);
 if(pin.decoder==='webm')ok=b.length>=8&&b.subarray(0,4).toString('hex')==='1a45dfa3'&&b.subarray(0,256).includes(Buffer.from([0x42,0x82,0x84,0x77,0x65,0x62,0x6d]));
 if(!ok)fail(pin,'unsupported or mismatched media signature');
}
async function probe(pin,file,signal){
 let data;
 try{
  const {stdout}=await run('ffprobe',['-v','error','-protocol_whitelist','file','-f',demux[pin.decoder],'-i',file,
   '-show_entries','stream=codec_type,codec_name,sample_rate,channels,duration,width,height:format=duration','-of','json'],
   {encoding:'utf8',timeout:10000,maxBuffer:65536,signal});
  data=JSON.parse(stdout);
 }catch(e){stopped(signal);fail(pin,'media probe failed')}
 const streams=data.streams??[];
 const duration=v=>Number(v?.duration??data.format?.duration);
 if(pin.kind==='audio'){
  const s=streams[0],seconds=duration(s),rate=Number(s?.sample_rate),channels=s?.channels;
  const allowed=pin.decoder==='mp3'?s?.codec_name==='mp3':/^pcm_(u8|s16le|s24le|s32le|f32le)$/.test(s?.codec_name??'');
  if(streams.length!==1||s.codec_type!=='audio'||!allowed||![1,2].includes(channels)||!Number.isInteger(rate)||
    rate<8000||rate>96000||!(seconds>0&&seconds<=60))fail(pin,'unsupported audio codec, channels, rate or duration');
  return {kind:'audio',codec:s.codec_name,rate,channels,duration:seconds};
 }
 const v=streams.filter(s=>s.codec_type==='video'),a=streams.filter(s=>s.codec_type==='audio');
 const s=v[0],seconds=duration(s);
 if(v.length!==1||a.length>1||streams.length!==v.length+a.length||!['vp8','vp9'].includes(s.codec_name)||
   !(Number.isInteger(s.width)&&s.width>0&&s.width<=3840&&Number.isInteger(s.height)&&s.height>0&&s.height<=2160)||
   !(seconds>0&&seconds<=60)||(a.length&&!['opus','vorbis'].includes(a[0].codec_name)))fail(pin,'unsupported silent-video source');
 return {kind:'video',codec:s.codec_name,width:s.width,height:s.height,duration:seconds,audioPresent:a.length===1,audioExcluded:true};
}
async function decodeAudio(pin,file,meta,signal){
 let pcm;
 try{
  const result=await run('ffmpeg',['-v','error','-threads','1','-protocol_whitelist','file','-f',demux[pin.decoder],
   '-i',file,'-map','0:a:0','-vn','-sn','-dn','-ac',String(meta.channels),'-ar',String(sampleRate),'-threads','1','-f','f32le','pipe:1'],
   {encoding:'buffer',timeout:10000,maxBuffer:MAX_SAMPLES*meta.channels*4+8192,signal});
  pcm=result.stdout;
 }catch(e){stopped(signal);fail(pin,'audio decode failed')}
 const samples=pcm.length/(meta.channels*4);
 if(!Number.isSafeInteger(samples)||samples<1||samples>MAX_SAMPLES)fail(pin,'decoded audio sample count outside bounds');
 for(let i=0;i<pcm.length;i+=4)if(!Number.isFinite(pcm.readFloatLE(i)))fail(pin,'non-finite decoded sample');
 return {sampleRate,channels:meta.channels,samples,pcm,format:'interleaved-f32le'};
}

// The callback is a future local renderer bridge, not a dispatcher. Temporary
// paths are internal to it; the receipt excludes them and all original paths.
export async function withStagedLocalMedia(project,explicitInputs,use,{signal}={}){
 const plan=planPortableLocalMedia(project);
 if(!(explicitInputs instanceof Map)||typeof use!=='function'||explicitInputs.size!==plan.media.length||
   plan.media.some(p=>!explicitInputs.has(p.key)))throw Error('Offline local media: explicit exact key-to-file map required');
 stopped(signal);
 // mkdtemp creates a mode-0700 private directory. Realpath normalizes platform
 // tmpdir aliases such as /var -> /private/var on macOS, not input file names.
 const dir=await realpath(await mkdtemp(join(tmpdir(),'alan-local-media-')));
 const staged=new Map(),decoded=new Map();let decodedBytes=0;
 try{
  for(const [index,pin] of plan.media.entries()){
   const bytes=await readVerifiedLocalMediaBytes(explicitInputs.get(pin.key),pin,signal);
   mimeSignature(pin,bytes);
   const file=join(dir,'media-'+index+'.'+pin.decoder);
   await writeFile(file,bytes,{flag:'wx',mode:0o600,signal});
   // Verify actual copied bytes that the bounded probe and decoder consume.
   const copied=await readVerifiedLocalMediaBytes(file,pin,signal);mimeSignature(pin,copied);
   const meta=await probe(pin,file,signal);
   staged.set(pin.key,{file,pin,meta});
   if(pin.kind==='audio'){
    const sound=await decodeAudio(pin,file,meta,signal);
    decodedBytes+=sound.pcm.length;
    if(decodedBytes>MAX_BYTES)fail(pin,'decoded PCM total exceeds 64 MiB');
    decoded.set(pin.key,sound);
   }
  }
  const spans=localAudioSpans(plan,decoded);
  const receipt={plan,spans,media:[...staged.values()].map(({pin,meta})=>({key:pin.key,bytes:pin.bytes,sha256:pin.sha256,...meta,
   ...(decoded.has(pin.key)?{decodedSamples:decoded.get(pin.key).samples,decodedRate:sampleRate,decodedChannels:decoded.get(pin.key).channels}: {})})),
   video:'metadata verification only; video frame rendering/hydration not implemented'};
  stopped(signal);const result=await use({plan,staged,decoded,spans,receipt});stopped(signal);return result;
 }finally{await rm(dir,{recursive:true,force:true})}
}
