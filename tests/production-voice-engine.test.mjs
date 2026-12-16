import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,writeFile,readdir} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {encodeVoice} from '../src/production-pcm.mjs';
import {checkLocalTake} from '../src/voice-engine-handoff.js';
import {makeVoiceEngine} from '../server/voice-engine.mjs';

const sample=Buffer.from(encodeVoice(Float32Array.from({length:2400},(_,i)=>Math.sin(i*.065)*.15)));
const silence=Buffer.from(encodeVoice(new Float32Array(2400)));
const provider=run=>({id:'qwen-0.6b',fingerprint:'1'.repeat(64),mode:'x-vector',run});
const withDir=async f=>{const root=await mkdtemp(join(tmpdir(),'alan-voice-test-'));try{return await f(root)}finally{await rm(root,{force:true,recursive:true})}};
test('Voice Engine test adapter proves serialized canonical WAV, cache and digest; not a real model',()=>withDir(async root=>{
 let calls=0,active=0;const p=provider(async request=>{assert.equal(active++,0);calls++;await writeFile(request.out,sample,{mode:0o600});active--});
 const v=await makeVoiceEngine({root,provider:p});
 const [a,b,c]=await v.batch([{text:'电容'},{text:' 电容 '},{text:'PWM'}]);
 assert.equal(calls,2);assert.deepEqual([a.cache,b.cache,c.cache],[false,true,false]);
 assert.equal(a.alignment,'not-aligned');assert.equal(a.duration,.1);assert.equal(a.sha256,b.sha256);
 assert.notEqual(a.file,c.file);
 await writeFile(a.file,silence);
 await assert.rejects(v.batch([{text:'电容'}]),/No audible waveform/);
}));
test('One owner of the voice cache; failures release the lock and do not silently try cloud',()=>withDir(async root=>{
 let resume, signal; const started=new Promise(ok=>signal=ok), delayed=new Promise(ok=>resume=ok);
 const local=await makeVoiceEngine({root,provider:provider(async()=>{signal();await delayed;throw Error('local unavailable')})});
 const other=await makeVoiceEngine({root,provider:provider(async r=>{await writeFile(r.out,sample)})});
 const first=local.batch([{text:'电容'}]);await started;
 await assert.rejects(other.batch([{text:'电感'}]),/Another process/);resume();
 await assert.rejects(first,/local unavailable/);assert.equal((await readdir(root)).length,0);
 const [result]=await other.batch([{text:'电感'}]);assert.equal(result.engine,'qwen-0.6b');
 await assert.rejects(makeVoiceEngine({root,provider:{...provider(()=>{}),id:'minimax'}}),/cloud fallback is disabled/);
 await assert.rejects(other.batch([{text:' ',seed:NaN}]),/Unsupported/);
}));
test('editor accepts canonical local candidate WAV, refuses mislabeled and silent takes',async()=>{
 assert.deepEqual(await checkLocalTake(new File([sample],'sample.wav')),{seconds:.1});
 await assert.rejects(checkLocalTake(new File([silence],'silence.wav')),/音频听不到/);
 await assert.rejects(checkLocalTake(new File([sample],'sample.mp3')),/24kHz/);
});
