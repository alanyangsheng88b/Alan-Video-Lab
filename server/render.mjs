// Local deterministic frame renderer. No network listener except Vite on loopback.
import {readFile,writeFile,mkdtemp,rm,mkdir,rename,stat,lstat} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {spawn} from 'node:child_process';
import {preview} from 'vite';
import {chromium} from '@playwright/test';
import {renderOptions,splitNarration,prepareWav,narrationFilter} from './local-narration.mjs';
import {renderFrameCount} from '../src/browser-export-plan.mjs';
// New portable path requires its own explicit manifest and never changes old commands.
if(process.argv.slice(2).includes('--portable-manifest')){
 const ctrl=new AbortController();const cancel=()=>ctrl.abort(Error('Cancelled'));
 const signal=AbortSignal.any([ctrl.signal,AbortSignal.timeout(240000)]);
 process.once('SIGINT',cancel);process.once('SIGTERM',cancel);
 try{const {runPortableRender}=await import('./local-portable-render.mjs');const r=await runPortableRender(process.argv.slice(2),{signal});console.log('PORTABLE_RENDER_RECEIPT='+JSON.stringify(r))}
 catch(e){console.error(signal.aborted?(ctrl.signal.aborted?'Cancelled':'Portable render timed out'):e.message);process.exitCode=1}
 finally{process.removeListener('SIGINT',cancel);process.removeListener('SIGTERM',cancel)}
}else{
let options;
try{options=renderOptions(process.argv.slice(2))}catch(e){console.error(e.message);process.exit(2)}
const {projectPath,outputPath,quality,format,fps:requestedFps,wav}=options;
const ctrl=new AbortController();process.once('SIGINT',()=>ctrl.abort());process.once('SIGTERM',()=>ctrl.abort());
let browser,server,dir;
try{
 const meta=await stat(projectPath);if(meta.size>8*1024*1024)throw Error('Project JSON too large');
 const project=JSON.parse(await readFile(projectPath,'utf8'));
 const {picture,cue,mediaPin}=wav?splitNarration(project):{picture:project};
 dir=await mkdtemp(join(tmpdir(),'alan-frames-'));
 const narration=wav?await prepareWav(wav,dir,ctrl.signal,mediaPin):null;
 server=await preview({configFile:false,preview:{host:'127.0.0.1',port:4175,strictPort:true,open:false}});
 browser=await chromium.launch({headless:true,executablePath:process.env.ALAN_RENDER_CHROMIUM||undefined,args:process.platform==='linux'?['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']:[]});const page=await browser.newPage();
 if(process.env.ALAN_RENDER_DEBUG==='1'){
  page.on('requestfailed',r=>console.error('Asset unavailable:',new URL(r.url()).pathname,r.failure()?.errorText));
  page.on('pageerror',e=>console.error('Page error:',e.message));
 }
 await page.route('**/*',route=>{const u=new URL(route.request().url());return u.origin==='http://127.0.0.1:4175'?route.continue():route.abort()});
 await page.goto('http://127.0.0.1:4175/?alan-render=1');await page.waitForFunction(()=>Boolean(window.__alanRender));
 const actorPath=process.env.ALAN_RENDER_ACTOR;
 if(actorPath){
  const file=resolve(actorPath), meta=await lstat(file), sha=process.env.ALAN_RENDER_ACTOR_SHA256;
  if(!meta.isFile()||meta.size<28||meta.size>20*1024*1024||!sha||!/^[a-f0-9]{64}$/.test(sha))throw Error('Actor render requires an explicit local verified GLB');
  const bytes=await readFile(file);
  if(createHash('sha256').update(bytes).digest('hex')!==sha)throw Error('Actor render GLB fingerprint mismatch');
  const actor=await page.evaluate(b=>window.__alanRender.actor(b),bytes.toString('base64'));
  console.log('Verified render actor:',actor);
 }
 const info=await page.evaluate(p=>window.__alanRender.prepare(p),picture);
 const fps=requestedFps===undefined?(info.fps??30):Number(requestedFps);if(![30,60].includes(fps))throw Error('Invalid fps');
 const h=Number(quality),long=Math.round(h*16/9/2)*2,[width,height]=info.ratio==='9:16'?[h,long]:info.ratio==='1:1'?[h,h]:info.ratio==='4:3'?[Math.round(h*4/3/2)*2,h]:[long,h];
 const count=renderFrameCount(info.duration,fps);
 const audio=narration?narrationFilter(cue,narration.duration,info.duration,fps):null;
 for(let i=0;i<count;i++){if(ctrl.signal.aborted)throw Error('Cancelled');const data=await page.evaluate(({t,w,h})=>window.__alanRender.frame(t,w,h),{t:i/fps,w:width,h:height});await writeFile(join(dir,'frame-'+String(i).padStart(6,'0')+'.png'),Buffer.from(data,'base64'));if(i===count-1||i%30===0)console.log('Frames '+(i+1)+'/'+count)}
 if(format==='png'){const target=resolve(outputPath);await mkdir(target);try{for(let i=0;i<count;i++){const n='frame-'+String(i).padStart(6,'0')+'.png';await writeFile(join(target,n),await readFile(join(dir,n)),{flag:'wx'})}}catch(e){await rm(target,{recursive:true,force:true});throw e}}
 else await new Promise((ok,bad)=>{
  const args=['-hide_banner','-loglevel','error','-n','-framerate',String(fps),'-i',join(dir,'frame-%06d.png')];
  if(audio)args.push('-protocol_whitelist','file','-f','wav','-i',narration.file,
    '-map','0:v:0','-map','1:a:0','-map_metadata','-1','-af',audio,'-c:a','aac','-ar','48000','-b:a','160k');
  args.push('-c:v','libx264','-crf','18','-pix_fmt','yuv420p','-movflags','+faststart',resolve(outputPath));
  const p=spawn('ffmpeg',args,{stdio:'inherit',signal:ctrl.signal});
  p.on('error',bad);p.on('exit',code=>code===0?ok():bad(Error('FFmpeg exit '+code)));
 });
 console.log('Rendered '+width+'x'+height+' at '+fps+' fps; '+outputPath+
  (audio?' (H.264 + AAC, explicit local WAV)':' (scene/text only, no audio)'));
}catch(e){console.error(e.message);process.exitCode=1}
finally{await browser?.close();if(server?.httpServer)await new Promise(r=>server.httpServer.close(r));if(dir)await rm(dir,{recursive:true,force:true})}
}
