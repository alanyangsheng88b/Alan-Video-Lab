// Private offline acceptance. Usage: node tools/character-studio/profile-runtime.mjs <protected-build>/private
// No socket, actor bytes, file paths or token are printed. No browser/FPS claims.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {performance} from 'node:perf_hooks';
import {setTimeout as sleep} from 'node:timers/promises';
import sharp from 'sharp';
import {Scene, REVISION} from 'three';
import {loadManifest, loadCharacter} from '../../packages/alan-character-sdk/index.mjs';

assert.equal(REVISION,'170','Re-audit morph array packing before measuring a different Three.js version.');
const dir=process.argv[2];
assert.ok(dir,'Pass the directory containing the staged owner manifest and four matching GLBs.');
const origin='https://character.invalid';
const responses=new Map([['/private/manifest.json',await readFile(join(dir,'manifest.json'))]]);
let modelFetches=0, opened=0, closed=0, gate=null;
const originalFetch=globalThis.fetch;
globalThis.self=globalThis;
globalThis.fetch=async (url, init={})=>{
  if (String(url).startsWith('blob:nodedata:')) return originalFetch(url,init);
  const key=new URL(url);
  assert.equal(key.origin,origin);
  assert.equal(init.credentials,'same-origin');
  assert.equal(init.redirect,'error');
  assert.ok(responses.has(key.pathname));
  init.signal?.throwIfAborted();
  if (key.pathname.endsWith('.glb')) modelFetches++;
  return new Response(responses.get(key.pathname));
};
globalThis.createImageBitmap=async blob=>{
  if (gate) {gate.started(); await gate.unlock}
  const {data,info}=await sharp(Buffer.from(await blob.arrayBuffer())).ensureAlpha().raw().toBuffer({resolveWithObject:true});
  opened++;
  let live=true;
  return {data,width:info.width,height:info.height,close(){
    assert.ok(live,'Duplicate bitmap close');live=false;this.data=null;closed++;
  }};
};
const manifest=await loadManifest(origin+'/private/manifest.json');
const tiers=Object.keys(manifest.models);
for (const tier of tiers) {
  const {sha256,url}=manifest.models[tier];
  responses.set(url,await readFile(join(dir,sha256+'.glb')));
}
const round=n=>+n.toFixed(3);
const q=(values,p)=>round([...values].sort((a,b)=>a-b)[Math.ceil(values.length*p)-1]);
const mib=bytes=>round(bytes/1048576);
function inventory(actor,seen){
  const attrs=new Set(),geometries=new Set(),images=new Set();
  let morph=0,vertices=0,triangles=0;
  actor.model.traverseVisible(o=>{
    if (!o.isMesh) return;
    const g=o.geometry;
    triangles+=Math.min(g.drawRange.count,g.index?.count??g.attributes.position.count)/3;
    for (const m of [o.material].flat()) for (const t of Object.values(m)) {
      if (t?.isTexture && t.image?.data) images.add(t.image);
    }
    if(geometries.has(g)) return;
    geometries.add(g);
    for(const a of [...Object.values(g.attributes),g.index]) if(a) attrs.add(a.isInterleavedBufferAttribute ? a.data : a);
    vertices+=g.attributes.position.count;
    const a=g.morphAttributes, stride=a.color?3:a.normal?2:a.position?1:0;
    // WebGLMorphtargets.js r170: each target gets an RGBA32F layer.
    const texels=g.attributes.position.count*stride;
    const columns=Math.min(8192,texels);
    const allocation=columns ? columns*Math.ceil(texels/columns)*16*(a.position??a.normal??a.color).length : 0;
    morph+=allocation;seen?.set(g,allocation);
  });
  const retained=seen?.size ? [...seen].reduce((n,[g,bytes])=>n+(geometries.has(g)?0:bytes),0) : 0;
  return {drawTriangles:Math.round(triangles),vertices,extraMorphMiB:mib(retained),
    attrMiB:mib([...attrs].reduce((n,a)=>n+a.array.byteLength,0)),
    morphMiB:mib(morph), rgbaMiB:mib([...images].reduce((n,a)=>n+a.width*a.height*4,0))};
}
const scene=new Scene();
const load=quality=>loadCharacter({scene,manifest,quality});
const measure=async (quality,out)=>{
  const firstRequest=modelFetches;
  const t=performance.now(),a=await load(quality),loaded=performance.now()-t;
  const at=performance.now(),b=await load(quality),shared=performance.now()-at;
  assert.equal(modelFetches-firstRequest,1);
  assert.equal(a.bones.size,65);
  assert.notEqual(a.bones.get('Head'),b.bones.get('Head'));
  const watch=new Set(),sharedSet=new Set(),disposed=new Set();
  a.model.traverse(o=>{if(o.geometry)watch.add(o.geometry)});
  b.model.traverse(o=>{
    if(o.geometry && watch.has(o.geometry)) {
      const g=o.geometry;sharedSet.add(g);
      g.addEventListener('dispose',()=>disposed.add(g));
    }
  });
  const inUse=opened-closed;
  assert.ok(inUse>0);
  a.dispose();a.dispose();
  assert.equal(disposed.size,0,'Shared geometry disposed with a consumer remaining');
  assert.equal(opened-closed,inUse);
  b.setExpression('smile',.7);
  b.playMotion('walk',{fade:0});
  for(let i=0;i<30;i++)b.update(1/60);
  if(out){
    out.load.push(loaded);out.shared.push(shared);
    for(let i=0;i<120;i++){
      const start=performance.now();b.update(1/60);out.cpu.push(performance.now()-start);
    }
    if(!out.capOn){
      const seen=new Map();
      out.capOn=inventory(b,seen);b.setWardrobe({cap:false});out.capOff=inventory(b,seen);
      b.setWardrobe({cap:true});const restored=inventory(b,seen);
      assert.equal(restored.drawTriangles,out.capOn.drawTriangles);
      const highWater=seen.size;
      for(let k=0;k<4;k++){
        b.setWardrobe({cap:false});inventory(b,seen);
        b.setWardrobe({cap:true});inventory(b,seen);
      }
      assert.equal(seen.size,highWater,'Repeated wardrobe toggles created new geometry');
    }
  }
  b.dispose();
  assert.ok(sharedSet.size>0);assert.equal(disposed.size,sharedSet.size,'Shared geometry not released');
  assert.equal(opened,closed,'Bitmap still held after disposing the final actor');
  assert.equal(scene.children.length,0);
};
const data=Object.fromEntries(tiers.map(k=>[k,{load:[],shared:[],cpu:[]}]));
for(const key of tiers) await measure(key,null);
for(let i=0;i<5;i++) for(let j=0;j<tiers.length;j++){
  const tier=tiers[(i+j)%tiers.length];
  await measure(tier,data[tier]);
}
for(const quality of tiers){
  const {load,shared,cpu,capOn,capOff}=data[quality],m=manifest.models[quality];
  console.log(JSON.stringify({quality,bytes:m.bytes,triangles:m.triangles,
    loadMs:load.map(round),p50Load:q(load,.5),p50Shared:q(shared,.5),
    p50Update:q(cpu,.5),p95Update:q(cpu,.95),capOn,capOff}));
}
// Hold image decoding open and abort the last consumer just after the real
// GLTFLoader enters its asynchronous image path. No second caller keeps a lease.
const controller=new AbortController();
const began=Promise.withResolvers(),hold=Promise.withResolvers();
gate={started:began.resolve,unlock:hold.promise};
const count=opened;
const pending=loadCharacter({scene,manifest,quality:'medium',signal:controller.signal});
await Promise.race([began.promise,pending.then(()=>{throw Error('Image gate missed')})]);
controller.abort();
await assert.rejects(pending,{name:'AbortError'});
gate=null;hold.resolve();
for(let i=0;i<200 && (opened-count<manifest.models.medium.images.length || closed!==opened);i++)await sleep(25);
assert.equal(opened-count,manifest.models.medium.images.length);
assert.equal(closed,opened,'Interrupted decode failed to release images');
assert.equal(scene.children.length,0);
console.log(JSON.stringify({node:process.version,three:REVISION,modelFetches,opened,closed,
  totalProfilePairs:tiers.length*6,abortedDecodeBitmaps:opened-count}));
