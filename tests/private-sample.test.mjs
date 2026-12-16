import {test} from 'node:test';
import assert from 'node:assert/strict';
import {sampleDocument, verifyManifest, slotFor,sampleReviewAssets,priorCharacterSlot,reviewActorLabel} from '../src/private-sample.mjs';
import {checkWav, checkGlb} from '../server/stage-private-sample.mjs';
const digest='abcdef01'.repeat(8);
const meta=()=>({version:1,actor:'V1',files:Object.fromEntries(['project','actor','voice','music'].map(k=>[k,{sha256:digest,bytes:100}]))});
test('private example keys cannot collide with current or another model',()=>{
 const m=meta();assert.equal(slotFor(null),'current');assert.notEqual(slotFor(m),'current');
 assert.equal(slotFor(verifyManifest(structuredClone(m))),slotFor(m));
 const other=meta();other.files.actor.sha256='b'.repeat(64);assert.notEqual(slotFor(other),slotFor(m));
 const bad=meta();bad.files.voice.sha256='../file';assert.throws(()=>verifyManifest(bad));
 const extra=meta();extra.files.actor.url='https://example.invalid';assert.throws(()=>verifyManifest(extra));
});
test('V10 review media are distinct, opt-in and only address private relative fingerprinted paths',()=>{
 const review={comparison:{sha256:'b'.repeat(64),bytes:110},reference:{sha256:'c'.repeat(64),bytes:120}};
 const m={...meta(),actor:'V10',review};
 assert.equal(sampleReviewAssets(verifyManifest(meta())),null);
 assert.deepEqual(sampleReviewAssets(verifyManifest(m)),{
  comparisonUrl:'/sample/'+'b'.repeat(64)+'/comparison.glb',referenceUrl:'/sample/'+'c'.repeat(64)+'/reference.png'});
 assert.throws(()=>verifyManifest({...m,actor:'V9'}));
 assert.throws(()=>verifyManifest({...m,review:{...review,comparison:{...m.files.actor}}}));
 assert.throws(()=>verifyManifest({...m,review:{...review,reference:{sha256:'https://external.invalid',bytes:100}}}));
});
test('real time-zero files are referenced by separate T5/T6 clips; user assets are not lost',()=>{
 const p={clips:[{id:'part',kind:'scene'}],ratio:'16:9',fps:30,duration:30};
 const tracks=['voice','music'].map(name=>({key:'sample-'+name,file:{name:name+'.wav'}}));
 const fresh=sampleDocument(p,tracks,null);
 assert.deepEqual(fresh.clips.slice(-2).map(c=>[c.track,c.start,c.duration,c.asset]),[[5,0,30,'sample-voice'],[6,0,30,'sample-music']]);
 assert.equal(p.clips.length,1);
 const saved={clips:[{id:'mine'}],assets:[{key:'added',file:{name:'new.wav'}}],bundledKeys:['sample-voice'],annotations:[{id:'note'}]};
 const reopened=sampleDocument(p,tracks,saved);
 assert.deepEqual(reopened.clips,saved.clips);assert.deepEqual(reopened.annotations,saved.annotations);
 assert.deepEqual(reopened.assets.map(x=>x.key),['added','sample-voice']);
 assert.deepEqual(sampleDocument(p,tracks,{clips:[],assets:[]}).clips,[]);
});
test('reject truncated or linked media before staging',()=>{
 assert.throws(()=>checkWav(Buffer.from('RIFF'),1,30));
 assert.throws(()=>checkGlb(Buffer.alloc(20)));
 const data=Buffer.from(JSON.stringify({skins:[{joints:Array(65).fill(0)}],images:[{uri:'https://example.invalid/a.png'}]}));
 const bytes=Buffer.concat([Buffer.alloc(20),data]);
 for(const [offset,value] of [[0,0x46546c67],[4,2],[8,bytes.length],[12,data.length],[16,0x4e4f534a]])bytes.writeUInt32LE(value,offset);
 assert.throws(()=>checkGlb(bytes),/独立|外部/);
});

test('V11.3 opts into immutable V11.2 comparison and reads its prior isolated autosave without sharing the new slot',()=>{
 const old={...meta(),actor:'V11'};
 const m={...meta(),actor:'V113'};
 m.files.actor={sha256:'6'.repeat(64),bytes:106};
 m.review={comparison:old.files.actor,reference:{sha256:'7'.repeat(64),bytes:107}};
 m.geometryTiers={version:1,default:'high',rig:'f'.repeat(64),
  tiers:[['low','1',100],['high','6',106],['ultra','3',107]].map(([id,key,bytes],i)=>({
   id,sha256:key.repeat(64),geometry:String(i+7).repeat(64),bytes,triangles:100+i*20}))};
 assert.equal(verifyManifest(m),m);
 assert.equal(sampleReviewAssets(m).comparisonVersion,'V11.2');
 assert.equal(reviewActorLabel(m.actor),'V11.3');
 assert.equal(priorCharacterSlot(m),slotFor(old));
 assert.notEqual(priorCharacterSlot(m),slotFor(m));
 assert.equal(priorCharacterSlot(old),null);
 assert.throws(()=>verifyManifest({...m,review:undefined}));
});

test('actor-only staging preserves the current workspace, with explicit example and public escape routes', async()=>{
 const {sampleMode}=await import('../src/private-sample.mjs');
 assert.equal(sampleMode('?studio=editor',true),'actor');
 assert.equal(sampleMode('?studio=editor&workspace=example',true),'example');
 assert.equal(sampleMode('?studio=editor&workspace=local',true),'local');
 assert.equal(sampleMode('?studio=editor',false),'example');
});
