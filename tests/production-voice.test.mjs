import test from 'node:test';
import assert from 'node:assert/strict';
import {planGuidedFilm} from '../src/guided-science.mjs';
import {sample} from '../src/scene-ir.mjs';
import {encodeVoice,canonicalVoice,VOICE_RATE as hz} from '../src/production-pcm.mjs';
import {selectVoiceLines,verifyVoiceBank} from '../src/production-voice.mjs';
import {prepareProductionNarration} from '../src/production-narration.mjs';
import {templateLines,trimVoiceTake} from '../server/build-production-voice.mjs';

const makeFile=pcm=>new File([encodeVoice(pcm)],'private-take.wav',{type:'audio/wav'});
function tone(duration,from=0,to=duration){
 return Float32Array.from({length:duration*hz},(_,i)=>i>=from*hz&&i<to*hz ? .35*Math.sin(2*Math.PI*312*i/hz) : 0);
}

test('local PCM is metadata-free, bounded and bit-exact for 16-bit sources',()=>{
 const pcm=new Float32Array([-1,-.5,0,1/32768,32767/32768]);
 const bytes=encodeVoice(pcm);
 assert.equal(bytes.byteLength,54);
 assert.deepEqual(canonicalVoice(bytes,pcm.length),pcm);
 new DataView(bytes).setUint16(22,2,true);
 assert.throws(()=>canonicalVoice(bytes,pcm.length));
 assert.throws(()=>encodeVoice(new Float32Array([NaN])));
 assert.throws(()=>encodeVoice(new Float32Array(hz*60+1)));
});

test('recording uses measured pauses, preserves expressions, trims and project immutability',async()=>{
 const {clips}=planGuidedFilm('氮化镓',6);
 const actor=clips.find(c=>c.track===7);
 actor.ir.presenter.face.expression='curious';
 const before=structuredClone(clips);
 const file=makeFile(tone(3,.75,1.65));
 const prepared=await prepareProductionNarration({clips,start:0,end:6,file});
 assert.equal(prepared.alignment,'estimated');assert.equal(prepared.duration,3);
 assert.deepEqual(clips,before);
 assert.equal(prepared.file.name,'我的旁白.wav');
 assert.equal(prepared.file.size,file.size);
 const [a,b]=prepared.updates.map(u=>u.ir.presenter.face);
 assert.equal(a.expression,'curious');
 assert.equal(sample(a.speech,.5),0);assert.ok(sample(a.speech,1)>.8);assert.equal(sample(a.speech,2.3),0);
 assert.ok(a.visemes.some(k=>k.time>.75&&k.time<1.65&&k.value.some(Boolean)));
 assert.ok(b.speech.every(k=>!k.value));assert.ok(b.visemes.every(k=>!k.value.some(Boolean)));
 const cut={...actor,duration:1.75,offset:1,start:1};
 const result=await prepareProductionNarration({clips:[cut],start:1,end:2.75,file:makeFile(tone(1.75,.3,1))});
 const face=result.updates[0].ir.presenter.face;
 assert.ok(sample(face.speech,1.55)>.8);
 assert.ok(face.visemes.some(k=>k.time>1.3&&k.time<2&&k.value.some(Boolean)));
 assert.equal(sample(face.speech,2.5),0);
});

test('invalid, silent, cancelled and overlong recordings never produce drafts',async()=>{
 const prepare=(file,signal)=>prepareProductionNarration({clips:[],start:0,end:1,file,signal});
 await assert.rejects(prepare(makeFile(tone(1,0,0))),/有效声音/);
 await assert.rejects(prepare(makeFile(tone(2))),/超过/);
 await assert.rejects(prepare(new File(['text'],'test.txt',{type:'text/plain'})),/音频/);
 await assert.rejects(prepare(makeFile(tone(1)),AbortSignal.abort()),{name:'AbortError'});
});

test('stock takes use exact words, slowest fitting native clock, no stretching or truncation',()=>{
 const script=[{id:'a',text:'电子器件',start:0,end:2}];
 const entries=[{text:'电子器件',speed:1.3,samples:1.5*hz},{text:'电子器件',speed:1.04,samples:2*hz}];
 assert.equal(selectVoiceLines(entries,script,2)[0].row.speed,1.04);
 const changed=patch=>[{...script[0],...patch}];
 assert.equal(selectVoiceLines(entries,changed({end:1.8}),2)[0].row.speed,1.3);
 assert.throws(()=>selectVoiceLines(entries,changed({end:.8}),2),/延长/);
 assert.throws(()=>selectVoiceLines(entries,changed({text:'我改过这一行'}),2),/模板/);
 assert.throws(()=>selectVoiceLines(entries,[...script,...script],2),/重叠/);
 assert.throws(()=>selectVoiceLines(entries,changed({start:-.05}),2),/时间/);
 assert.throws(()=>selectVoiceLines(entries,changed({end:NaN}),2),/时间/);
});

test('preparation trims silence while preserving PCM and the token clock',()=>{
 const raw=tone(2,.5,1.5),bytes=Buffer.from(encodeVoice(raw));
 const keys={speech:[{time:0,value:0},{time:.51,value:1},{time:1.49,value:1},{time:2,value:0}],
   visemes:[{time:1,value:[1,0,0,0,0,0]}]};
 const {samples,speech,visemes,audio}=trimVoiceTake(bytes,keys);
 const cropped=canonicalVoice(audio.buffer.slice(audio.byteOffset,audio.byteOffset+audio.length),samples);
 const origin=Math.round((1-visemes[1].time)*hz);
 assert.deepEqual(cropped,canonicalVoice(encodeVoice(raw),raw.length).slice(origin,origin+samples));
 assert.equal(speech.at(-1).time,samples/hz);
 const entry={samples,speech,visemes,text:'示意',speed:1.04,sha256:'e'.repeat(64)};
 const bank={format:'alan-production-voice-v1',rate:hz,voice:'zm_082',entries:[entry]};
 assert.equal(verifyVoiceBank(bank).length,1);
 for(const patch of [{sha256:'../not-a-hash'},{samples:NaN},{speech:[]},{speed:2},{text:''}])
  assert.throws(()=>verifyVoiceBank({...bank,entries:[{...entry,...patch}]}));
});

test('voice bank inputs are exclusively the six shipped template transcripts',()=>{
 const lines=templateLines();
 assert.equal(lines.length,new Set(lines.map(x=>x.text)).size);
 for(const topic of ['氮化镓','MOSFET','PCB','SiC','ADC','运放'])for(const s of [6,15,30,60]){
  const {narration}=planGuidedFilm(topic,s);
  for(const cue of narration)assert.ok(lines.some(t=>t.text===cue.text&&t.min<=cue.end-cue.start));
 }
});
