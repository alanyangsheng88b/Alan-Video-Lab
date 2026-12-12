// Optional deterministic fixture. Wall-clock numbers are descriptive, not a CI gate.
// Input is already decoded PCM, not speech; this measures no microphone or codec.
import assert from 'node:assert/strict';
import {withRecordingPauses} from '../src/face-timing.mjs';
import {naturalPerformanceProject} from '../src/natural-performance.mjs';
import {sample} from '../src/scene-ir.mjs';

const actor=naturalPerformanceProject().clips[0];actor.duration=actor.ir.duration=60;
const narration={track:5,kind:'audio',start:0,duration:60,offset:0,gain:1};
const rate=16000,seconds=60,length=rate*seconds;
const channel=Float32Array.from({length},(_,i)=>i%rate>=.2*rate&&i%rate<.8*rate?Math.sin(i*2*Math.PI*440/rate)*.25:0);
const pcm={sampleRate:rate,numberOfChannels:2,length,getChannelData:()=>channel};
const times=[];
let speech;
for(let i=0;i<35;i++){
  const t=performance.now();
  speech=withRecordingPauses(actor,narration,pcm).presenter.face.speech;
  if(i>=5)times.push(performance.now()-t);
}
times.sort((a,b)=>a-b);
console.log({rate,seconds,channels:2,runs:times.length,p50ms:times[14],p95ms:times[28],keys:speech.length});
for(const fps of [30,60]){
  let mismatches=0;
  for(let i=0;i<fps*seconds;i++){
    const expected=i%fps>fps*.2&&i%fps<fps*.8?1:0;
    if(Math.abs(expected-sample(speech,i/fps))>.000001)mismatches++;
  }
  console.log({fps,frames:fps*seconds,mismatches});
  assert.equal(mismatches,0);
}
