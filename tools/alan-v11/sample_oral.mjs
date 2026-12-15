// Native preset and oral mixer samples, no external assets or presenters loaded.
import {readFileSync} from 'node:fs';
import {driveFaceChannels,ARKIT_CHANNELS,VISEME_CHANNELS} from '../../src/face-channels.mjs';
import {facePresets,expressionSupport} from '../../src/face-expressions.mjs';
import assert from 'node:assert/strict';
const glb=readFileSync(process.argv[2]);
assert(glb.length<=20*1024*1024&&glb.toString('ascii',0,4)==='glTF');
const json=JSON.parse(glb.subarray(20,20+glb.readUInt32LE(12)));
const bound=new Set(json.meshes.flatMap(m=>m.extras?.targetNames??[]));
const capabilities={arkitChannels:ARKIT_CHANNELS.filter(k=>bound.has(k)),boundChannels:[...bound],reconstructedV9:true,reconstructedV10:true,reconstructedV11:true};
if(json.asset.extras?.alanSculptRevision===113)capabilities.reconstructedV113=true;
const rig={bound,capabilities,bindings:[...bound].map(channel=>({channel,i:0,weights:[0]}))};
const cases=[];
function run(name,layers,visemes=null,explicit={}) {
 const {applied}=driveFaceChannels(rig,{layers:layers.map(([id,strength])=>({strength,
  weights:expressionSupport(capabilities,id,visemes?{visemes:[{time:0,value:visemes}]}:{}).weights})),visemes,explicit});
 if(visemes){
  assert.equal(applied.mouthV9Grin+applied.mouthV9Round,0);
  VISEME_CHANNELS.forEach((k,i)=>assert.equal(applied[k],visemes[i]));
 }
 cases.push({name, weights:Object.fromEntries(Object.entries(applied).filter(([_,v])=>v))});
}
for(const [i,{id}] of facePresets.entries()) {
 run(id,[[id,1]]);
 for(const level of [.85,1]) VISEME_CHANNELS.forEach((k,j)=>run(id+':'+k+':'+level,[[id,1]],VISEME_CHANNELS.map((_,kk)=>kk===j?level:0)));
 for(let f=1;f<=7;f++)run(id+':segue:'+f,[[id,1-f/8],[facePresets[(i+1)%facePresets.length].id,f/8]]);
}
for(const control of ['jawLeft','jawRight'])if(bound.has(control)){
 for(const {id} of facePresets)run(id+':'+control,[[id,1]],null,{[control]:1});
 VISEME_CHANNELS.forEach((k,j)=>run(k+':'+control,[],VISEME_CHANNELS.map((_,kk)=>kk===j?1:0),{[control]:1}));
}
for (const name of ['jawForward','mouthClose','mouthPucker','mouthStretchLeft','mouthStretchRight',
                    'mouthRollLower','mouthRollUpper','mouthPressLeft','mouthPressRight','tongueOut']){
 assert.ok(bound.has(name),name);
 for (let i=1;i<=12;i++) run(name+':'+i,[],null,{[name]:i/12});
 for(const {id} of facePresets)run(id+':'+name,[[id,1]],null,{[name]:1});
 if(name!=='tongueOut') VISEME_CHANNELS.forEach((k,j)=>run(k+':'+name,[],VISEME_CHANNELS.map((_,kk)=>kk===j?1:0),{[name]:1}));
}
// The narrow blade-to-incisor crossing previously failed *between*
// sampled peaks. Exercise each percent independently of artist presets.
for(let percent=1; percent<=100; percent++){
 run('blade:'+percent,[],null,{tongueOut:percent/100});
}
// Separate sweep for the actual voiced /ou/ field (not silent surprise).
// Keep the default 670-case set unchanged for downstream reproducibility.
if(process.argv[3]==='--round-transitions'){
 assert.equal(cases.length,670);
 const start=cases.length;
 for(let i=1;i<=20;i++){
  const weight=i/20;
  for(const name of ['neutral','smile']){
   const layers=[[name,1]];
   run(name+':pure:'+i,layers,[0,0,0,weight,0,0]);
   for(const idx of [0,1,2,4,5]){
    const values=[0,0,0,weight,0,0]; values[idx]=1-weight;
    run(name+':'+idx+':'+i,layers,values);
   }
   const {applied}=driveFaceChannels(rig,{controls:{viseme_ou:weight},layers:[{
    strength:1,weights:expressionSupport(capabilities,name,{}).weights
   }]});
   assert.equal(applied.mouthPucker,0);
   assert.equal(applied.viseme_ou,weight);
   cases.push({name:name+':manual:'+i,weights:Object.fromEntries(Object.entries(applied).filter(([_,v])=>v))});
  }
 }
 assert.equal(cases.length-start,280);
 console.log(JSON.stringify(cases.slice(start)));
}else console.log(JSON.stringify(cases));
