import {test} from 'node:test';
import assert from 'node:assert/strict';
import {previewStamp,previewIsCurrent} from '../src/preview-frame.mjs';
test('a late frame cannot overwrite a subsequent seek, project open, edit, model switch or orientation',()=>{
 const stamp=previewStamp(1,1,1,0,1280,720);
 assert.ok(previewIsCurrent(stamp,previewStamp(1,1,1,0,1280,720)));
 for(const now of [previewStamp(1,1,1,2,1280,720),previewStamp(2,1,1,0,1280,720),
  previewStamp(1,2,1,0,1280,720),previewStamp(1,1,2,0,1280,720),previewStamp(1,1,1,0,720,1280)]){
  assert.equal(previewIsCurrent(stamp,now),false);
 }
});
