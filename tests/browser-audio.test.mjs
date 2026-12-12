import {test} from 'node:test';
import assert from 'node:assert/strict';

test('browser export requests a complete profile, never drops audio or silently switches container',async()=>{
  const {selectProfile}=await import('../src/browser-export-plan.mjs');
  const caps=(...codecs)=>({video:async codec=>codecs.includes(codec),audio:async codec=>codecs.includes(codec)});
  const native=await selectProfile('mp4',true,caps('avc','aac','vp9','opus'));
  assert.deepEqual(native,{format:'mp4',video:'avc',audio:'aac'});
  assert.deepEqual(await selectProfile('mp4',false,caps('avc')),{format:'mp4',video:'avc',audio:null});
  await assert.rejects(selectProfile('mp4',true,caps('avc','vp9','opus')),e=>{
    assert.match(e.message,/AAC/);
    assert.deepEqual(e.alternative,{format:'webm',video:'vp9',audio:'opus'});
    return true;
  });
  await assert.rejects(selectProfile('mp4',true,caps('vp8','aac','opus')),e=>/H.264/.test(e.message)&&e.alternative.video==='vp8');
  await assert.rejects(selectProfile('mp4',true,caps('avc','vp8')),e=>/AAC/.test(e.message)&&!e.alternative);
  await assert.rejects(selectProfile('webm',true,caps('vp9')),/Opus/);
  await assert.rejects(selectProfile('webm',false,caps('avc','aac')),/VP9/);
  assert.deepEqual(await selectProfile('webm',true,caps('vp8','opus')),{format:'webm',video:'vp8',audio:'opus'});
});

test('browser audio mix uses sample-accurate source trim, timeline delay and frame-clock length',async()=>{
  const {mixSpan,frameSamples}=await import('../src/browser-export-plan.mjs');
  assert.equal(frameSamples(1.01,30),49600);
  assert.equal(frameSamples(1.01,60),48800);
  const clip={start:.2,offset:.1,duration:.4,gain:.75};
  assert.deepEqual(mixSpan(clip,28800,48000),{start:9600,offset:4800,length:19200,gain:.75});
  assert.throws(()=>mixSpan({...clip,offset:.6},28800,48000),/音频/);
  assert.throws(()=>mixSpan({...clip,start:-1},28800,48000),/音频/);
});
