import assert from 'node:assert/strict';
import test from 'node:test';
import {MeshStandardMaterial} from 'three';
import {createCinematicQuality,qualitySettings,postSamples,supportedSamples,probeWebGPU} from '../src/cinematic-quality.mjs';
import {makeSurfaceCache} from '../src/surface-detail.js';

test('four independent quality budgets, manual selection and auto stay outside the project',()=>{
 const events=[],api=createCinematicQuality(false,q=>events.push(q),{});
 assert.equal(api.quality(),'preview');assert.equal(api.auto(),true);
 for(const [key,shadow,mobileShadow,depthSamples,msaa] of [
  ['edit',0,0,0,0],['preview',1024,512,8,0],['hd',1536,768,12,2],['final',2048,1024,16,4]
 ]){
  assert.deepEqual(qualitySettings(key),{shadow,mobileShadow,depthSamples,msaa});
  assert.ok(Object.isFrozen(qualitySettings(key)));
  assert.equal(api.setQuality(key),key);assert.equal(api.auto(),false);
  for(let i=0;i<500;i++)assert.equal(api.observe(i<250?3:70,i*20),key);
 }
 assert.throws(()=>api.setQuality('bogus'));
 assert.throws(()=>api.setAuto('false'));
 assert.equal(api.quality(),'final');
 assert.equal(api.setAuto(true),true);assert.equal(api.quality(),'preview');
 api.setQuality('preview'); // pinning the current tier must also notify the UI
 assert.deepEqual(events,['edit','preview','hd','final','preview','preview']);
});

test('playback controller requires sustained headroom, honors pauses and cooldown, never auto-enables final',()=>{
 const events=[],api=createCinematicQuality(false,q=>events.push(q),{});
 let now=0;
 const feed=(n,ms,dt)=>{for(let i=0;i<n;i++)api.observe(ms,now+=dt)};
 feed(140,4,17);now+=3000;feed(130,4,17); // discontinuity resets the window
 assert.deepEqual(events,[]);
 feed(130,4,17);assert.equal(api.quality(),'hd');
 feed(40,100,100);assert.equal(api.quality(),'hd'); // cooldown
 feed(70,60,60);assert.equal(api.quality(),'preview');
 feed(500,75,80);assert.equal(api.quality(),'preview');
 feed(500,4,17);assert.equal(api.quality(),'hd');
 feed(300,2,17);assert.equal(api.quality(),'hd');
 const phone=createCinematicQuality(true,()=>{},{deviceMemory:2});
 assert.equal(phone.quality(),'edit');
 for(let i=0;i<500;i++)phone.observe(2,i*16);
 assert.equal(phone.quality(),'preview');
 assert.equal(createCinematicQuality(true,()=>{},{}).quality(),'preview');
});

test('MSAA requires both renderable attachments and a bounded allocation, FXAA remains independent',()=>{
 const gl={RENDERBUFFER:1,RGBA16F:2,RGBA8:3,DEPTH_COMPONENT24:4,SAMPLES:5,
  getInternalformatParameter:(target,f,k)=>{assert.equal(target,1);assert.equal(k,5);return f===4?[2,4]:[8,4]}};
 const support=supportedSamples(gl,true);assert.deepEqual(support,[4]);
 const options={hdr:true,width:1920,height:1080,support,mobile:false};
 const samples=(quality,rest={})=>postSamples({...options,quality,...rest});
 assert.equal(samples('final'),4);
 assert.equal(samples('hd'),0); // never round up through an unsupported size
 assert.equal(samples('hd',{support:[4,2]}),2);
 assert.equal(samples('preview'),0);
 assert.equal(samples('final',{mobile:true}),0);
 assert.equal(samples('final',{width:3840,height:2160}),0);
 assert.deepEqual(supportedSamples({},true),[]);
});

test('WebGPU probes never claim an active GPU renderer or allocate a device',async()=>{
 for(const [gpu,reason] of [
  [{},'no-api'],[{requestAdapter:async()=>null},'no-adapter'],
  [{requestAdapter:async()=>{throw Error('denied')}},'probe-failed'],
  [{requestAdapter:async()=>({requestDevice:()=>assert.fail()})},'adapter-found']
 ])assert.deepEqual(await probeWebGPU(gpu),{backend:'webgl2',available:reason==='adapter-found',reason});
});

test('brushed metal uses deterministic shared mipmapped grain and disposes once',()=>{
 const cache=makeSurfaceCache(false,4),o={material:'metal',detail:.24};
 const a=new MeshStandardMaterial(),b=a.clone();
 cache.apply(a,o);cache.apply(b,o);
 assert.equal(cache.count,2);
 assert.equal(a.normalMap,b.normalMap);assert.equal(a.roughnessMap,b.roughnessMap);
 assert.equal(a.normalMap.anisotropy,4);assert.equal(a.normalMap.generateMipmaps,true);
 let disposed=0;
 for(const t of [a.normalMap,a.roughnessMap])t.addEventListener('dispose',()=>disposed++);
 const second=makeSurfaceCache(false,4),m=a.clone();second.apply(m,o);
 assert.deepEqual(m.normalMap.image.data,a.normalMap.image.data);
 cache.dispose();cache.dispose();second.dispose();
 assert.equal(disposed,2);assert.equal(cache.count,0);
 for(const t of [a,b,m])t.dispose();
});
