// Offline scene-card renderer. Uses the editor's WebGL2 runtime in a blank
// frame, with no server, no requests, no imported media and no presenter.
// Rebuild with: npx playwright install chromium && node server/build-motion-scene-cards.mjs
import {chromium} from '@playwright/test';
import {build} from 'vite';
import {fileURLToPath} from 'node:url';
import {mkdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {MOTION_SCENES,makeMotionScene} from '../src/motion-library-scenes.mjs';

const root=fileURLToPath(new URL('../',import.meta.url));
const output=join(root,'public','motion-scenes');
const result=await build({
 root,configFile:false,publicDir:false,logLevel:'error',
 build:{write:false,lib:{entry:join(root,'src/generated-runtime.js'),formats:['iife'],name:'AlanScene'}}
});
const bundle=(Array.isArray(result)?result[0]:result).output;
const browser=await chromium.launch({
 executablePath:process.env.CHROMIUM_PATH||undefined,
 args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']
});
try{
 const page=await browser.newPage({offline:true,serviceWorkers:'block'});
 await page.addScriptTag({content:bundle[0].code});
 const scenes=MOTION_SCENES.map(({id})=>{
  const ir=makeMotionScene(id);
  // These are establishing thumbnails, wider than the portrait action camera.
  // No model objects, light settings or materials are swapped for the image.
  ir.camera={position:[0,2.61,8.85],target:[0,1.43,-1.84],fov:37};
  return {id,ir};
 });
 const cards=await page.evaluate(async data=>{
  const runtime=window.AlanScene.makeGeneratedRuntime();
  try{
   runtime.setQuality('final');
   return data.map(({id,ir})=>{
    const canvas=runtime.render(ir,0,352,256);
    if(runtime.contextLost||runtime.stats.drawCalls===0)throw Error('No frame for '+id);
    const data=canvas.toDataURL('image/webp',.94);
    if(!data.startsWith('data:image/webp;base64,'))throw Error('WebP encoding required');
    return {id,bytes:data.split(',')[1],triangles:runtime.stats.triangles};
   });
  }finally{runtime.dispose()}
 },scenes);
 await mkdir(output,{recursive:true});
 for(const {id,bytes,triangles} of cards){
  const data=Buffer.from(bytes,'base64');
  await writeFile(join(output,id+'.webp'),data);
  console.log(id,triangles+' triangles',data.length+' bytes');
 }
}finally{await browser.close()}
