import test from 'node:test';import assert from 'node:assert/strict';import {canStreamSave,saveFinalizedFile} from '../src/stream-save.mjs';
test('supported explicit picker path only',()=>{
 const s={isSecureContext:true,showSaveFilePicker(){},navigator:{storage:{getDirectory(){}}}};assert.equal(canStreamSave(s),true);assert.equal(canStreamSave({...s,isSecureContext:false}),false);assert.equal(canStreamSave({...s,showSaveFilePicker:undefined}),false);
});
test('confirmed writable close is the success boundary',async()=>{
 let committed=null,opened=0;const handle={async createWritable(options){opened++;assert.equal(options.keepExistingData,false);let parts=[];return new WritableStream({write(data){parts.push(...data)},close(){committed=parts}})}};
 const f=new Blob([new Uint8Array([1,2,3])]);const result=await saveFinalizedFile(f,handle);assert.deepEqual(result,{bytes:3,saved:true});assert.deepEqual(committed,[1,2,3]);assert.equal(opened,1);
});
test('cancel before writer or failed write never reports completion',async()=>{
 const c=new AbortController();c.abort();let opened=0;const handle={createWritable(){opened++;return new WritableStream()}};await assert.rejects(saveFinalizedFile(new Blob(['test']),handle,c.signal),/取消/);assert.equal(opened,0);
 let committed=false;const failed={createWritable(){return new WritableStream({write(){throw Error('disk refused')},close(){committed=true}})}};await assert.rejects(saveFinalizedFile(new Blob(['test']),failed),/disk refused/);assert.equal(committed,false);
});
