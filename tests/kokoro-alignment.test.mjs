import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {sample} from '../src/scene-ir.mjs';
import {kokoroTrack} from '../server/kokoro-alignment.mjs';

function synthetic(){
 const events=[['^',4],['ㄇ',2],['ㄚ',3],['1',5],[',',2],['ㄈ',3],['ㄚ',3],['1',3],['$',4]];
 const samples=events.reduce((n,e)=>n+600*e[1],0);
 const wav=Buffer.alloc(44+2*samples);
 wav.write('RIFF');wav.writeUInt32LE(wav.length-8,4);wav.write('WAVEfmt ',8);wav.writeUInt32LE(16,16);
 wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22);wav.writeUInt32LE(24000,24);wav.writeUInt32LE(48000,28);
 wav.writeUInt16LE(2,32);wav.writeUInt16LE(16,34);wav.write('data',36);wav.writeUInt32LE(samples*2,40);
 for(let i=0;i<samples;i++)if(i>=2400&&i<6000||i>=9600&&i<15000)
  wav.writeInt16LE(Math.round(7000*Math.sin(i*2*Math.PI*440/24000)),44+2*i);
 return {wav,meta:{format:'alan-kokoro-events-v1',sampleRate:24000,hopSamples:600,samples,events,
  speed:1.04,text:'妈，发',voice:'zm_082',modelSha256:'99db0bc8fd0c5033d249fe922db16768b71b4a6b26cfd93d206fbf66c76efb5f',
  pcmSha256:createHash('sha256').update(wav.subarray(44)).digest('hex')}};
}

test('synthetic token fixture: labial, vowel, fricative and a measured pause',()=>{
 const {meta,wav}=synthetic();
 const {speech,visemes}=kokoroTrack(meta,wav,1);
 assert.ok(sample(visemes,.125)[4]>.7);
 assert.ok(sample(visemes,.1875)[0]>.6);
 assert.ok(sample(visemes,.4375)[5]>.6);
 for(const t of [0,.31,.35,.7,.98,1])assert.equal(sample(speech,t),0);
 assert.equal(sample(speech,.125),1);
});

test('synthetic fixture: wrong PCM, wrong duration, unsupported sources and truncation are refused',()=>{
 const {meta,wav}=synthetic();
 for(const patch of [{samples:30},{voice:'other'},{modelSha256:'0'.repeat(64)},{sampleRate:44100},
     {hopSamples:300},{events:[['?',1]]},{pcmSha256:'bad'}])
  assert.throws(()=>kokoroTrack({...meta,...patch},wav,1));
 assert.throws(()=>kokoroTrack(meta,wav,.3));
 wav[6000]^=1;assert.throws(()=>kokoroTrack(meta,wav,1));
});
