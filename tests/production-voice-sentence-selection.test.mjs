import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {encodeVoice,canonicalVoice} from '../src/production-pcm.mjs';
import {processSentenceAudio} from '../src/voice-sentence-audio.mjs';
import {alignedSentenceRange} from '../src/voice-sentence-selection.mjs';

// Synthetic time stamps, not measured aligner accuracy.
const bytes=encodeVoice(Float32Array.from({length:48000},(_,i)=>.1*Math.sin(i*.1)));
const file=new File([bytes],'synthetic.wav',{type:'audio/wav'});
const receipt={schema:1,provider:'qwen3-forced-aligner-mlx',unit:'character-word',duration:2,
 audioSha256:createHash('sha256').update(new Uint8Array(bytes)).digest('hex'),
 items:[{text:'前',start:0,end:.2},{text:'电容',start:.3,end:.6},{text:'RC',start:.7,end:.92},
  {text:'电容',start:1,end:1.25},{text:'后',start:1.8,end:2}]};
const selection={text:'电容，RC 电容。',selectionStart:6,selectionEnd:8,offset:.25,duration:1.5};

test('bind a repeated word to the right UTF-16 selection, file and cropped clock, then invalidate the old receipt',async()=>{
 const range=await alignedSentenceRange(file,receipt,selection);
 assert.deepEqual(range,{start:.75,end:1});
 const {file:changed}=await processSentenceAudio(file,{range,offset:.25,duration:1.5,emphasisDb:3});
 const rendered=canonicalVoice(await changed.arrayBuffer(),36000);
 const original=canonicalVoice(bytes,48000).subarray(6000,42000);
 assert.deepEqual(rendered.slice(0,18000),original.slice(0,18000));
 assert.notDeepEqual(rendered.slice(18000,24000),original.slice(18000,24000));
 assert.deepEqual(rendered.slice(24000),original.slice(24000));
 const {file:revised}=await processSentenceAudio(file,{emphasisDb:-3});
 await assert.rejects(alignedSentenceRange(revised,receipt,selection),/不属于/);
});

test('never infer missing character timing or accept readings for another caption, clipped words, punctuation alone or phonemes',async()=>{
 for(const patch of [{selectionStart:7},{selectionEnd:7},{text:'电感，RC 电容。'},
   {selectionStart:2,selectionEnd:3},{offset:.4},{selectionStart:7,selectionEnd:4},{selectionEnd:99}]){
  await assert.rejects(alignedSentenceRange(file,receipt,{...selection,...patch}));
 }
 await assert.rejects(alignedSentenceRange(file,{...receipt,unit:'phoneme'},selection),/音素/);
 const r={...receipt,items:[{text:'33',start:.3,end:.6}]};
 await assert.rejects(alignedSentenceRange(file,r,{text:'3.3',selectionStart:0,selectionEnd:3}));
});
