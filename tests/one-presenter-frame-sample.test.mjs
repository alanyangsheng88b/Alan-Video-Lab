import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {localTime} from '../src/core.ts';
import {weightAt} from '../src/animation-director.mjs';
import {planFrameLayers} from '../src/frame-layer-plan.mjs';

const subject=import('../src/presenter-frame-sample.mjs');
const productionMixed=JSON.parse(readFileSync(new URL('../examples/native-motion/mixed-landscape.json',import.meta.url),'utf8'));
const deepFreeze=x=>{
 if(x&&typeof x==='object'&&!Object.isFrozen(x)){
  for(const v of Object.values(x))deepFreeze(v);
  Object.freeze(x);
 }
 return x;
};
const actorIR=(k)=>({title:k,presenter:{height:1.6,position:[0,0,0],face:{expression:'happy'}}});
const clip=(id,track,rest={})=>({id,track,start:0,duration:2,offset:0,kind:'scene',scene:'generated',
 ir:track===7?actorIR(id):{title:id},...rest});

// Frozen R8 legacy editor algorithm (scoped to selection and sampling, not pixels).
function legacy(c,{actor,actors,base},t,strict,viewGesture){
 const layer=actor&&(c===base||(!base&&c===actor))?{
  ir:!strict&&viewGesture?.clip===actor&&viewGesture.draft?viewGesture.draft:actor.ir,
  time:localTime(actor,t),
  layers:[...actors].sort((a,b)=>(a.nla?.layer??0)-(b.nla?.layer??0)||
   (a.nla?.mode==='add'?1:0)-(b.nla?.mode==='add'?1:0)||a.start-b.start).map((c,i)=>{
    const n=c.nla??{},elapsed=t-c.start,weight=weightAt(n,elapsed,c.duration,i===0);
    return {ir:!strict&&viewGesture?.clip===c&&viewGesture.draft?viewGesture.draft:c.ir,
     time:localTime(c,t),weight,mode:n.mode??'replace',mask:n.mask??'all',boneWeights:n.boneWeights};
   })
 }:null;
 return {layer,ir:!strict&&viewGesture?.clip===c&&viewGesture.draft?viewGesture.draft:c.ir};
}

function compare(api,c,plan,t,strict,draft){
 const expected=legacy(c,plan,t,strict,draft), preview=strict?null:draft;
 const layer=api.sampleGeneratedActorLayer(c,plan,t,preview),ir=api.sceneFrameIR(c,preview);
 assert.deepEqual(layer,expected.layer);
 assert.equal(ir,expected.ir,'renderer identity keys must not be cloned');
 if(!layer)return;
 assert.equal(layer.ir,expected.layer.ir);
 for(const [i,l] of layer.layers.entries()){
  assert.equal(l.ir,expected.layer.layers[i].ir);
  assert.equal(l.boneWeights,expected.layer.layers[i].boneWeights);
 }
}

test('generated base gets a separate presenter layer; native motion and inline presenter remain independent',async()=>{
 const api=await subject;
 const base=clip('base',1,{ir:actorIR('inline Alan'),offset:.25});
 const motion=clip('motion',2,{ir:{motion:{}}});
 const first=clip('first',7,{offset:.25,nla:{layer:1,mode:'add',boneWeights:{Head:.5}}});
 const selected=clip('selected',7,{start:1,offset:.75,nla:{layer:0,mask:'upper'}});
 const clips=deepFreeze([base,motion,first,selected]);
 const plan=planFrameLayers(clips,1,new Set());
 const draft=deepFreeze({clip:first,draft:actorIR('uncommitted gesture')});
 for(const c of clips)for(const strict of [false,true])compare(api,c,plan,1,strict,draft);
 assert.equal(api.sampleGeneratedActorLayer(motion,plan,1),null);
 const layer=api.sampleGeneratedActorLayer(base,plan,1,draft);
 assert.equal(layer.ir,selected.ir);
 assert.equal(layer.time,.75);
 assert.equal(layer.layers[0].ir,selected.ir);
 assert.equal(layer.layers[0].weight,1);
 assert.equal(layer.layers[1].ir,draft.draft);
 assert.equal(layer.layers[1].boneWeights,first.nla.boneWeights);
 assert.equal(api.sceneFrameIR(base),base.ir);
 assert.equal(api.sampleGeneratedActorLayer(base,planFrameLayers(clips,1,new Set([7])),1),null);
 assert.equal(api.sampleGeneratedActorLayer(base,planFrameLayers(clips,4,new Set()),4),null);
});

