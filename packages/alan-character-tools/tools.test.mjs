import test from 'node:test';
import assert from 'node:assert/strict';
import {createCharacterToolSession} from './index.mjs';
function stub(){
 let v=4,x=0;
 return {snapshot:()=>({version:v,x,actor:'alan'}),preview(c,o){assert.equal(o.source,'ai');assert.equal(o.expectedVersion,v);return {version:v,diff:c,scope:o.scope}},
 commit(p){if(p.version!==v)throw Error('stale');v++;x++;},move(){v++}};
}
test('read-only and unauthenticated external code cannot escalate through model input',async()=>{
 const e=stub();
 assert.throws(()=>createCharacterToolSession(e,{external:true,permission:'publish'}),{code:'AUTH_REQUIRED'});
 const s=createCharacterToolSession(e,{external:true,hostAuthenticated:true,permission:'publish'});
 await assert.rejects(s.call('character.export',{format:'release.zip',version:4}),{code:'FORBIDDEN'});
 await assert.rejects(s.call('character.propose',{commands:[{}],expectedVersion:4,source:'human'}),{code:'BAD_INPUT'});
 assert.deepEqual(await s.call('character.state'),{version:4,x:0,actor:'alan'});
});
test('preview, human approval, version check and one-use session-specific tokens',async()=>{
 const e=stub(),s=createCharacterToolSession(e,{permission:'edit'});
 const p=await s.call('character.propose',{commands:[{op:'test'}],expectedVersion:4});
 assert.equal(e.snapshot().x,0);
 await assert.rejects(s.call('character.apply',{proposalId:p.proposalId}),{code:'HUMAN_APPROVAL'});
 const other=createCharacterToolSession(e,{permission:'edit'});assert.throws(()=>other.approveProposal(p.proposalId),{code:'NO_PROPOSAL'});
 s.approveProposal(p.proposalId);
 assert.equal((await s.call('character.apply',{proposalId:p.proposalId})).x,1);
 await assert.rejects(s.call('character.apply',{proposalId:p.proposalId}),{code:'NO_PROPOSAL'});
 const q=await s.call('character.propose',{commands:[{op:'test'}],expectedVersion:5});e.move();
 assert.throws(()=>s.approveProposal(q.proposalId),{code:'STALE_VERSION'});
});
test('publishing requires an exact one-use host approval and cannot accept a path/URL',async()=>{
 const e=stub(),s=createCharacterToolSession(e,{permission:'publish',exporter:(fmt,snap)=>[fmt,snap.version]});
 await assert.rejects(s.call('character.export',{format:'https://other.invalid',version:4}),{code:'BAD_INPUT'});
 await assert.rejects(s.call('character.export',{format:'release.zip',version:4}),{code:'HUMAN_APPROVAL'});
 s.approveExport('release.zip',4);
 assert.deepEqual(await s.call('character.export',{format:'release.zip',version:4}),['release.zip',4]);
 await assert.rejects(s.call('character.export',{format:'release.zip',version:4}),{code:'HUMAN_APPROVAL'});
});

test('real command engine grants no autonomous apply and retains a human lock across tools',async()=>{
 const {createCommandEngine}=await import('../alan-character-command/index.mjs');
 const {createState}=await import('../alan-character-core/index.mjs');
 const e=createCommandEngine(createState(),{locks:{bones:['RightHand']}});
 const broker=createCharacterToolSession(e,{permission:'edit',scope:{tracks:['face']}});
 const before=e.snapshot();
 const planned=await broker.call('character.propose',{expectedVersion:before.version,commands:[{op:'face.expression',id:'happy'}]});
 assert.equal(e.snapshot().hash,before.hash);
 await assert.rejects(broker.call('character.apply',{proposalId:planned.proposalId}),{code:'HUMAN_APPROVAL'});
 broker.approveProposal(planned.proposalId);
 const after=await broker.call('character.apply',{proposalId:planned.proposalId});
 assert.equal(after.state.expression,'happy');assert.deepEqual(after.locks.bones,['RightHand']);
 assert.equal(e.undo().state.expression,before.state.expression);
});
