// Optional local integration. Requires the pinned bundle (not downloaded by CI).
import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {kokoroTrack} from '../server/kokoro-alignment.mjs';
import {stockVoice,prepareStockSpeech} from '../server/mandarin-voice.mjs';
import {naturalPerformanceProject} from '../src/natural-performance.mjs';
import {applyNarrationCue} from '../src/narration-cues.mjs';
import {sample,validateScene} from '../src/scene-ir.mjs';

test('real stock Mandarin: matching token timeline, PCM, pauses and cropped scene placement',async t=>{
 const model=process.env.ALAN_KOKORO_MODEL_DIR;
 assert.ok(model,'Set ALAN_KOKORO_MODEL_DIR to an installed kokoro-multi-lang-v1_1 bundle');
 const dir=await mkdtemp(join(tmpdir(),'alan-kokoro-'));
 t.after(()=>rm(dir,{recursive:true,force:true}));
 const speak=(lines,sid=95)=>execFileSync('python3',['server/kokoro-durations.py','--model-dir',model,'--output-dir',dir],
    {input:JSON.stringify({lines,sid,speed:1.04}),timeout:120000,stdio:'pipe'});
 const text='妈妈，爸爸发光。';
 assert.throws(()=>speak([text],0),/sid 95/);
 assert.throws(()=>speak(['GaN']),/Normalize Mandarin/);
 speak([text]);
 const input=join(dir,'0.wav'),wav=await readFile(input),meta=JSON.parse(await readFile(join(dir,'0.events.json')));
 assert.equal(meta.text,text);
 assert.throws(()=>speak([text]),/already exists/);
 assert.deepEqual(await readFile(input),wav);
 assert.equal(meta.samples,(wav.length-44)/2);
 assert.equal(meta.events.reduce((n,[,d])=>n+d*600,0),meta.samples);
 const {speech,visemes}=kokoroTrack(meta,wav,5);
 assert.ok(speech.length>3);
 const project=naturalPerformanceProject(),c=project.clips[0];
 c.start=2;c.offset=7;c.duration=5;
 applyNarrationCue(project.clips,{start:2,end:7},speech,visemes);
 const f=validateScene(c.ir).presenter.face;
 let frame=0;
 const tested=new Set();
 for(const [s,d] of meta.events){
  const channel={'ㄇ':4,'ㄅ':4,'ㄈ':5,'ㄚ':0}[s];
  if(channel!==undefined){
   const at=7+(frame+d/2)*600/24000;
   assert.ok(sample(f.visemes,at)[channel]>.65);
   tested.add(s);
  }
  frame+=d;
 }
 assert.equal(tested.size,4);
 assert.equal(sample(f.speech,7),0);
 assert.equal(sample(f.speech,11.9),0);
 // Confirm the opening is supported by an audible portion of the actual WAV.
 let peak=0;
 for(let j=44;j<wav.length;j+=2)peak=Math.max(peak,Math.abs(wav.readInt16LE(j)));
 assert.ok(peak>1000);
 let first=0;
 while(first<meta.samples&&Math.abs(wav.readInt16LE(44+2*first))<peak*.03)first++;
 const onsetDeltaMs=1000*(speech[1].time-first/24000);
 assert.ok(Math.abs(onsetDeltaMs)<80);
 console.log({voice:meta.voice,frames:frame,pcmSamples:meta.samples,nativeSeconds:meta.samples/24000,
   tokenCount:meta.events.length,onsetDeltaMs,peak,visemes:visemes.length,speech:speech.length});
});

test('real per-cue speeds change PCM and native token lengths together without retiming',async t=>{
 const model=process.env.ALAN_KOKORO_MODEL_DIR;
 assert.ok(model,'Set ALAN_KOKORO_MODEL_DIR to an installed Kokoro bundle');
 const dir=await mkdtemp(join(tmpdir(),'alan-kokoro-rates-'));
 t.after(()=>rm(dir,{recursive:true,force:true}));
 const lines=['妈妈，爸爸发光。','妈妈，爸爸发光。'],cueSpeeds=[.86,1.2];
 const generate=fields=>execFileSync('python3',['server/kokoro-durations.py','--model-dir',model,'--output-dir',dir],
   {input:JSON.stringify({lines,sid:95,...fields}),timeout:120000,stdio:'pipe'});
 for(const bad of [[1],[.74,1],[1,1.51],['1',1],[true,1],null])
   assert.throws(()=>generate({cueSpeeds:bad}),/cueSpeeds/);
 assert.throws(()=>generate({cueSpeeds,speed:1}),/cueSpeeds/);
 const voice=stockVoice('kokoro',{ALAN_VOICE_MODEL_DIR:model,ALAN_VOICE_TIMING:'native',
   ALAN_VOICE_CUE_SPEEDS:cueSpeeds.join(',')});
 const entries=await prepareStockSpeech(voice,lines.map((text,i)=>({text,start:i*6,end:i*6+6})),dir);
 const results=[];
 for(const [i,speed] of cueSpeeds.entries()){
  const wav=await readFile(join(dir,i+'.wav')),meta=JSON.parse(await readFile(join(dir,i+'.events.json')));
  assert.equal(meta.speed,speed);
  assert.equal(entries[i].speed,speed);
  assert.equal(entries[i].seconds,meta.samples/24000);
  assert.equal(entries[i].pcmSha256,meta.pcmSha256);
  assert.equal(meta.text,lines[i]);
  assert.equal(meta.samples*2+44,wav.length);
  assert.equal(meta.events.reduce((n,[,frames])=>n+600*frames,0),meta.samples);
  assert.throws(()=>kokoroTrack(meta,wav,meta.samples/24000-.01),/exceeds/);
  const keys=kokoroTrack(meta,wav,6);
  assert.deepEqual(entries[i].keys,keys);
  assert.equal(keys.speech.at(-1).time,6);
  assert.equal(keys.visemes.at(-1).time,6);
  results.push(meta.samples);
 }
 assert.ok(results[0]>results[1]);
 console.log({cueSpeeds,nativeSamples:results});
});
