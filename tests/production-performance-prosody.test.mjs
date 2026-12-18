import {test} from 'node:test';
import assert from 'node:assert/strict';
import {encodeVoice,canonicalVoice} from '../src/production-pcm.mjs';
import {execFileSync} from 'node:child_process';
import {mkdtemp,readFile,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {changePhrase} from '../server/performance-prosody.mjs';

let hasFfmpeg=true;
try{execFileSync('ffmpeg',['-version'],{stdio:'ignore'})}catch{hasFfmpeg=false}
test('local phrase edit audibly changes only the selected range; tempo invalidates previous alignment',{skip:!hasFfmpeg}, async()=>{
 const dir=await mkdtemp(join(tmpdir(),'perf-prosody-'));
 try{
  const input=join(dir,'source.wav'),output=join(dir,'candidate.wav');
  const tone=Float32Array.from({length:48000},(_,i)=>.08*Math.sin(i/24000*220*Math.PI*2));
  const b=Buffer.from(encodeVoice(tone));
  await writeFile(input,b);
  const next=await changePhrase(input,output,{start:.4,end:1.2,pace:.8,gainDb:3,pauseMs:120});
  assert.equal(next.alignment,'requires-realignment');
  assert.equal(next.inputDuration,2);assert.ok(next.outputDuration>2.24&&next.outputDuration<2.38);
  assert.deepEqual(await readFile(input),b);
  const out=await readFile(output);
  assert.deepEqual(out.subarray(44,244),b.subarray(44,244));
  const pcm=canonicalVoice(out.buffer.slice(out.byteOffset,out.byteOffset+out.byteLength),(out.length-44)/2);
  assert.ok(pcm.subarray(15000,22000).some(x=>x>.105));
  await assert.rejects(changePhrase(input,input,{start:0,end:1}),/overwrite/);
  await assert.rejects(changePhrase(input,output,{start:0,end:1}),/EEXIST/);
 }finally{await rm(dir,{force:true,recursive:true})}
});
