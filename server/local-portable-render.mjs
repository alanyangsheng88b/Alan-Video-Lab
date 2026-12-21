// Separate opt-in offline portable MP4 path. Legacy renderer and narration
// contract are not changed. No cloud dispatcher, owner asset resolver or
// browser export/recording shortcut. Explicit local bytes are the only inputs.
import {createHash} from 'node:crypto';
import {createServer} from 'node:http';
import {spawn,execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {once} from 'node:events';
import {lstat,realpath,open,writeFile,mkdtemp,rm,link} from 'node:fs/promises';
import {constants} from 'node:fs';
import {resolve,dirname,isAbsolute,normalize,join} from 'node:path';
import {chromium} from '@playwright/test';
import {planPortableLocalMedia} from '../src/local-media-plan.mjs';
import {withStagedLocalMedia,readVerifiedLocalMediaBytes} from './local-media-stage.mjs';
import {withLocalRenderVideoRoute} from './local-render-media-route.mjs';
import {renderOptions} from './local-narration.mjs';
const run=promisify(execFile),sha=b=>createHash('sha256').update(b).digest('hex');
const MAX_BUILD=64*1024*1024, MAX_PROJECT=8*1024*1024, MAX_MANIFEST=128*1024;
const BROWSER_EXPORT_PIN='0525ab5e9e606362bf46337319c4d3277982d369caccab0ae26fc3def13d0d84';
export const PORTABLE_MODE='explicit-match-browser-visual-video-silence-v1';
const fail=m=>{throw Error('Portable render: '+m)};
const hash=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const shape=(o,keys)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
const localAbsolute=v=>typeof v==='string'&&isAbsolute(v)&&!v.startsWith('//')&&!v.includes('\\')&&!v.includes('\0')&&normalize(v)===v&&!v.split('/').some(x=>x==='..'||x==='.');
const localCli=v=>typeof v==='string'&&v.length>0&&!/^(?:[a-z][\w+.-]*:\/\/|[\\/]{2})/i.test(v)&&!v.includes('\0')&&!v.includes('\\');
const filePattern=/^(?:index\.html|build-info\.json|assets\/[A-Za-z0-9_.-]+\.(?:js|css|woff|woff2)|licenses\/[A-Za-z0-9_.-]+\.txt|sculta-examples\/[A-Za-z0-9_-]+\.json)$/;
const mime={html:'text/html; charset=utf-8',js:'text/javascript; charset=utf-8',css:'text/css; charset=utf-8',woff:'font/woff',woff2:'font/woff2',json:'application/json',txt:'text/plain; charset=utf-8'};
export function portableRenderOptions(args){
 const i=args.indexOf('--portable-manifest');
 if(i<0||i!==args.length-2||args.filter(x=>x==='--portable-manifest').length!==1||args.includes('--narration')||!localCli(args[i+1]))fail('supply exactly one final --portable-manifest local.json, never --narration');
 const o=renderOptions(args.slice(0,i));
 if(o.format!=='mp4'||o.quality!=='720'||!o.outputPath.toLowerCase().endsWith('.mp4')||!localCli(o.projectPath)||!localCli(o.outputPath))fail('first slice is a new local 720p MP4 only (include 720 mp4)');
 return {...o,manifestPath:resolve(args[i+1]),projectPath:resolve(o.projectPath),outputPath:resolve(o.outputPath)};
}
async function readSmall(path,limit,signal){
 if(!localAbsolute(path))fail('explicit canonical local file required');
 const info=await lstat(path);
 if(!info.isFile()||await realpath(path)!==path||info.size<=0||info.size>limit)fail('bounded regular local file required');
 const fd=await open(path,constants.O_RDONLY|constants.O_NOFOLLOW);
 try{
   const st=await fd.stat();if(st.ino!==info.ino||st.dev!==info.dev||st.size!==info.size)fail('file changed before read');
   const b=Buffer.alloc(st.size);let at=0;
   while(at<b.length){signal?.throwIfAborted();const {bytesRead}=await fd.read(b,at,Math.min(65536,b.length-at),at);if(!bytesRead)fail('truncated local file');at+=bytesRead}
   if((await fd.read(Buffer.alloc(1),0,1,at)).bytesRead)fail('local file grew');
   return b;
 }finally{await fd.close()}
}
export function preparePortableRender(originalBytes,manifest,exporterSource){
 if(!shape(manifest,['schema','projectSha256','videoAudioPolicy','exporterSourceSha256','media','buildRoot','buildFiles'])||manifest.schema!=='alan.local-portable-render.v1'||
   !hash(manifest.projectSha256)||manifest.projectSha256!==sha(originalBytes))fail('exact project fingerprint and v1 manifest required');
 if(manifest.videoAudioPolicy!==PORTABLE_MODE||manifest.exporterSourceSha256!==BROWSER_EXPORT_PIN||sha(exporterSource)!==BROWSER_EXPORT_PIN)
  fail('explicit pinned browser video-silence policy required (source-video sound not supported)');
 const p=JSON.parse(originalBytes),q=structuredClone(p),mappings=[];
 if(!Array.isArray(q.clips)||!Array.isArray(q.muted??[]))fail('invalid portable project');
 for(const c of q.clips){
   if((q.muted??[]).includes(c.track))continue;
   // No implicit external model. Static embedded meshes/primitives and text
   // only in this first picture scope; other SceneIR kinds may need their own
   // runtime asset pins and must be rejected before browser startup.
   if(c.kind==='scene'&&(c.ir?.presenter||c.ir?.electronics||c.ir?.electronicsInstances||c.ir?.motion))fail('external actor/electronics and motion scene not supported in first slice');
   if(c.kind==='video'){
    const gain=c.gain??1;
    if(!Number.isFinite(gain)||gain<0||gain>1)fail('invalid authored video gain');
    if(gain!==0){mappings.push({clip:c.id,from:gain,to:0,authoredGainPresent:Object.hasOwn(c,'gain')});c.gain=0}
   }
 }
 const plan=planPortableLocalMedia(q);
 if(plan.duration>12||plan.frames>360||!plan.pictureClipIds.length)fail('first slice requires visible picture and at most 12 seconds / 360 frames');
 if(!Array.isArray(manifest.media)||manifest.media.length!==plan.media.length)fail('exact key-to-file media map required');
 const explicit=new Map();
 for(const row of manifest.media){
  if(!shape(row,['key','file'])||!localAbsolute(row.file)||explicit.has(row.key)||!plan.media.some(p=>p.key===row.key))fail('exact explicit canonical media map required');
  explicit.set(row.key,row.file);
 }
 if(!localAbsolute(manifest.buildRoot)||!Array.isArray(manifest.buildFiles)||manifest.buildFiles.length>256||manifest.buildFiles.length<2)fail('exact explicit web build pins required');
 const web=new Map();let total=0;
 for(const row of manifest.buildFiles){
  if(!shape(row,['path','bytes','sha256'])||typeof row.path!=='string'||!filePattern.test(row.path)||row.path.includes('..')||
    !Number.isSafeInteger(row.bytes)||row.bytes<=0||!hash(row.sha256)||web.has(row.path))fail('unsupported or duplicate web build pin');
  total+=row.bytes;if(total>MAX_BUILD)fail('web build pin budget exceeded');web.set(row.path,row);
 }
 if(!web.has('index.html')||![...web.keys()].some(p=>p.endsWith('.js')))fail('index and JS pins required');
 const onlyRenderBytes=Buffer.from(JSON.stringify(q));
 return {renderProject:q,plan,explicit,web,receipt:{schema:'alan.local-portable-render.receipt.v1',sourceProjectSha256:manifest.projectSha256,
  renderOnlySha256:sha(onlyRenderBytes),exporterSourceSha256:BROWSER_EXPORT_PIN,videoAudioPolicy:PORTABLE_MODE,videoSourceAudio:'excluded (explicit browser compatibility, never silent downgrade)',
  videoGainMappings:mappings,sourceProjectModified:false,buildPins:[...web.values()],mediaPins:plan.media,plan},buildRoot:manifest.buildRoot};
}
export function mixStagedPortableAudio(stage){
 const n=stage.plan.totalSamples;if(!Number.isInteger(n)||n<=0||n>12*48000)fail('mix clock bound exceeded');
 const mix=new Float32Array(n*2);
 for(const s of stage.spans){
  const source=stage.decoded.get(s.key);
  if(!source||source.sampleRate!==48000||![1,2].includes(source.channels)||source.pcm.length!==source.samples*source.channels*4||
   !Number.isInteger(s.start)||!Number.isInteger(s.offset)||!Number.isInteger(s.length)||s.start<0||s.offset<0||s.length<=0||s.start+s.length>n||s.offset+s.length>source.samples||!Number.isFinite(s.gain)||s.gain<0||s.gain>1)fail('invalid verified audio span');
  for(let i=0;i<s.length;i++)for(let ch=0;ch<2;ch++)mix[(i+s.start)*2+ch]+=s.gain*source.pcm.readFloatLE(((i+s.offset)*source.channels+Math.min(ch,source.channels-1))*4);
 }
 const bytes=Buffer.alloc(mix.length*4);let peak=0;for(let i=0;i<mix.length;i++){
  if(!Number.isFinite(mix[i])||Math.abs(mix[i])>1)fail('mix clips or is invalid; adjust track gain');
  peak=Math.max(peak,Math.abs(mix[i]));bytes.writeFloatLE(mix[i],i*4);
 }
 return {bytes,peak,sha256:sha(bytes)};
}
export async function runPortableRender(args,{signal:outerSignal,log=console.log}={}){
 const opt=portableRenderOptions(args);
 if(process.env.ALAN_RENDER_ACTOR||process.env.ALAN_RENDER_ACTOR_SHA256)fail('actor environment overrides unavailable in portable path');
 const signal=outerSignal??AbortSignal.timeout(240000);
 const rawManifest=await readSmall(opt.manifestPath,MAX_MANIFEST,signal),manifest=JSON.parse(rawManifest);
 const original=await readSmall(opt.projectPath,MAX_PROJECT,signal);
 const exporterSource=await readSmall(resolve(import.meta.dirname,'../src/export.js'),1024*1024,signal);
 const p=preparePortableRender(original,manifest,exporterSource);
 if(opt.fps!==undefined&&opt.fps!==p.plan.fps)fail('FPS override would change the authored frame clock');
 const parent=dirname(opt.outputPath);
 if(await realpath(parent)!==parent)fail('canonical output parent required');
 try{await lstat(opt.outputPath);fail('destination already exists; never overwrite')}catch(e){if(e.code!=='ENOENT')throw e}
 if((await realpath(p.buildRoot))!==p.buildRoot||!(await lstat(p.buildRoot)).isDirectory())fail('canonical build directory required');
 // Pin and retain actual static bytes before launching browser. No arbitrary
 // build path, filesystem traversal, model retrieval or same-origin proxy.
 const staticBytes=new Map();
 for(const [name,row] of p.web)staticBytes.set(name,await readVerifiedLocalMediaBytes(join(p.buildRoot,name),{...row,key:name},signal));
 let browser,encoder,encoderDone,server,temp,ffmpegErr='',encoderInputError='';
 const cancelBrowser=()=>{browser?.close().catch(()=>{})};signal.addEventListener('abort',cancelBrowser,{once:true});
 const receipt={...p.receipt,manifestSha256:sha(rawManifest),frames:[],requests:[],blocked:[],errors:[]},started=performance.now();
 const black=e=>{receipt.errors.push(String(e?.message??e))};
 try{
  return await withStagedLocalMedia(p.renderProject,p.explicit,async stage=>{
   const mix=mixStagedPortableAudio(stage);
   temp=await mkdtemp(join(parent,'.alan-portable-'));const pcm=join(temp,'audio.pcm'),encoded=join(temp,'encoded.mp4');
   if(p.plan.audio.length)await writeFile(pcm,mix.bytes,{flag:'wx',mode:0o600,signal});
   receipt.staged=stage.receipt;receipt.mix={sha256:mix.sha256,samples:p.plan.totalSamples,peak:mix.peak,audioClips:p.plan.audio.length};
   server=createServer((req,res)=>{
    const u=new URL(req.url,'http://127.0.0.1'),name=u.pathname==='/'?'index.html':u.pathname.slice(1),b=staticBytes.get(name);
    if(req.method!=='GET'||!b){receipt.blocked.push(name);res.writeHead(404).end('Not admitted');return}
    receipt.requests.push(name);res.writeHead(200,{'Content-Type':mime[name.split('.').at(-1)],'Cache-Control':'no-store'});res.end(b)
   });
   await new Promise((ok,bad)=>{server.once('error',bad);server.listen(0,'127.0.0.1',ok)});
   const origin='http://127.0.0.1:'+server.address().port;
   browser=await chromium.launch({headless:true,executablePath:process.env.ALAN_RENDER_CHROMIUM||undefined,args:process.platform==='linux'?['--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--mute-audio','--font-render-hinting=none']:['--mute-audio']});
   signal.throwIfAborted();receipt.browser=browser.version();
   const c=await browser.newContext({viewport:{width:1440,height:900},locale:'zh-CN',serviceWorkers:'block'});
   const page=await c.newPage();page.setDefaultTimeout(20000);page.on('pageerror',black);page.on('crash',()=>black('page crashed'));
   await page.route('**/*',route=>{const u=new URL(route.request().url());if(u.origin===origin||['blob:','data:'].includes(u.protocol))return route.continue();receipt.blocked.push(u.origin);return route.abort()});
   await page.goto(origin+'/?alan-render=1',{waitUntil:'domcontentloaded'});await page.waitForFunction(()=>typeof window.__alanRender?.preparePortable==='function');
   const videoPins=p.plan.media.filter(v=>v.kind==='video').map(({key,bytes,sha256})=>({key,bytes,sha256}));
   const info=await withLocalRenderVideoRoute(page,origin,stage,ticket=>page.evaluate(({project,ticket})=>window.__alanRender.preparePortable(project,ticket),{project:p.renderProject,ticket}),{signal});
   if(info.duration!==p.plan.duration||info.fps!==p.plan.fps||info.ratio!==p.renderProject.ratio||
      JSON.stringify(info.externalAudioClipIds)!==JSON.stringify(p.plan.audio.map(x=>x.id))||JSON.stringify(info.verifiedVisualMedia)!==JSON.stringify(videoPins))fail('native browser timeline or media receipt mismatch');
   receipt.browserPreparation=info;
   const [w,h]=info.ratio==='9:16'?[720,1280]:info.ratio==='1:1'?[720,720]:info.ratio==='4:3'?[960,720]:[1280,720];
   const ff=['-nostdin','-v','error','-n','-filter_threads','1','-f','image2pipe','-framerate',String(info.fps),'-vcodec','png','-i','pipe:0'];
   if(p.plan.audio.length)ff.push('-f','f32le','-ar','48000','-ac','2','-i',pcm);
   ff.push('-map','0:v:0');if(p.plan.audio.length)ff.push('-map','1:a:0');
   ff.push('-map_metadata','-1','-threads','2','-c:v','libx264','-preset','veryfast','-crf','18','-pix_fmt','yuv420p');if(p.plan.audio.length)ff.push('-c:a','aac','-b:a','160k');ff.push('-movflags','+faststart',encoded);
   encoder=spawn('ffmpeg',ff,{stdio:['pipe','ignore','pipe'],signal});encoder.stderr.on('data',b=>{ffmpegErr=(ffmpegErr+b).slice(-8192)});encoder.stdin.on('error',e=>encoderInputError=e.message);
   const done=encoderDone=new Promise((ok,bad)=>{encoder.once('error',bad);encoder.once('close',code=>code===0?ok():bad(Error('FFmpeg failed '+code+' '+ffmpegErr)))});done.catch(()=>{});
   for(let i=0;i<p.plan.frames;i++){
    signal.throwIfAborted();if(receipt.errors.length||receipt.blocked.length)fail('unadmitted resource or browser error; no output');
    if(encoder.exitCode!==null||encoderInputError)fail('encoder exited early');
    const st=performance.now(),base64=await page.evaluate(({t,w,h})=>window.__alanRender.frame(t,w,h),{t:i/info.fps,w,h});
    const b=Buffer.from(base64,'base64');
    if(b.length<24||b.length>16*1024*1024||b.subarray(0,8).toString('hex')!=='89504e470d0a1a0a'||b.readUInt32BE(16)!==w||b.readUInt32BE(20)!==h)fail('invalid native frame');
    receipt.frames.push({index:i,sha256:sha(b),bytes:b.length,ms:performance.now()-st});
    if(!encoder.stdin.write(b))await Promise.race([once(encoder.stdin,'drain'),done.then(()=>{throw Error('encoder closed before drain')})]);
    if(i%30===0||i===p.plan.frames-1)log('Portable frames '+(i+1)+'/'+p.plan.frames);
   }
   encoder.stdin.end();await done;encoder=null;
   if(receipt.errors.length||receipt.blocked.length)fail('unadmitted resource or browser error; no output');
   const probe=JSON.parse((await run('ffprobe',['-v','error','-count_frames','-show_streams','-show_format','-of','json',encoded],{timeout:20000,maxBuffer:65536,signal})).stdout);
   const v=probe.streams.filter(x=>x.codec_type==='video'),a=probe.streams.filter(x=>x.codec_type==='audio');
   if(v.length!==1||v[0].codec_name!=='h264'||v[0].width!==w||v[0].height!==h||Number(v[0].nb_read_frames)!==p.plan.frames||
     a.length!==(p.plan.audio.length?1:0)||a.some(x=>x.codec_name!=='aac'||x.sample_rate!=='48000'||x.channels!==2))fail('encoded stream or frame mismatch');
   await run('ffmpeg',['-nostdin','-v','error','-xerror','-threads','1','-i',encoded,'-f','null','-'],{timeout:30000,maxBuffer:65536,signal});
   const b=await readSmall(encoded,96*1024*1024,signal);receipt.output={sha256:sha(b),bytes:b.length,duration:Number(probe.format.duration),frames:v[0].nb_read_frames,audioFrames:a[0]?.nb_read_frames??0,width:w,height:h,fullDecodeExit:0};
   if(sha(await readSmall(opt.projectPath,MAX_PROJECT,signal))!==receipt.sourceProjectSha256)fail('source project changed during export');
   signal.throwIfAborted();
   await link(encoded,opt.outputPath); // same-filesystem atomic no-overwrite publication after verification
   receipt.elapsedSeconds=(performance.now()-started)/1000;
   return receipt;
  },{signal});
 }finally{
  signal.removeEventListener('abort',cancelBrowser);
  if(encoder){encoder.stdin.destroy();encoder.kill();await encoderDone?.catch(()=>{})}
  await browser?.close();
  if(server?.listening)await new Promise(r=>server.close(r));
  if(temp)await rm(temp,{recursive:true,force:true});
 }
}
