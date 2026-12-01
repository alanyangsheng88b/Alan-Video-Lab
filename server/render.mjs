// Local deterministic frame renderer. No network listener except Vite on loopback.
import {readFile,writeFile,mkdtemp,rm,mkdir,rename,stat} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {spawn} from 'node:child_process';
import {preview} from 'vite';
import {chromium} from '@playwright/test';
const [projectPath,outputPath,quality='1080',format='mp4',requestedFps]=process.argv.slice(2);
if(!projectPath||!outputPath||!['720','1080','2160'].includes(quality)||!['mp4','png'].includes(format)){console.error('Usage: npm run render:local -- project.json output.mp4 1080 mp4  (or output-folder 2160 png)');process.exit(2)}
const ctrl=new AbortController();process.once('SIGINT',()=>ctrl.abort());process.once('SIGTERM',()=>ctrl.abort());
let browser,server,dir;
try{
 const meta=await stat(projectPath);if(meta.size>8*1024*1024)throw Error('Project JSON too large');
 const project=JSON.parse(await readFile(projectPath,'utf8'));
 server=await preview({configFile:false,preview:{host:'127.0.0.1',port:4175,strictPort:true,open:false}});
 browser=await chromium.launch({headless:true,args:process.platform==='linux'?['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']:[]});const page=await browser.newPage();
 await page.route('**/*',route=>{const u=new URL(route.request().url());return u.origin==='http://127.0.0.1:4175'?route.continue():route.abort()});
 await page.goto('http://127.0.0.1:4175/?alan-render=1');await page.waitForFunction(()=>Boolean(window.__alanRender));
 const info=await page.evaluate(p=>window.__alanRender.prepare(p),project);
 const fps=requestedFps===undefined?(info.fps??30):Number(requestedFps);if(![30,60].includes(fps))throw Error('Invalid fps');
 const h=Number(quality),long=Math.round(h*16/9/2)*2,[width,height]=info.ratio==='9:16'?[h,long]:info.ratio==='1:1'?[h,h]:info.ratio==='4:3'?[Math.round(h*4/3/2)*2,h]:[long,h];
 dir=await mkdtemp(join(tmpdir(),'alan-frames-'));const count=Math.ceil(info.duration*fps);
 for(let i=0;i<count;i++){if(ctrl.signal.aborted)throw Error('Cancelled');const data=await page.evaluate(({t,w,h})=>window.__alanRender.frame(t,w,h),{t:i/fps,w:width,h:height});await writeFile(join(dir,'frame-'+String(i).padStart(6,'0')+'.png'),Buffer.from(data,'base64'));if(i===count-1||i%30===0)console.log('Frames '+(i+1)+'/'+count)}
 if(format==='png'){const target=resolve(outputPath);await mkdir(target);try{for(let i=0;i<count;i++){const n='frame-'+String(i).padStart(6,'0')+'.png';await writeFile(join(target,n),await readFile(join(dir,n)),{flag:'wx'})}}catch(e){await rm(target,{recursive:true,force:true});throw e}}
 else await new Promise((ok,bad)=>{const p=spawn('ffmpeg',['-hide_banner','-loglevel','error','-n','-framerate',String(fps),'-i',join(dir,'frame-%06d.png'),'-c:v','libx264','-crf','18','-pix_fmt','yuv420p','-movflags','+faststart',resolve(outputPath)],{stdio:'inherit',signal:ctrl.signal});p.on('error',bad);p.on('exit',code=>code===0?ok():bad(Error('FFmpeg exit '+code)))});
 console.log('Rendered '+width+'x'+height+' at '+fps+' fps; '+outputPath+' (scene/text only, no audio)');
}catch(e){console.error(e.message);process.exitCode=1}
finally{await browser?.close();if(server?.httpServer)await new Promise(r=>server.httpServer.close(r));if(dir)await rm(dir,{recursive:true,force:true})}
