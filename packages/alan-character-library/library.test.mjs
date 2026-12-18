import test from 'node:test';
import assert from 'node:assert/strict';
import {createLibraryDraft,importLibraryRecord,verifyLibraryDraft,publishLibraryRecord} from './index.mjs';
const d=createLibraryDraft({id:'voice-1',name:'芯片讲解',seconds:3,thumbnailTime:1.2,bones:['RightHand'],commands:[{op:'face.expression',id:'smile'}]});
test('imports are draft-only and invalid model versions cannot be silently substituted',()=>{
 assert.equal(importLibraryRecord({...d,status:'published',proof:'not authoritative'}).status,'draft');
 assert.throws(()=>importLibraryRecord({...d,asset:'other'}),/Alan G4/);
 assert.throws(()=>createLibraryDraft({...d,thumbnailTime:5}),/时长/);
});
test('publish requires validated, immutable proof and approval in the same host session',()=>{
 const v=verifyLibraryDraft(d,commands=>({ok:commands.length===1,proof:'checked revision 2'}));
 assert.throws(()=>{v.commands[0].id='tamper';},TypeError);
 assert.throws(()=>publishLibraryRecord(v),/明确同意/);
 assert.throws(()=>publishLibraryRecord({...v},{approved:true}),/重新验证/);
 assert.equal(publishLibraryRecord(v,{approved:true}).status,'published');
});
