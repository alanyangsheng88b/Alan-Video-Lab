import test from 'node:test';
import assert from 'node:assert/strict';
import {describeSelection,frameLabel,matchingCues} from '../src/production-context.mjs';

const scene={kind:'scene',track:1,id:'S2',start:2,duration:3,name:'晶体管',
 ir:{camera:{},presenter:{},objects:[{id:'die',name:'裸片',parent:'body'},{id:'body',name:'封装'}]}};
const voice={kind:'audio',track:5,id:'A',start:0,duration:5,name:'讲解'};
const shots=[scene,{...scene,id:'S1',start:0,duration:2}];
test('timeline vs viewport selection distinguishes scope, ancestry and shot order without edits',()=>{
 const s={clip:scene,clips:shots,objectId:'die',fps:30};
 const before=structuredClone(s);
 const clip=describeSelection(s,'clip'),part=describeSelection(s,'object');
 assert.equal(clip.scope,'clip'); assert.equal(clip.objectId,'');
 assert.equal(clip.shot,2);assert.equal(part.clipId,clip.clipId);
 assert.deepEqual(part.path.map(p=>p.name),['封装','裸片']);
 for(const objectId of ['@camera','@presenter'])
  assert.equal(describeSelection({...s,objectId},'object').objectId,objectId);
 assert.equal(describeSelection({...s,objectId:'gone'},'object').scope,'clip');
 assert.equal(describeSelection({...s,clip:voice},'clip').shot,null);
 assert.equal(describeSelection({...s,clip:null},'object').scope,'empty');
 assert.equal(frameLabel(59.9999,60),'01:00:00');
 assert.deepEqual(s,before);
});
test('narration maps only to overlapping caption spans, never adjacent clips or annotations',()=>{
 const cue=(start,track=4)=>({kind:'text',track,start,duration:1});
 const list=[cue(5),cue(4),cue(0),cue(2,3),cue(6)];
 assert.deepEqual(matchingCues(voice,list).map(c=>c.start),[0,4]);
 assert.deepEqual(matchingCues({...voice,start:1,duration:3},list),[]);
 assert.deepEqual(matchingCues({...voice,track:6},list),[]);
});
