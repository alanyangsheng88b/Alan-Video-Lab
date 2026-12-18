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
 assert.deepEqual(tiers.choices.map(c=>c.id),['low','high','ultra']);
 assert.deepEqual(tiers.choices.map(c=>c.label),['Low · 轻量 · 100 三角面','Medium · 实时 · 200 三角面','特写候选（非 Ultra） · 300 三角面']);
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

test('two verified model buffers are reused in LRU order without decoder aliasing',async()=>{
 const requests=[],decoded=[];
 const tiers=createCharacterTiers(manifest,{base:'https://owner.test/',digest,
  request:async(url,opts)=>{requests.push(url.pathname.split('/')[2]);return net(url,opts)},
  load:async(bytes,{id})=>{
   const data=new Uint8Array(bytes);
   assert.equal(data[0],blobs[id][0]);decoded.push(id);data.fill(0);
  }
 });
 // The owner's preinstalled default is not silently cached or refetched.
 await tiers.select('high');
 for(const id of ['low','ultra','low','high','low','ultra'])await tiers.select(id);
 assert.deepEqual(decoded,['low','ultra','low','high','low','ultra']);
 assert.deepEqual(requests,['low','ultra','high','ultra'].map(id=>hash(blobs[id])));
});

test('cold starts do not claim a default; failed imports never populate the cache',async()=>{
 let requests=0,fail=true;
 const tiers=createCharacterTiers(manifest,{base:'https://owner.test/',digest,preloaded:false,
  request:(url,opts)=>{requests++;return net(url,opts)},
  load:async()=>{if(fail)throw Error('bad rig')}
 });
 assert.equal(tiers.current(),null);
 await assert.rejects(tiers.select('high'),/bad rig/);
 assert.equal(tiers.current(),null);
 fail=false;
 assert.equal(await tiers.select('high'),'high');
 assert.equal(requests,2);
 await tiers.select('low');
 await tiers.select('high');
 assert.equal(requests,3);
});

test('closing a studio cancels its fetch, clears the busy gate and cannot cache stale data',async()=>{
 const session=new AbortController();
 let attempts=0,installed=0;
 const tiers=createCharacterTiers(manifest,{base:'https://owner.test/',digest,
  async request(url,opts){
   attempts++;
   if(attempts===1)return new Promise((resolve,reject)=>{
    opts.signal.addEventListener('abort',()=>reject(Error('network cancelled')),{once:true});
   });
   return net(url,opts);
  },
  load:async()=>{installed++}
 });
 const pending=tiers.select('low',{signal:session.signal});
 session.abort();
 await assert.rejects(pending,/network cancelled/);
 await assert.rejects(tiers.select('low',{signal:session.signal}),/取消/);
 assert.equal(tiers.current(),'high');assert.equal(installed,0);
 assert.equal(await tiers.select('low'),'low');
 assert.equal(attempts,2);assert.equal(installed,1);
});

test('do not start a decoder after its native dialog closes before the close event',async()=>{
 let open=true;
 const tiers=createCharacterTiers(manifest,{base:'https://owner.test/',request:net,
  digest:bytes=>{open=false;return digest(bytes)},
  load:async()=>assert.fail('stale file passed to decoder')
 });
 await assert.rejects(tiers.select('low',{isOpen:()=>open}),/取消/);
 assert.equal(tiers.current(),'high');
});

test('an older decoder may not commit over a new local actor or a closed dialog',async()=>{
 for(const stale of ['revision','close']){
  let revision=7,installed=0,attempts=0;
  const session=new AbortController();
  const tiers=createCharacterTiers(manifest,{base:'https://owner.test/',digest,
   revision:()=>revision,request:(url,opts)=>{attempts++;return net(url,opts)},
   async load(bytes,{canInstall}){
    assert.equal(canInstall(),true);
    await Promise.resolve();
    if(attempts===1){
     if(stale==='revision')revision++;else session.abort();
    }
    // As in usePresenterAsset, qualify immediately before atomic install.
    if(!canInstall())throw Error('stale actor');
    revision++;installed++;
   }
  });
  await assert.rejects(tiers.select('ultra',{signal:session.signal}),/stale actor/);
  assert.equal(tiers.current(),'high');assert.equal(installed,0);
  assert.equal(await tiers.select('ultra'),'ultra');
  assert.equal(attempts,2);assert.equal(installed,1);
 }
});
