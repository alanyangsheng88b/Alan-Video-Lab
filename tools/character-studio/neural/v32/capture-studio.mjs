import assert from 'node:assert/strict';
import {chromium,expect} from '@playwright/test';
const origin=process.env.ALAN_EVIDENCE_ORIGIN;
assert.match(origin??'',/^http:\/\/127\.0\.0\.1:\d+$/);
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
try {
 const p=await browser.newPage({viewport:{width:1100,height:800},acceptDownloads:true});
 await p.goto(origin);
 for(const [label,clip,file] of [
   ['播放手指候选','播放手指推断动作','hand-inference.webm'],
   ['播放区域绑定候选','播放挥手','regional-motion.webm']]){
  await p.getByRole('button',{name:label,exact:true}).click();
  await expect(p.locator('#view-status')).toContainText('未通过');
  await expect(p.getByRole('button',{name:clip,exact:true})).toBeVisible();
  await p.getByLabel('视角',{exact:true}).selectOption('45');
  await p.evaluate(()=>{
   const stream=document.querySelector('#viewer canvas').captureStream(30), chunks=[];
   const type=MediaRecorder.isTypeSupported('video/webm;codecs=vp9')?'video/webm;codecs=vp9':'video/webm';
   const recorder=new MediaRecorder(stream,{mimeType:type,videoBitsPerSecond:3000000});
   window.finishCapture = new Promise((resolve,reject)=>{
    recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};
    recorder.onstop=()=>{
     stream.getTracks().forEach(t=>t.stop());const a=document.createElement('a');
     a.id='ready-video-download';a.download='reconstruction-study.webm';
     a.href=URL.createObjectURL(new Blob(chunks,{type:'video/webm'}));document.body.append(a);resolve()
    };
    recorder.onerror=reject;
   });
   recorder.start();
   setTimeout(()=>{if(recorder.state!=='inactive')recorder.stop()},4600);
  });
  await p.getByRole('button',{name:clip,exact:true}).click();
  await p.evaluate(()=>window.finishCapture);
  const dl=p.waitForEvent('download');
  await p.evaluate(()=>document.querySelector('#ready-video-download').click());
  await (await dl).saveAs(process.env.ALAN_CAPTURE_DIR+'/'+file);
  await p.evaluate(()=>{const a=document.querySelector('#ready-video-download');URL.revokeObjectURL(a.href);a.remove()});
  await p.getByRole('button',{name:'关闭',exact:true}).click();
 }
}finally{await browser.close()}
