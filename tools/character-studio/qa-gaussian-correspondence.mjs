// Offline synthetic test: source is a simple diagnostic splat, never a human scene.
// CHROMIUM_PATH=/path/to/chromium node tools/character-studio/qa-gaussian-correspondence.mjs
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from '@playwright/test';
const origin='https://gaussian-correspondence.test',names={
 '/three.mjs':'../../node_modules/three/build/three.module.js',
 '/binding.mjs':'../../apps/alan-character-studio/gaussian-correspondence.mjs',
 '/renderer.mjs':'../../apps/alan-character-studio/gaussian-renderer.mjs',
};
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:[
 '--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage',
]});
try{
 const page=await browser.newPage({serviceWorkers:'block'}),errors=[];
 page.on('pageerror',e=>errors.push(String(e)));
 page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
 await page.route('**/*',async route=>{
  const u=new URL(route.request().url());
  if(u.origin===origin&&u.pathname==='/')return route.fulfill({contentType:'text/html',
   body:'<!doctype html><script type="importmap">{"imports":{"three":"/three.mjs"}}</script>'});
  if(u.origin===origin&&Object.hasOwn(names,u.pathname))return route.fulfill({contentType:'text/javascript',
   body:await readFile(new URL(names[u.pathname],import.meta.url))});
  errors.push('unexpected external request');return route.abort();
 });
 await page.goto(origin);
 const result=await page.evaluate(async()=>{
  const T=await import('three'),{createMeasuredGaussianBinding}=await import('/binding.mjs'),{createGaussianRenderer}=await import('/renderer.mjs');
  const scene=new T.Scene(),root=new T.Group();
  const renderer=new T.WebGLRenderer({alpha:false,antialias:false,stencil:true});
  const width=256,height=256;
  renderer.setSize(width,height,false);renderer.setClearColor(0x000000);
  const gl=renderer.getContext(),camera=new T.OrthographicCamera(-1,1,1,-1,.025,50);
  camera.position.z=2.5;
  const g=new T.BufferGeometry(),p=new T.Float32BufferAttribute([-.8,-.65,0,.4,-.65,0,-.8,.55,0],3);
  g.setAttribute('position',p);g.setIndex([0,1,2]);
  g.setAttribute('skinIndex',new T.Uint16BufferAttribute([1,0,0,0,1,0,0,0,1,0,0,0],4));
  g.setAttribute('skinWeight',new T.Float32BufferAttribute([1,0,0,0,1,0,0,0,1,0,0,0],4));
  g.morphTargetsRelative=true;
  g.morphAttributes.position=[new T.Float32BufferAttribute([0,0,0,.4,0,0,.12,.2,0],3)];
  const base=new T.Bone(),jaw=new T.Bone(),mesh=new T.SkinnedMesh(g,new T.MeshBasicMaterial());
  base.add(jaw);mesh.add(base);root.add(mesh);root.updateMatrixWorld(true);mesh.bind(new T.Skeleton([base,jaw]));
  const binding=createMeasuredGaussianBinding(root,[{mesh,triangle:0,center:[-.5,-.38,.035],region:1,
   axes:[[.19,.026,0],[.02,.06,0],[0,0,.02]],color:[1,.015,.005],opacity:.96}]);
  const layer=createGaussianRenderer({scene,renderer,binding});
  const bytes=new Uint8Array(4*width*height);
  function frame(){
   binding.update();layer.update(camera,{mode:'gaussian'});renderer.render(scene,camera);
   gl.readPixels(0,0,width,height,gl.RGBA,gl.UNSIGNED_BYTE,bytes);
   let mass=0,mx=0,my=0,mxx=0,mxy=0;
   for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const w=bytes[4*(x+width*y)];
    mass+=w;mx+=w*x;my+=w*y;mxx+=w*x*x;mxy+=w*x*y;
   }
   const xc=mass?mx/mass:0,yc=mass?my/mass:0;
   return {mass,xc,yc,varX:mass?mxx/mass-xc*xc:0,covXY:mass?mxy/mass-xc*yc:0,
    submitted:layer.stats.submitted,active:binding.stats.active,status:binding.status[0]};
  }
  const rest=frame();
  mesh.morphTargetInfluences[0]=.8;
  const morph=frame();
  jaw.position.x=.36;jaw.rotation.z=.32;
  const posed=frame();
  g.index.setX(1,0);
  const invalid=frame();
  g.index.setX(1,1);
  const rescued=frame();
  const ext=gl.getExtension('WEBGL_debug_renderer_info'),device=ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER);
  const glError=gl.getError();layer.dispose();binding.dispose();g.dispose();mesh.material.dispose();renderer.dispose();
  return {rest,morph,posed,invalid,rescued,device,glError};
 });
 assert.deepEqual(errors,[]);
 assert.equal(result.glError,0);
 for(const frame of [result.rest,result.morph,result.posed,result.rescued]){
  assert.equal(frame.submitted,1);assert.equal(frame.active,1);assert.ok(frame.mass>10000);
 }
 assert.ok(result.morph.xc-result.rest.xc>9);
 assert.ok(result.morph.varX>result.rest.varX*1.25);
 assert.ok(result.posed.xc-result.morph.xc>40);
 assert.ok(result.posed.covXY>result.morph.covXY+80);
 assert.deepEqual(result.invalid,{mass:0,xc:0,yc:0,varX:0,covXY:0,submitted:0,active:0,status:1});
 assert.deepEqual(result.rescued,result.posed);
 console.log(JSON.stringify({browser:browser.version(),scope:'offline synthetic WebGL2 framebuffer; not an identity benchmark',...result},null,2));
}finally{await browser.close();}
