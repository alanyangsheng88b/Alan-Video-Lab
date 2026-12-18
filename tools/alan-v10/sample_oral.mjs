// Native preset and oral mixer samples, no external assets or presenters loaded.
import {readFileSync} from 'node:fs';
import {driveFaceChannels,ARKIT_CHANNELS,VISEME_CHANNELS} from '../../src/face-channels.mjs';
import {facePresets,expressionSupport} from '../../src/face-expressions.mjs';
import assert from 'node:assert/strict';
const glb=readFileSync(process.argv[2]);
assert(glb.length<=20*1024*1024&&glb.toString('ascii',0,4)==='glTF');
const json=JSON.parse(glb.subarray(20,20+glb.readUInt32LE(12)));
const bound=new Set(json.meshes.flatMap(m=>m.extras?.targetNames??[]));
const capabilities={arkitChannels:ARKIT_CHANNELS.filter(k=>bound.has(k)),boundChannels:[...bound],reconstructedV9:true};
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
console.log(JSON.stringify(cases));
