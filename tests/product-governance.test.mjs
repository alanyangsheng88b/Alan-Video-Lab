import test from 'node:test';
import assert from 'node:assert/strict';
import {readContract,validate,freezeContract} from '../scripts/verify-product-governance.mjs';

test('initial contract is traceable but release stays blocked',()=>{
 const c=readContract(), result=validate(c);
 assert.deepEqual(result.errors,[]);
 const release=validate(c,{release:true,sha:c.registry.baselineCommit});
 assert.ok(release.errors.some(x=>x.startsWith('release blocked: G-08')));
 assert.ok(release.errors.some(x=>x.includes('AT-CHAR-12')));
});
test('dropping a frozen requirement from current lock cannot bypass previous Git lock',()=>{
 const c=readContract(), priorLock=structuredClone(c.lock);
 c.matrix.requirements=c.matrix.requirements.filter(x=>x.id!=='REQ-11');
 c.lock.requirementIds=c.lock.requirementIds.filter(x=>x!=='REQ-11');
 assert.ok(validate(c,{priorLock}).errors.includes('missing frozen requirement REQ-11'));
});
test('duplicates, missing task and claimed passes with mock evidence fail',()=>{
 const c=readContract();
 c.registry.features.push(c.registry.features[0]);
 c.backlog=c.backlog.replace('`T02-CHAR-12`','T02-CHAR-12');
 const actor=c.matrix.tests.find(x=>x.id==='AT-CHAR-12');
 actor.status='passed';
 actor.evidence=[{result:'pass',mode:'mock',commit:c.registry.baselineCommit,receipt:'https://github.com/alanyangsheng88b/Alan-Video-Lab/pull/23',summary:'これは監査の代わりにならない'}];
 const {errors}=validate(c);
 assert.ok(errors.some(x=>x.includes('duplicate ID')));
 assert.ok(errors.some(x=>x.includes('task absent')));
 assert.ok(errors.some(x=>x.includes('test passes without')));
});
test('deleting or demoting a protected feature or gate fails',()=>{
 const c=readContract();
 c.registry.features.find(x=>x.id==='CHAR-12').frozen=false;
 c.matrix.releaseGates.pop();
 const {errors}=validate(c);
 assert.ok(errors.includes('missing/demoted frozen feature CHAR-12'));
 assert.ok(errors.includes('missing frozen gate G-08'));
});

test('semantic scope cannot silently shrink while IDs stay intact',()=>{
 const c=readContract();
 c.matrix.requirements.find(x=>x.id==='REQ-11').description='只看名字';
 const t=c.matrix.tests.find(x=>x.id==='AT-CHAR-12');
 t.mode='audit'; t.cases.length=1;
 c.registry.features.find(x=>x.id==='CHAR-12').currentStatus='experimental';
 const {errors}=validate(c);
 assert.ok(errors.some(x=>x.includes('requirements / REQ-11')));
 assert.ok(errors.some(x=>x.includes('tests / AT-CHAR-12')));
 assert.ok(errors.some(x=>x.includes('demoted frozen feature CHAR-12')));
});
test('history index cannot be truncated and release needs live verification',()=>{
 const c=readContract();
 c.historical.refs.pop();
 assert.ok(validate(c).errors.some(x=>x.includes('historical reference index')));
 assert.ok(validate(c,{release:true,sha:c.registry.baselineCommit}).errors.some(x=>x.includes('live GitHub confirmation')));
});

test('rewriting history counts or visual prose does not shrink approved scope',()=>{
 const c=readContract();
 c.historical.refs.length=1;
 c.historical.counts.branches=1;
 c.historical.pullRequests=[];
 c.historical.approvedModules=[];
 c.historical.historicalFeatures=[];
 c.sourceDocs.UI_CONTRACT=c.sourceDocs.UI_CONTRACT.replace('688×387','400×200');
 const {errors}=validate(c);
 for(const group of ['sourceDocs','historyRefs','historyPRs','historyModules','historyFeatures'])
   assert.ok(errors.some(e=>e.includes('changed without audited migration '+group)));
});


test('expand append-only cases against a prior verified freeze without permitting removal',()=>{
 const c=readContract(), older=structuredClone(c);
 const id='AT-VIS-01';
 const vis=c.matrix.tests.find(t=>t.id===id);
 vis.cases.push({id:id+'-NEW01',condition:'verified new viewport'});
 c.lock.semantics=freezeContract(c);
 const prior={priorLock:older.lock,priorMatrix:older.matrix};
 assert.deepEqual(validate(c,prior).errors,[]);
 vis.cases.shift();
 c.lock.semantics=freezeContract(c);
 assert.ok(validate(c,prior).errors.some(e=>e.includes('tests / AT-VIS-01')));
});


test('atomic product clause must share its approved parent requirement links',()=>{
 const c=readContract();
 c.matrix.requirements.find(x=>x.id==='REQ-11B').parent='REQ-22';
 c.lock.semantics=freezeContract(c);
 assert.ok(validate(c).errors.some(e=>e.includes('not a traceable part of parent REQ-11B')));
});

test('owner-ordered product additions permit appending but never editing earlier clauses',()=>{
 const c=readContract(), older=structuredClone(c);
 c.sourceDocs.PRODUCT_SPEC+='\n## REQ-99 · Supplemental accepted scope\nA new owner instruction.\n';
 c.lock.semantics=freezeContract(c);
 const prior={priorLock:older.lock,priorMatrix:older.matrix,priorSourceDocs:older.sourceDocs};
 assert.deepEqual(validate(c,prior).errors,[]);
 c.sourceDocs.PRODUCT_SPEC=c.sourceDocs.PRODUCT_SPEC.replace('产品骨架','可移除'),c.lock.semantics=freezeContract(c);
 assert.ok(validate(c,prior).errors.some(e=>e.includes('sourceDocs / PRODUCT_SPEC')));
});
