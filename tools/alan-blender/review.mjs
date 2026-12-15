// Real browser GLTFLoader + WebGL round-trip. Routes are fulfilled from memory only.
import assert from 'node:assert/strict';
import {readFile, realpath, writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {chromium} from '@playwright/test';
import {inspectGLB} from '../../packages/alan-character-assets/index.mjs';

const [tierPath, executablePath] = process.argv.slice(2);
const root = fileURLToPath(new URL('../../',import.meta.url));
const directory = await realpath(tierPath);
assert.ok(!directory.startsWith(root) && directory+'/'!==root);
const model = await readFile(resolve(directory,'Alan-G4.glb'));
const description = inspectGLB(model);
assert.equal(description.bones,65);
assert.equal(description.morphs,52);
assert.equal(description.animations,1);
const hash = createHash('sha256').update(model).digest('hex');
const modules = {
  '/three.js':'build/three.module.js',
  '/loaders/GLTFLoader.js':'examples/jsm/loaders/GLTFLoader.js',
  '/utils/BufferGeometryUtils.js':'examples/jsm/utils/BufferGeometryUtils.js'
};
const browser = await chromium.launch({executablePath, headless:true,
  args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
try {
  const page = await browser.newPage({viewport:{width:512,height:600}, serviceWorkers:'block'});
  const origin = 'https://offline-g4.test';
  await page.route('**/*',async route=>{
    const url = new URL(route.request().url());
    if (url.origin!==origin) return route.abort();
    if (url.pathname==='/') return route.fulfill({contentType:'text/html',body:
      '<!doctype html><style>body{margin:0}</style><script type="importmap">{"imports":{"three":"/three.js"}}</script>'});
    if (url.pathname==='/actor.glb') return route.fulfill({contentType:'model/gltf-binary',body:model});
    if (!Object.hasOwn(modules,url.pathname)) return route.fulfill({status:404,body:''});
    return route.fulfill({contentType:'application/javascript',
      body:await readFile(resolve(root,'node_modules/three',modules[url.pathname]))});
  });
  await page.goto(origin+'/');
  const probe = await page.evaluate(async channels=>{
    const T = await import('three');
    const {GLTFLoader} = await import('/loaders/GLTFLoader.js');
    const t = performance.now();
    const {scene,animations} = await new GLTFLoader().loadAsync('/actor.glb');
    const loadMs = performance.now()-t;
    const clothes = new Set(), joints = new Set(), live = new Set();
    let hand, head;
    scene.traverse(o=>{
      if(o.isBone) joints.add(o.name);
      if(o.isBone && /LeftHand$/.test(o.name)) hand=o;
      if(o.isBone && /Head$/.test(o.name)) head=o;
      if(o.isSkinnedMesh && o.userData.alanSlot) clothes.add(o.userData.alanSlot);
      for(const [name,slot] of Object.entries(o.morphTargetDictionary??{})){
        if(channels.includes(name) && o.geometry.morphAttributes.position[slot].array.some(x=>Math.abs(x)>1e-7))
          live.add(name);
      }
    });
    const mix = new T.AnimationMixer(scene);
    mix.clipAction(animations[0]).setLoop(T.LoopOnce).play();
    const v = new T.Vector3(), signatures = new Set();
    let greatest=0;
    function seek(t) {
      mix.setTime(t);
      scene.updateMatrixWorld(true);
      const weights=[];
      scene.traverse(o=>{ if(o.morphTargetInfluences) weights.push(...o.morphTargetInfluences); });
      if(t<4.7) signatures.add(weights.map(w=>w.toFixed(3)).join(':'));
      return hand.getWorldPosition(v).clone();
    }
    for(let n=0;n<12;n++) seek(n*.4);
    const a=seek(4.8);
    for(let n=1;n<30;n++) greatest=Math.max(greatest,seek(4.8+n/30).distanceTo(a));
    seek(.4);
    const render = new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});
    render.setSize(512,600);
    render.setClearColor(0x233047);
    document.body.appendChild(render.domElement);
    const cam = new T.OrthographicCamera(-.4736,.4736,.555,-.555,.001,10);
    cam.position.set(0,.57,2); cam.lookAt(0,.49,0);
    const light = new T.DirectionalLight(0xffe9d1,1.9);
    light.position.set(-1.27,1.73,1.52);
    scene.add(new T.HemisphereLight(0xfffffe,0xb0c4dc,1.3),light);
    render.render(scene,cam);
    const gl=render.getContext(), pixels=new Uint8Array(4*512*600);
    gl.readPixels(0,0,512,600,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
    let different=0;
    for(let i=0;i<pixels.length;i+=4) if(pixels[i]!==pixels[0]||pixels[i+1]!==pixels[1]) different++;
    const error=gl.getError();
    return {three:T.REVISION,loadMs,clothes:[...clothes],bones:joints.size,nonzeroChannels:live.size,
      expressionSignatures:signatures.size,duration:animations[0].duration,handTravelM:greatest,
      headY:head.getWorldPosition(v).y,renderTriangles:render.info.render.triangles,nonBackground:different,error};
  },description.channels);
  await page.screenshot({path:resolve(directory,'three.png')});
  console.log(JSON.stringify(probe));
  assert.equal(probe.bones,65);
  assert.equal(probe.clothes.length,5);
  assert.equal(probe.nonzeroChannels,52);
  assert.equal(probe.expressionSignatures,12);
  assert.ok(probe.headY>.5 && probe.headY<.8);
  assert.ok(probe.handTravelM>.03 && probe.nonBackground>10000 && !probe.error);
  assert.ok(Math.abs(probe.duration-5.8)<.002);
  await writeFile(resolve(directory,'three.json'),JSON.stringify({sha256:hash,chromium:browser.version(),...probe}),
    {mode:0o600,flag:'wx'});
} finally {
  await browser.close();
}
