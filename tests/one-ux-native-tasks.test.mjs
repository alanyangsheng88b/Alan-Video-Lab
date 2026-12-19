import test from 'node:test';
import assert from 'node:assert/strict';
import {observeNativeExports} from '../src/ux-native-tasks.mjs';

test('logs only actual native export lifecycle; ignores phantom terminal/invalid receipts',()=>{
 const events=new EventTarget();
 let at=0, project='one';
 const t=observeNativeExports({events,clock:()=>++at,project:()=>project,limit:2});
 const send=detail=>events.dispatchEvent(Object.assign(new Event('alan:export-outcome'),{detail}));
 send({stage:'complete',format:'mp4',bytes:80});assert.deepEqual(t.read(),[]);
 const received=[];
 const off=t.subscribe(rows=>received.push(rows));
 send({stage:'encoding'});send({stage:'encoding'});project='two';
 send({stage:'complete',format:'mp4',bytes:0});assert.equal(t.read()[0].stage,'encoding');
 send({stage:'complete',format:'mp4',bytes:80});
 assert.deepEqual(t.read()[0],{id:1,project:'one',startedAt:1,finishedAt:2,stage:'complete',format:'mp4',bytes:80});
 t.read()[0].project='mutated';assert.equal(t.read()[0].project,'one');
 off();send({stage:'encoding'});send({stage:'cancelled'});
 assert.equal(received.length,2);
 assert.equal(t.read()[0].stage,'cancelled');
 send({stage:'encoding'});send({stage:'failed',message:'codec error'});
 assert.equal(t.read().length,2);assert.equal(t.read()[0].message,'codec error');
 t.dispose();send({stage:'encoding'});assert.equal(t.read()[0].stage,'failed');
});
