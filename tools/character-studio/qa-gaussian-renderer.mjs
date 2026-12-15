// Offline, synthetic WebGL2 framebuffer probes. This is deliberately separate
// from the avatar UI suite and does not claim hardware or identity validation.
// CHROMIUM_PATH=/path/to/chromium node tools/character-studio/qa-gaussian-renderer.mjs
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from '@playwright/test';

const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH,
  args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
try {
  const messages=[];
  const page=await browser.newPage({serviceWorkers:'block'});
  page.on('pageerror',e=>messages.push(String(e)));
  page.on('console',m=>{if(m.type()==='error')messages.push(m.text());});
  const origin='https://gaussian-check.test';
  const modules=new Map([
    ['/three.js',new URL('../../node_modules/three/build/three.module.js',import.meta.url)],
    ['/shader.mjs',new URL('../../apps/alan-character-studio/gaussian-renderer.mjs',import.meta.url)]
  ]);
  await page.route('**/*',async route=>{
    const url=new URL(route.request().url());
    if(url.origin===origin && url.pathname==='/')return route.fulfill({contentType:'text/html',
      body:'<!DOCTYPE html><script type="importmap">{"imports":{"three":"/three.js"}}</script>'});
    if(url.origin===origin && modules.has(url.pathname))return route.fulfill({
      contentType:'text/javascript',body:await readFile(modules.get(url.pathname))});
    messages.push('unexpected network request');return route.abort();
  });
  await page.goto(origin);
  const result=await page.evaluate(async ()=>{
    const T=await import('three');
    const {createGaussianRenderer}=await import('/shader.mjs');
    const gl=new T.WebGLRenderer({antialias:false,alpha:false,stencil:true});
    gl.outputColorSpace=T.SRGBColorSpace;
    gl.setSize(256,256,false);
    const ctx=gl.getContext(), scene=new T.Scene();
    const camera=new T.OrthographicCamera(-1,1,1,-1,.025,50);
    camera.position.z=2;
    const binding={count:2,positions:new Float32Array(6),
      colors:new Float32Array([1,0,0,0,1,0]),opacities:new Float32Array([.9,0]),
      regions:new Uint8Array([1,1]),normals:new Float32Array([0,0,1,0,0,1]),
      axisU:new Float32Array([.2,0,0,.2,0,0]),axisV:new Float32Array([0,.04,0,0,.04,0]),
      axisW:new Float32Array([0,0,.002,0,0,.002])};
    const layer=createGaussianRenderer({scene,renderer:gl,binding});
    const bytes=new Uint8Array(256*256*4);
    function frame(cam=camera,mode='gaussian',debug=false) {
      layer.update(cam,{mode,debug});
      gl.render(scene,cam);
      ctx.readPixels(0,0,256,256,ctx.RGBA,ctx.UNSIGNED_BYTE,bytes);
    }
    function pixel(x=0,y=0) {
      const i=((128+y)*256+128+x)*4;
      return Array.from(bytes.slice(i,i+3));
    }
    frame();
    const falloff=[pixel()[0],pixel(26)[0],pixel(53)[0],pixel(0,26)[0]];
    const q=1/Math.sqrt(2);
    binding.axisU.set([.2*q,.2*q,0]);binding.axisV.set([-.04*q,.04*q,0]);
    frame();
    const oblique=[pixel(18,18)[0],pixel(18,-18)[0]];
    binding.axisU.set([.2,0,.15]);binding.axisV.set([0,.04,0]);
    const plane=new T.Mesh(new T.PlaneGeometry(2,2),new T.MeshBasicMaterial({color:0x0000ff}));
    scene.add(plane);frame(camera,'hybrid');
    const depth=[pixel(-20),pixel(20)];
    // A fully hidden splat at a different depth may not bleed through.
    binding.axisU[2]=0;binding.positions[2]=-.1;frame(camera,'hybrid');
    const behind=pixel();
    plane.removeFromParent();plane.geometry.dispose();plane.material.dispose();
    binding.opacities[1]=.9;binding.positions[5]=.1;
    frame();
    const nearGreen=pixel();
    camera.position.z=-2;camera.lookAt(0,0,0);frame();
    const nearRed=pixel();
    const eye=new T.PerspectiveCamera(33,1,.025,50);
    eye.position.z=2.4;
    gl.toneMapping=T.ACESFilmicToneMapping;
    gl.toneMappingExposure=1.11;
    const key=new T.DirectionalLight('#fff1e4',2.35);key.position.set(3,4,4);
    scene.add(key,new T.HemisphereLight('#d5e9ff','#43352d',1.1));
    binding.colors.fill(.38);
    frame(eye);
    const aces=pixel();
    frame(eye,'hybrid',true);
    const debug=pixel();
    // No root supplied above: depth-only fallback. Now opt into stencil
    // and force a large splat to extend beyond a small visible region.
    layer.dispose();
    const actor=new T.Mesh(new T.PlaneGeometry(.25,.25),new T.MeshBasicMaterial({color:0x0000ff}));
    camera.position.z=2;camera.lookAt(0,0,0);
    scene.add(actor);
    const stencil=createGaussianRenderer({scene,renderer:gl,binding,root:actor});
    const active=stencil.update(camera,{mode:'hybrid'}).stencil;
    gl.render(scene,camera);
    ctx.readPixels(0,0,256,256,ctx.RGBA,ctx.UNSIGNED_BYTE,bytes);
    const inside=pixel(0),outside=pixel(20);
    stencil.dispose();
    const restored=!actor.material.stencilWrite;
    const before=gl.info.memory.geometries;
    actor.geometry.dispose();actor.material.dispose();
    const after=gl.info.memory.geometries,glError=ctx.getError();
    gl.dispose();
    return {active,inside,outside,restored,falloff,oblique,depth,behind,nearGreen,nearRed,aces,debug,before,after,glError};
  });
  assert.deepEqual(messages,[]);
  assert.equal(result.glError,0);
  assert.ok(result.falloff[0]>215&&result.falloff[0]<240);
  assert.ok(result.falloff[1]>124&&result.falloff[1]<157);
  assert.ok(result.falloff[2]>22&&result.falloff[2]<40);
  assert.equal(result.falloff[3],0);
  assert.ok(result.oblique[0]>115&&result.oblique[1]===0);
  assert.deepEqual(result.depth[0],[0,0,255]);
  assert.ok(result.depth[1][0]>12&&result.depth[1][2]<245);
  assert.deepEqual(result.behind,[0,0,255]);
  assert.ok(result.nearGreen[1]>205&&result.nearGreen[0]<40);
  assert.ok(result.nearRed[0]>205&&result.nearRed[1]<40);
  assert.ok(result.aces.every(n=>n>85&&n<230));
  assert.notDeepEqual(result.aces,result.debug);
  assert.ok(result.active&&result.restored);
  assert.ok(result.inside[0]>0);
  assert.deepEqual(result.outside,[0,0,0]);
  assert.equal(result.before,1);assert.equal(result.after,0);
  console.log(JSON.stringify({browser:browser.version(),backend:'WebGL2 SwiftShader',...result}));
} finally {await browser.close();}
