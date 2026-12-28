import {test} from 'node:test';
import assert from 'node:assert/strict';
import {BROWSER_EXPORT_MAX_SECONDS,canBrowserExportDuration,assertBrowserExportDuration} from '../src/project-limits.mjs';
import {exportVideo} from '../src/export.js';

test('browser direct export accepts 75 and 120 seconds; rejects invalid or over-limit durations',async()=>{
 assert.equal(BROWSER_EXPORT_MAX_SECONDS,120);
 for(const value of [1/30,60,75,120]){assert.equal(canBrowserExportDuration(value),true);assert.doesNotThrow(()=>assertBrowserExportDuration(value))}
 for(const value of [0,-1,NaN,Infinity,120.00001,600,601]){assert.equal(canBrowserExportDuration(value),false);assert.throws(()=>assertBrowserExportDuration(value),/120 秒/)}
 // No VideoEncoder, canvas, media sources, draw callback, or codec is needed
 // for refusal. In this Node test an accidental codec/media path would fail
 // with a different error, so the duration policy demonstrably runs first.
 for(const duration of [121,601])await assert.rejects(exportVideo({duration}),/120 秒/);
});


test('structured browser export is independent of the unchanged narration, generation, and offline gates',async()=>{
 const {createProductionStudio}=await import('../src/production-studio.mjs');
 const {planGuidedFilm}=await import('../src/guided-science.mjs');
 const {planPortableLocalMedia}=await import('../src/local-media-plan.mjs');
 const clip={id:'picture',kind:'image',track:0,asset:'synthetic',name:'synthetic',start:0,duration:75,offset:0};
 const state={epoch:0,project:1,ratio:'16:9',fps:30,clips:[clip],notes:[],muted:new Set(),locked:new Set(),exported:false};
 let renders=0,narrations=0;
 const studio=createProductionStudio({read:()=>state,render:async({format})=>{renders++;state.exported=true;return {format,bytes:9000}},narrate:async()=>{narrations++;throw Error('must not be called')}});
 const revision=studio.describe().revision;
 assert.equal((await studio.render({revision,format:'webm',quality:720})).bytes,9000);assert.equal(renders,1);
 await assert.rejects(studio.narrate({revision}),/60 秒/);assert.equal(narrations,0);
 assert.throws(()=>studio.plan({revision,op:'film',topic:'MOSFET',duration:15,ratio:'16:9',fps:30,placement:'append'}),/自动分镜.*60 秒/);
 assert.throws(()=>studio.plan({revision,op:'graphic',preset:'type',at:58}),/自动动效.*60 秒/);
 assert.throws(()=>planGuidedFilm('MOSFET',15,{at:60}),/自动分镜.*60 秒/);
 assert.throws(()=>planGuidedFilm('MOSFET',61),/60 的整数秒/);
 assert.throws(()=>planPortableLocalMedia({projectSchema:'alan.video-project.v2',ratio:'16:9',fps:30,clips:[clip]}),/60 seconds/);
 for(const duration of [121,601]){
  state.clips=[{...clip,duration}];state.epoch++;state.exported=false;
  const before=studio.describe();
  await assert.rejects(studio.render({revision:before.revision,format:'webm',quality:720}),/120 秒/);
  assert.equal(renders,1);assert.equal(narrations,0);assert.deepEqual(studio.describe(),before);
 }
});
