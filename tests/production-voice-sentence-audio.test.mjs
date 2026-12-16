import assert from 'node:assert/strict';
import {test} from 'node:test';
import {canonicalVoice,encodeVoice,VOICE_RATE as rate} from '../src/production-pcm.mjs';
import {processSentenceAudio} from '../src/voice-sentence-audio.mjs';
import {prepareCue} from '../src/production-cue.mjs';
import {planGuidedFilm} from '../src/guided-science.mjs';

const frames=t=>Math.round(t*rate);
const tone=(duration,hz=225,gain=.1)=>Float32Array.from({length:frames(duration)},(_,i)=>gain*Math.sin(2*Math.PI*hz*i/rate));
const wave=pcm=>new File([encodeVoice(pcm)],'source.wav',{type:'audio/wav'});
const decode=async file=>canonicalVoice(await file.arrayBuffer(),(file.size-44)/2);
const rms=a=>Math.sqrt(a.reduce((sum,x)=>sum+x*x,0)/a.length);
function fundamental(samples){
 const a=samples.subarray(frames(.08),samples.length-frames(.08));
 const crossings=[];
 for(let i=1;i<a.length;i++)if(a[i-1]<0&&a[i]>=0)crossings.push(i);
 return (crossings.length-1)*rate/(crossings.at(-1)-crossings[0]);
}

test('V6 tempo changes canonical samples without changing tone; pitch changes tone independently of duration',async()=>{
 const source=wave(tone(1.2,191)),original=await source.arrayBuffer();
 for(const pace of [.75,1.25])for(const pitchSemitones of [0,-2,2]){
  const result=await processSentenceAudio(source,{pace,pitchSemitones,pauseMs:125});
  const pcm=await decode(result.file),body=pcm.subarray(frames(.125));
  assert.equal(result.alignment,'requires-realignment');
  assert.equal(result.duration,pcm.length/rate);
  assert.equal(body.length,frames(1.2/pace));
  assert.ok(!pcm.subarray(0,frames(.125)).some(Boolean));
  const measured=fundamental(body);
  assert.ok(Math.abs(measured-191*2**(pitchSemitones/12))<1.2,'unexpected frequency '+measured);
  assert.ok(rms(body)>.065&&rms(body)<.075);
 }
 assert.deepEqual(await source.arrayBuffer(),original);
});

test('phrase cue source offset is exact, head and tail survive at sample resolution, gain and an interior pause are baked into WAV',async()=>{
 const file=wave(tone(2,231)),source=await decode(file);
 const {file:out}=await processSentenceAudio(file,{offset:.2,duration:1.4,range:{start:.3,end:1},
   pace:1.25,pauseMs:170,emphasisDb:4});
 const pcm=await decode(out);
 const index=frames(.3+.17+.7/1.25);
 assert.equal(pcm.length,index+frames(.4));
 assert.deepEqual(pcm.slice(0,frames(.3)),source.slice(frames(.2),frames(.5)));
 assert.deepEqual(pcm.slice(index),source.slice(frames(1.2),frames(1.6)));
 assert.equal(rms(pcm.subarray(frames(.32),frames(.46))),0);
 const level=rms(pcm.subarray(frames(.51),index-frames(.04)));
 assert.ok(level>.107&&level<.115,'gain was not rendered');
});

test('saturated emphasis stays bounded; exact neutral output and zero-tail budget are preserved',async()=>{
 const raw=tone(.7,230,.94),padded=new Float32Array(rate);padded.set(raw);
 const file=wave(padded);
 const neutral=await processSentenceAudio(file);
 assert.deepEqual(await neutral.file.arrayBuffer(),await file.arrayBuffer());
 const {file:out}=await processSentenceAudio(file,{pauseMs:220,emphasisDb:5,limitSeconds:1});
 const pcm=await decode(out);
 assert.ok(pcm.length<=rate);
 assert.equal(rms(pcm.subarray(0,frames(.22))),0);
 assert.ok(rms(pcm.subarray(frames(.22),frames(.9)))>.6);
 assert.ok(pcm.every(x=>Math.abs(x)<1));
});

test('bad controls, silent ranges, overruns and stale tasks are rejected without clipping or substituting audio',async()=>{
 const file=wave(tone(1.2));
 for(const controls of [{pace:0},{pace:NaN},{pace:1.3},{pauseMs:-5},{pauseMs:1.1},{emphasisDb:99},
   {pitchSemitones:Infinity},{range:{start:1,end:.5}},{range:{start:0,end:1.7}},
   {offset:-1},{duration:3},{duration:0},{limitSeconds:0},{emotion:'angry'}]){
   await assert.rejects(processSentenceAudio(file,controls));
 }
 await assert.rejects(processSentenceAudio(file,{pace:.9,limitSeconds:1.2}),/超过/);
 await assert.rejects(processSentenceAudio(file,{pauseMs:10,limitSeconds:1.2}),/超过/);
 await assert.rejects(processSentenceAudio(wave(new Float32Array(rate)),{pace:1.1}),/声音/);
 await assert.rejects(processSentenceAudio(file,{signal:AbortSignal.abort()}),{name:'AbortError'});
});

test('a real replacement reads the rendered PCM; mouth energy follows the new pause and unrelated actors/voices are preserved',async()=>{
 const [first,target]=planGuidedFilm('氮化镓',6).clips.filter(a=>a.track===7);
 const c={id:'line',kind:'text',track:4,start:target.start,duration:target.duration,offset:0,text:'电压发生变化。'};
 const voice={kind:'audio',track:5,id:'v',start:0,duration:6,offset:0,gain:1,asset:'old'};
 const clips=[first,target,c,voice],before=structuredClone(clips);
 const file=wave(tone(1.1));
 const newTake=await processSentenceAudio(file,{pace:1.15,pauseMs:300,limitSeconds:c.duration});
 const out=await prepareCue(c,{clips,locked:new Set()},newTake.file,{preserveOutside:true});
 const pcm=await decode(out.file);
 assert.equal(out.alignment,'estimated');
 assert.equal(pcm.length,frames(c.duration));
 assert.deepEqual(pcm.slice(0,frames(newTake.duration)),await decode(newTake.file));
 const keys=out.clips.find(x=>x.id===target.id).ir.presenter.face.speech;
 assert.ok(keys.some(k=>k.time>.3&&k.time<.7&&k.value>.1));
 assert.ok(keys.filter(k=>k.time<.25).every(k=>k.value===0));
 assert.deepEqual(out.clips.find(x=>x.id===first.id),first);
 assert.deepEqual(out.clips.find(x=>x.asset==='old'),{...voice,duration:c.start});
 assert.deepEqual(clips,before);
});
