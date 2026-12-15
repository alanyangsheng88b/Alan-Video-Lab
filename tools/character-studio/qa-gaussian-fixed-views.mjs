// Apply the real V2.2 binder and shader to a browser-exported GLB/AGB in the
// identical orthographic rig used by qa-identity-browser.mjs for V2 and V2.1.
// Run: node tools/character-studio/qa-gaussian-fixed-views.mjs ABS_GLB ABS_AGB ABS_OUT
// Set CHROMIUM_PATH for an alternate local executable. Do not serve private
// captures or resources. The preview endpoint exists only in intercepted QA.
import {chromium} from '@playwright/test';
import {readFile,mkdir,writeFile,realpath} from 'node:fs/promises';
import {resolve,relative,isAbsolute,sep,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import sharp from 'sharp';

process.umask(0o077);
const [glb,agb,out,option]=process.argv.slice(2);
const demo=option==='--demo';
const repo=await realpath(fileURLToPath(new URL('../../',import.meta.url))), origin='https://gaussian-qa-fixed.test';
const modRoot=await realpath(repo+'/node_modules/three');
const approved=new Set(['gaussian-binding.mjs','gaussian-renderer.mjs']);
const errors=[];
const outside=(root,file)=>{const r=relative(root,file);return r==='..'||r.startsWith('..'+sep)||isAbsolute(r)};
assert.ok(isAbsolute(glb)&&isAbsolute(agb)&&isAbsolute(out)&&outside(repo,await realpath(glb))&&outside(repo,await realpath(agb)));
await mkdir(out,{mode:0o700});
assert.ok(outside(repo,await realpath(out)));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
try{
 const ctx=await browser.newContext({serviceWorkers:'block'});
 await ctx.route('**/*',async route=>{
  try{
   const req=route.request(), url=new URL(req.url());assert.equal(req.method(),'GET');assert.equal(url.origin,origin);
   const pathname=decodeURIComponent(url.pathname);
   if(pathname==='/')return route.fulfill({contentType:'text/html',body:'<!doctype html><script type="importmap">'+JSON.stringify({imports:{three:'/three/build/three.module.js','three/addons/':'/three/examples/jsm/'}})+'</script><input id="model" type=file><input id="surface" type=file>'});
   else if(pathname.startsWith('/three/')){
     const f=await realpath(resolve(modRoot,'.'+pathname.slice(6))), rel=relative(modRoot,f);
     assert.ok(!isAbsolute(rel)&&rel!=='..'&&!rel.startsWith('..'+sep)&&f.endsWith('.js'));
     return route.fulfill({contentType:'text/javascript',body:await readFile(f)});
   }else if(pathname.startsWith('/module/')&&approved.has(pathname.slice(8))){
     return route.fulfill({contentType:'text/javascript',body:await readFile(repo+'/apps/alan-character-studio/'+pathname.slice(8))});
   }
   throw Error('unexpected local request');
  }catch(e){errors.push(String(e));return route.abort();}
 });
 await ctx.routeWebSocket('**/*',socket=>{errors.push('unexpected websocket');return socket.close()});
 const page=await ctx.newPage();page.on('pageerror',e=>errors.push(String(e)));page.on('console',e=>{if(e.type()==='error')errors.push(e.text())});
 await page.goto(origin+'/');
 await page.locator('#model').setInputFiles(glb);
 await page.locator('#surface').setInputFiles(agb);
 const data=await page.evaluate(async demo=>{
   const T=await import('three');
   const {GLTFLoader}=await import('three/addons/loaders/GLTFLoader.js');
   const {decodeGaussianBinding}=await import('/module/gaussian-binding.mjs');
   const {createGaussianRenderer}=await import('/module/gaussian-renderer.mjs');
   const gltf=await new GLTFLoader().parseAsync(await document.querySelector('#model').files[0].arrayBuffer(),'');
   const root=gltf.scene;
   const sidecar=new Uint8Array(await document.querySelector('#surface').files[0].arrayBuffer());
   const width=448,height=512,aspect=width/height,half=.73;
   const render=new T.WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:true,stencil:true});
   render.setSize(width,height);
   render.outputColorSpace=T.SRGBColorSpace;render.toneMapping=T.ACESFilmicToneMapping;
   const scene=new T.Scene();scene.add(root);scene.add(new T.HemisphereLight(0xd9e8ff,0x655849,1.7));
   const key=new T.DirectionalLight(0xffeddb,2.7);key.position.set(3,4,5);scene.add(key);
   const cam=new T.OrthographicCamera(-half*aspect,half*aspect,half,-half,.01,20);
   scene.updateMatrixWorld(true);
   const binding=decodeGaussianBinding(root,sidecar), g=createGaussianRenderer({scene,renderer:render,binding,root});
   assertLocal(g.available,'WebGL2 Gaussian required');
   const images={}, stats={};
   function assertLocal(test,msg){if(!test)throw Error(msg)}
   const original=[];root.traverse(o=>{if(o.isMesh)original.push([o,o.layers.mask])});
   for(const [name,cx,cz] of [['front',0,4],['quarter',2.8,2.8],['side',4,0],['back',0,-4]]){
    cam.position.set(cx,.56,cz);cam.lookAt(0,.56,0);
    for(const mode of ['mesh','hybrid','gaussian']){
     for(const [o,b] of original)o.layers.mask=mode==='gaussian'?0:b;
     binding.update();g.update(cam,{mode,face:.78,hair:.85,clothing:.78,budget:Math.min(16000,binding.count)});
     render.render(scene,cam);
     images[mode+'-'+name]=render.domElement.toDataURL('image/png').split(',')[1];
     stats[mode+'-'+name]={...g.stats};
    }
   }
   const frames=[]
   if(demo){
    scene.background=new T.Color('#172b35')
    const mixer=new T.AnimationMixer(root)
    for(const [clipName,view,label] of [['wave',0,'Hybrid wave'],['squat',.62,'Hybrid squat'],['viseme-demo',0,'Hybrid face / viseme demo']]){
      const clip=gltf.animations.find(a=>a.name===clipName)
      assertLocal(clip,'missing animation '+clipName)
      const focus=clipName==='viseme-demo'
      const focusY=focus?.82:.55,distance=4
      cam.zoom=focus?2.30:1;cam.updateProjectionMatrix()
      cam.position.set(Math.sin(view)*distance,focusY,Math.cos(view)*distance);cam.lookAt(0,focusY,0)
      const action=mixer.clipAction(clip).reset().play()
      assertLocal(original.length,'missing editable character');
      for(const [o,b] of original)o.layers.mask=b;
      const length=focus?12:15
      for(let i=0;i<length;i++){
        mixer.setTime(i/(length-.1)*clip.duration);
        binding.update();g.update(cam,{mode:'hybrid',face:.78,hair:.85,clothing:.78,budget:Math.min(16000,binding.count)});
        render.render(scene,cam)
        frames.push({png:render.domElement.toDataURL('image/png').split(',')[1],label,clipTime:i/(length-.1)*clip.duration})
      }
      action.stop()
    }
   }
   g.dispose();binding.dispose();render.dispose();
   return {images,stats,frames};
 },demo);
 assert.deepEqual(errors,[]);
 for(const [name,value] of Object.entries(data.images)){
  const bytes=Buffer.from(value,'base64');const stat=await sharp(bytes).stats();
  assert.ok(stat.channels[3].stdev>10,'Blank rendered view '+name);
  await writeFile(join(out,name+'.png'),bytes);
 }
 const sha256=arg=>createHash('sha256').update(arg).digest('hex');
 if(demo){
  const uniq=new Set()
  const timeline=[]
  for(const [i,frame] of data.frames.entries()){
   const bytes=Buffer.from(frame.png,'base64');uniq.add(sha256(bytes))
   const f='frame-'+String(i).padStart(4,'0')+'.png'
   await writeFile(join(out,f),bytes);
   timeline.push({file:f,label:frame.label,clipTime:frame.clipTime})
  }
  assert.ok(uniq.size>=24,'animated frames did not visibly move')
  await writeFile(join(out,'animation-frames.json'),JSON.stringify({frames:data.frames.length,distinctFrames:uniq.size,samplingFps:8,timeline},null,2)+'\n')
 }
 await writeFile(join(out,'same-camera-report.json'),JSON.stringify({browser:browser.version(),fixedCamera:'orthographic 448x512, target y=0.56, no per-model refit, bind pose, shared lights',glbSha256:sha256(await readFile(glb)),surfaceSha256:sha256(await readFile(agb)),stats:data.stats,errors},null,2)+'\n');
 console.log(JSON.stringify({ok:true,views:Object.keys(data.images),frontStats:data.stats['hybrid-front']}));
}finally{await browser.close();}
