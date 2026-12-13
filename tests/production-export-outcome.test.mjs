import {test} from 'node:test';
import assert from 'node:assert/strict';
import {exportReceipt} from '../src/export-outcome.mjs';

test('guided completion describes only the produced compatible video, audio and byte count',()=>{
 assert.deepEqual(exportReceipt({format:'mp4',video:'avc',audio:'aac'},6401),
   {stage:'complete',format:'mp4',video:'avc',audio:'aac',bytes:6401});
 assert.deepEqual(exportReceipt({format:'webm',video:'vp8',audio:null},5192),
   {stage:'complete',format:'webm',video:'vp8',audio:null,bytes:5192});
 assert.equal(exportReceipt({format:'webm',video:'vp9',audio:'opus'},6114).audio,'opus');
});

test('negative, empty, unsupported, missing and mislabeled outcomes never complete the last step',()=>{
 for(const bytes of [0,-1,NaN,Infinity,4.2])assert.throws(()=>exportReceipt({format:'mp4',video:'avc',audio:'aac'},bytes));
 for(const profile of [undefined,{format:'x',video:'avc',audio:null},{format:'mp4',video:'vp9',audio:'opus'},
  {format:'mp4',video:'avc',audio:'opus'},{format:'webm',video:'vp8'},{format:'webm',video:'avc',audio:null}])
  assert.throws(()=>exportReceipt(profile,5000));
});
