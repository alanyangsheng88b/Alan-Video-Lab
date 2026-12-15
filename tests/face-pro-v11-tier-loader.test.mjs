import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createCharacterTiers,validateCharacterTiers,createCharacterTierPolicy} from '../src/character-tiers.mjs';
const hash=v=>createHash('sha256').update(v).digest('hex');
const blobs=Object.fromEntries(['low','high','ultra'].map((id,i)=>[id,Buffer.alloc(32,i+1)]));
const manifest={version:1,default:'high',rig:'a'.repeat(64),tiers:Object.entries(blobs).map(([id,b],i)=>({id,geometry:String(i+1).repeat(64),triangles:100+i*100,bytes:b.length,sha256:hash(b)}))};
const lookup=new Map(Object.values(blobs).map(b=>[hash(b),b]));
const net=async(url,options)=>{assert.equal(options.credentials,'same-origin');assert.equal(options.redirect,'error');assert.equal(url.hostname,'owner.test');return new Response(lookup.get(url.pathname.split('/')[2]))};
const digest=async v=>Uint8Array.from(createHash('sha256').update(new Uint8Array(v)).digest()).buffer;
test('tier manifest rejects texture-only aliases and invalid fingerprints',()=>{
 const duplicate=structuredClone(manifest);duplicate.tiers[1].geometry=duplicate.tiers[0].geometry;
 assert.throws(()=>validateCharacterTiers(duplicate),/实际几何/);
 assert.throws(()=>validateCharacterTiers({...manifest,rig:'not-hex'}),/清单/);
});
test('only successfully verified and installed bytes change active tier',async()=>{
 const used=[];const tiers=createCharacterTiers(manifest,{base:'https://owner.test/',request:net,digest,load:async(b,details)=>{
  if(details.id==='ultra')throw Error('rig mismatch');
  used.push([new Uint8Array(b)[0],details.expectedRig]);
 }});
 assert.equal(tiers.current(),'high');
 await assert.rejects(tiers.select('ultra'),/rig mismatch/);
 assert.equal(tiers.current(),'high');
 assert.equal(await tiers.select('low'),'low');assert.deepEqual(used,[[1,manifest.rig]]);
 const broken=createCharacterTiers(manifest,{base:'https://owner.test/',digest,request:async()=>new Response(Buffer.alloc(32)),load:async()=>assert.fail('corrupt asset imported')});
 await assert.rejects(broken.select('ultra'),/指纹/);assert.equal(broken.current(),'high');
});
test('superseding install is not allowed to race a pending asset revision',async()=>{
 let finish;const wait=new Promise(r=>finish=r);
 const tiers=createCharacterTiers(manifest,{base:'https://owner.test/',request:net,digest,load:()=>wait});
 const first=tiers.select('low');
 try{await assert.rejects(tiers.select('ultra'),/正在切换/);assert.equal(tiers.current(),'high')}
 finally{finish();await first}
 assert.equal(tiers.current(),'low');
});

test('automatic precision reacts only to sustained active frame evidence',()=>{
 const p=createCharacterTierPolicy({downgradeMs:2000,recoverMs:4000});
 const s=(at,fps,opts={})=>p.sample({at,fps,...opts});
 assert.equal(s(0,20),null);assert.equal(s(1000,20),null);assert.equal(s(2000,20),'low');
 assert.equal(s(3000,60),null);assert.equal(s(4000,60,{visible:false}),null);
 for(const t of [5000,6000,7000,8000])assert.equal(s(t,60),null);
 assert.equal(s(9000,60),'high');
 assert.equal(s(12000,5,{manual:true}),null);
 assert.equal(s(13000,0,{contextRecovered:true}),'low');
 assert.equal(s(14000,60),null);
 assert.equal(s(20000,60),null,'stale interval cannot jump tiers');
 assert.equal(p.current(),'low');
});
