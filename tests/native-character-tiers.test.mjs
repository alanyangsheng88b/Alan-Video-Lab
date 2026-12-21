import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createCloudActorWriteGate,nativeTierReadback} from '../src/one-pro-character-tiers.mjs';
import {cloudActorPreference} from '../src/cloud-reviewed-actor.mjs';

test('same actor writer serializes existing studio and new native tier operations',async()=>{
 const gate=createCloudActorWriteGate();
 let resume,writes=[];
 const native=gate.run(async()=>{await new Promise(r=>{resume=r});writes.push('native');return 'medium'});
 assert.equal(gate.busy(),true);
 await assert.rejects(gate.run(async()=>{writes.push('studio')}),/等待/);
 assert.deepEqual(writes,[]);
 resume();assert.equal(await native,'medium');assert.equal(gate.busy(),false);
 await gate.run(async()=>{writes.push('studio')});
 assert.deepEqual(writes,['native','studio']);
});
test('a failed or missing download never blocks verified retries',async()=>{
 const gate=createCloudActorWriteGate(),load=async()=>{throw Error('尚未找到原件')};
 await assert.rejects(gate.run(load),/原件/);
 assert(!gate.busy());assert.equal(await gate.run(async()=>'medium'),'medium');
});
test('installed and stored tiers are separate, exact pinned readbacks',()=>{
 const medium=cloudActorPreference('medium');
 assert.deepEqual(nativeTierReadback('medium','medium',medium),{tier:'medium',persisted:true});
 assert.deepEqual(nativeTierReadback('medium','medium',null),{tier:'medium',persisted:false});
 assert.deepEqual(nativeTierReadback('medium','medium',{...medium,sha256:'0'.repeat(64)}),{tier:'medium',persisted:false});
 assert.deepEqual(nativeTierReadback('medium','medium',{...medium,version:'replaced'}),{tier:'medium',persisted:false});
 assert.throws(()=>nativeTierReadback('medium','low',medium),/安装回执/);
});
