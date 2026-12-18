import {test} from 'node:test';
import assert from 'node:assert/strict';
import {encodeVoice} from '../src/production-pcm.mjs';
import {motionLibraryIR} from '../src/motion-library-take.mjs';
import {inspectPerformanceAudio,readAlignment,stagePerformance} from '../src/performance-director.mjs';
import {performanceBeat,validatePerformanceBeats} from '../src/performance-beats.mjs';

const raw={schema:1,provider:'qwen3-forced-aligner-mlx',unit:'character-word',audioSha256:'a'.repeat(64),duration:4,
items:[{text:'电',start:.3,end:.55},{text:'RC',start:2.1,end:2.55}]};
const fixture=()=>({actor:{id:'actor',track:7,start:0,offset:0,duration:4,ir:motionLibraryIR({action:'explain',duration:4})},
 audio:{id:'voice',kind:'audio',track:5,start:0,offset:0,duration:4,gain:1},cue:readAlignment(raw)});
const settings={mouth:true,strength:.75,gain:.8,side:'Left',word:1};

test('only exact canonical file WAV digest admits measured word timing and rejects phoneme label',async()=>{
 const blob=new File([encodeVoice(new Float32Array(96000).fill(.1))],'fixture.wav');
 const bytes=await blob.arrayBuffer();
 const sha=Buffer.from(await crypto.subtle.digest('SHA-256',bytes)).toString('hex');
 assert.equal((await inspectPerformanceAudio(blob,{...raw,audioSha256:sha})).rows.length,2);
 await assert.rejects(inspectPerformanceAudio(blob,raw),/不属于/);
 assert.throws(()=>readAlignment({...raw,unit:'phoneme'}),/音素/);
 assert.throws(()=>readAlignment({...raw,items:[{text:'时',start:2,end:2}]}),/时戳/);
});
test('mouth and left emphasis are independent and finite, no looping accent in pause',()=>{
 const parent=fixture();parent.actor.ir.presenter.face.speech=[{time:0,value:0},{time:1,value:.5},{time:4,value:0}];
 const unchanged=structuredClone(parent);
 const result=stagePerformance({...parent,settings});
 assert.deepEqual(parent,unchanged);
 assert.equal(result.gain,.8);
 const p=result.ir.presenter;
 assert.equal(p.performanceBeats.Right,undefined);
 const track=p.performanceBeats.Left;
 assert.ok(p.face.visemes.some(k=>k.value.some(x=>x>0)));
 assert.deepEqual(p.take,parent.actor.ir.presenter.take);
 assert.deepEqual(p.face.speech,parent.actor.ir.presenter.face.speech);
 assert.ok(p.face.mouthSpeech.length>3);
 assert.equal(performanceBeat(track,1),0);
 assert.equal(performanceBeat(track,track[0].start),0);
 assert.equal(performanceBeat(track,track[0].peak),.72);
 assert.equal(performanceBeat(track,track[0].end),0);
 assert.equal(performanceBeat(track,3),0);
 assert.throws(()=>validatePerformanceBeats({Both:[]},4),/invalid/);
 const held=stagePerformance({...parent,settings:{...settings,side:'none',mouth:false}});
 assert.equal(held.ir,parent.actor.ir);
});
test('mouth window preserves outer source keys; existing wrist tracks reject overwrite',()=>{
 const p=fixture();
 p.actor.ir.presenter.face={blink:true,visemes:[{time:0,value:[0,1,0,0,0,0]},{time:4,value:[1,0,0,0,0,0]}]};
 p.audio.start=1;p.audio.duration=2;
 const q=stagePerformance({...p,settings:{...settings,side:'none'}});
 assert.deepEqual(q.ir.presenter.face.visemes[0],p.actor.ir.presenter.face.visemes[0]);
 assert.deepEqual(q.ir.presenter.face.visemes.at(-1),p.actor.ir.presenter.face.visemes.at(-1));
 p.audio.start=0;p.audio.duration=4;
 p.actor.ir.presenter.handTracks={Left:[{time:0,value:[0,0,0,0,0,0]}]};
 assert.throws(()=>stagePerformance({...p,settings}),/未覆盖/);
});