test('actor without generated base owns its composited layer on the exact cut',async()=>{
 const api=await subject;
 const older=clip('old',7,{duration:1});
 const next=clip('next',7,{start:1,offset:4,nla:{weight:0}});
 const out=clip('muted-or-disabled',7,{start:1,nla:{disabled:true}});
 const others=clip('flat asset',3,{kind:'text',scene:undefined,ir:undefined});
 const clips=deepFreeze([older,next,out,others]);
 const draft=deepFreeze({clip:next,draft:actorIR('local frame preview only')});
 const frame=planFrameLayers(clips,1,new Set([3]));
 assert.equal(frame.actor,next);
 assert.equal(frame.base,undefined);
 assert.equal(api.sampleGeneratedActorLayer(older,frame,1,draft),null);
 const layer=api.sampleGeneratedActorLayer(next,frame,1,draft);
 assert.equal(layer.time,4);
 assert.equal(layer.ir,draft.draft);
 assert.equal(layer.layers.length,1);
 assert.equal(layer.layers[0].weight,1);
 compare(api,next,frame,1,true,draft);
 // Identical ID in an abandoned project is not the selected clip object.
 assert.equal(api.sceneFrameIR(next,{clip:{...next},draft:draft.draft}),next.ir);
 assert.equal(api.sceneFrameIR(next,{clip:next,draft:null}),next.ir);
});

test('existing real mixed template keeps the inline presenter and native motion priorities',async()=>{
 const api=await subject;
 deepFreeze(productionMixed);
 for(const t of [0,1/30,.5,2.8,5.9,6]){
  const plan=planFrameLayers(productionMixed.clips,t,new Set());
  for(const c of plan.drawOrder)compare(api,c,plan,t,false,null);
  assert.equal(plan.actor,undefined,'historic inline actor does not become lane-7');
 }
});

test('seeded historical parity including overlapping NLA, stable ties, mute and locked model-independent time',async()=>{
 const api=await subject;
 let seed=0x761b324e;
 const rng=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2**32), int=n=>Math.floor(rng()*n);
 const masks=['all','upper','lower','hands'];
 let checks=0;
 for(let i=0;i<256;i++){
  const clips=[clip('base-first',1,{duration:4}),clip('motion',2,{ir:{motion:{}}}),
   clip('base-late',1,{start:1,offset:.25,ir:actorIR('legacy inline')})];
  for(let j=0;j<9;j++){
   const start=int(16)/8,duration=(2+int(30))/8;
   const nla=j%5===1?undefined:{layer:int(3),mode:int(3)===0?'add':'replace',mask:masks[int(4)],weight:rng(),
    blendIn:int(4)/4,blendOut:int(4)/4,disabled:int(7)===0,
    ...(j%2===0?{transition:[.23,.31,.76,.88],weightKeys:[{time:0,value:.1},{time:duration,value:.9}]}:{}),
    ...(j%3===0?{boneWeights:{LeftFoot:rng(),Head:rng()}}:{})};
   clips.push(clip('pose-'+j,7,{start,duration,offset:int(12)/8,nla}));
  }
  const c=clips[int(clips.length)], draft=deepFreeze({clip:c,draft:actorIR('gesture '+i)});
  deepFreeze(clips);
  const times=[0,.5,1,2,4,c.start,c.start+c.duration,Math.max(0,c.start+c.duration-1/60)];
  for(const t of times){
   const muted=new Set([...(i%4===0?[7]:[]),...(i%3===0?[1]:[]),...(i%5===0?[2]:[])]);
   const plan=deepFreeze(planFrameLayers(clips,t,muted));
   for(const c of clips)for(const strict of [true,false]){compare(api,c,plan,t,strict,draft);checks++;}
  }
 }
 assert.equal(checks,49152);
});
