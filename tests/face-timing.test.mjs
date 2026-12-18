import {test} from 'node:test';
import assert from 'node:assert/strict';
import {sample,validateScene} from '../src/scene-ir.mjs';
import {naturalPerformanceProject} from '../src/natural-performance.mjs';
import {withWordTimings,withRecordingPauses,selectNarration} from '../src/face-timing.mjs';

function presenter(){
  const c=naturalPerformanceProject().clips[0];
  c.start=11;c.offset=5;c.duration=3;
  return c;
}
const words=[{text:'妈',start:.4,end:1},{text:'发',start:2,end:2.8}];
const rest=[0,0,0,0,0,0];

test('local cues replace stale rehearsal intensity only inside the visible actor interval',()=>{
  const c=presenter();
  c.ir.presenter.face.speech=[{time:1,value:.2},{time:5.55,value:0},{time:10,value:.4}];
  const before=structuredClone(c);
  const result=validateScene(withWordTimings(c,words));
  const f=result.presenter.face;
  assert.equal(sample(f.visemes,5.55)[4],.85);
  assert.equal(sample(f.speech,5.55),1);
  assert.equal(sample(f.visemes,7.2)[5],.85);
  for(const t of [5,5.4,6,6.5,7,7.8,8])assert.deepEqual(sample(f.visemes,t),rest);
  for(const name of ['speech','visemes']){
    for(const key of c.ir.presenter.face[name].filter(k=>k.time<5||k.time>8))
      assert.deepEqual(f[name].find(k=>k.time===key.time),key);
  }
  assert.deepEqual(c,before);
  assert.deepEqual(withWordTimings({...c,ir:result},words),result);
});

test('trimmed import rejects out-of-range keys, overlap and overflow rather than thinning',()=>{
  const c=presenter();
  for(const rows of [[],null,[{...words[0],end:3.01}], [...words].reverse(),[{...words[0],start:-.01}],
      [{...words[0],text:1}],[{...words[0],start:NaN}],[words[0],{...words[1],start:.9}]]){
    assert.throws(()=>withWordTimings(c,rows));
  }
  c.offset=29.1;
  assert.throws(()=>withWordTimings(c,words));
  c.offset=5;c.ir.presenter.face.visemes=Array.from({length:600},(_,i)=>({time:i/200,value:rest}));
  assert.throws(()=>withWordTimings(c,words),/601/);
});

function stereo(){
  const left=new Float32Array(48000),right=left.slice();
  right.fill(.15,8000,16000);right.fill(-.25,24000,32000);
  return {length:left.length,sampleRate:16000,numberOfChannels:2,getChannelData:i=>[left,right][i]};
}
const narration={track:5,kind:'audio',start:11.25,duration:1.5,offset:.5,gain:1};

test('recording gate maps both in-points, second-channel signal and silence at 30/60 fps',()=>{
  const c=presenter();
  const {speech,visemes}=validateScene(withRecordingPauses(c,narration,stereo())).presenter.face;
  assert.deepEqual(visemes,c.ir.presenter.face.visemes);
  assert.ok(speech.length<=12);
  for(const fps of [30,60])for(let frame=0;frame<=3*fps;frame++){
    const t=frame/fps;
    const audible=(t>.25&&t<.75)||(t>1.25&&t<1.75);
    assert.equal(sample(speech,5+t),audible?1:0,'frame '+frame+' @ '+fps);
  }
  assert.equal(sample(speech,4),1);
  assert.equal(sample(speech,9),1);
});

test('calibration refuses missing or ambiguous narration, ignores music and guards quiet input',()=>{
  const c=presenter(),music={...narration,track:6},past={...narration,start:9};
  assert.throws(()=>selectNarration(c,[music,past]));
  assert.throws(()=>selectNarration(c,[narration,{...narration,start:12}]));
  assert.equal(selectNarration(c,[music,past,narration]),narration);
  assert.throws(()=>withRecordingPauses(c,narration,{...stereo(),numberOfChannels:1}),/声音/);
  assert.throws(()=>withRecordingPauses(c,{...narration,offset:3},stereo()));
  const corrupt=stereo();
  corrupt.getChannelData(1)[8500]=NaN;
  assert.throws(()=>withRecordingPauses(c,narration,corrupt),/采样/);
});
