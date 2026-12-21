import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mediaInsertState,watchMediaInsertState,bindMediaInsertCard} from '../src/media-insert-readiness.mjs';

test('only finite positive measured audio/video duration is authored; images retain their five seconds',()=>{
 const el={readyState:0,duration:1,error:null};
 assert.deepEqual(mediaInsertState('image',null),{state:'ready',duration:5});
 for(const kind of ['audio','video']){
  assert.deepEqual(mediaInsertState(kind,el),{state:'loading'});
  for(const duration of [0,-1,NaN,Infinity])assert.deepEqual(mediaInsertState(kind,{...el,readyState:1,duration}),{state:'unknown'});
  assert.deepEqual(mediaInsertState(kind,{...el,readyState:1}),{state:'ready',duration:1});
  assert.deepEqual(mediaInsertState(kind,{...el,readyState:1,error:{code:4}}),{state:'error'});
 }
});
test('pending does not queue insertion, error retries only, and native events unlock ready drag and explicit click',()=>{
 const el=Object.assign(new EventTarget(),{readyState:0,duration:NaN,error:null});
 const asset={kind:'audio',file:{name:'one-second.wav'},el};
 const button={dataset:{},setAttribute(k,v){this[k]=v}},label={};
 let insert=0,retry=0,drag=0,prevented=0;
 const sync=bindMediaInsertCard(button,asset,{stateLabel:label,insert:()=>insert++,retry:()=>retry++,drag:()=>drag++});
 watchMediaInsertState(asset,sync);
 assert(button.disabled);assert.equal(button.draggable,false);assert.match(label.textContent,/读取素材时长/);
 button.onclick();button.ondragstart({preventDefault:()=>prevented++});
 assert.deepEqual({insert,retry,drag,prevented},{insert:0,retry:0,drag:0,prevented:1});
 el.error={code:4};el.dispatchEvent(new Event('error'));
 assert.match(button['aria-label'],/重试/);assert(!button.disabled);assert(!button.draggable);
 button.onclick();assert.equal(retry,1);assert.equal(insert,0);
 Object.assign(el,{error:null,readyState:1,duration:1});el.dispatchEvent(new Event('loadedmetadata'));
 assert.equal(button.dataset.mediaInsert,'ready');assert.equal(insert,0);
 assert(button.draggable);assert(label.hidden);
 button.onclick();button.ondragstart({});
 assert.deepEqual({insert,retry,drag},{insert:1,retry:1,drag:1});
});
