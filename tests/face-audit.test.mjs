import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {auditFace} from '../server/audit-alan-face.mjs';

const original=readFileSync(new URL('../public/models/Alan_textured.glb',import.meta.url));

// Add tiny probes to an in-memory copy. No private model or fixture download.
function fixture(edit) {
 const n=original.readUInt32LE(12);
 const g=JSON.parse(original.subarray(20,20+n)),chunks=[original.subarray(28+n)];
 function vec(values) {
  const data=Buffer.from(new Float32Array(values).buffer);
  const bufferView=g.bufferViews.push({buffer:0,byteOffset:g.buffers[0].byteLength,byteLength:data.length})-1;
  g.buffers[0].byteLength+=data.length;
  chunks.push(data);
  const axes=[0,1,2].map(i=>values.filter((_,j)=>j%3===i));
  return g.accessors.push({bufferView,type:'VEC3',componentType:5126,count:3,min:axes.map(a=>Math.min(...a)),max:axes.map(a=>Math.max(...a))})-1;
 }
 function addMesh(name,targets,parent) {
  const POSITION=vec([.1,.76,.1,-.1,.76,.1,0,.73,.1]);
  const mesh=g.meshes.push({name,extras:{targetNames:targets.map(([id])=>id)},primitives:[
   {attributes:{POSITION},targets:targets.map(([,POSITION])=>({POSITION}))}
  ]})-1;
  const node=g.nodes.push({name,mesh})-1;
  g.scenes[0].nodes.push(parent?g.nodes.push({name:parent,children:[node]})-1:node);
 }
 edit(g,vec,addMesh);
 const text=Buffer.from(JSON.stringify(g));
 const json=Buffer.concat([text,Buffer.alloc((4-text.length%4)%4,32)]);
 const bin=Buffer.concat(chunks),output=Buffer.concat([original.subarray(0,20),json,original.subarray(20+n,28+n),bin]);
 output.writeUInt32LE(output.length,8);
 output.writeUInt32LE(json.length,12);
 output.writeUInt32LE(bin.length,20+json.length);
 return output;
}

test('the read-only command separates embedded coverage from generated mouth fallback',()=>{
 const p=spawnSync(process.execPath,['server/audit-alan-face.mjs'],{encoding:'utf8'});
 assert.equal(p.status,0,p.stderr);
 const r=JSON.parse(p.stdout);
 assert.equal(r.rig.compatible,true);
 assert.deepEqual(r.rig.jointCounts,[65]);
 assert.deepEqual(r.embedded.controls,[]);
 assert.equal(r.runtime.capabilities.visemeCount,6);
 assert.equal(r.runtime.poses.find(p=>p.id==='neutral').movedVertices,0);
 assert.ok(r.runtime.poses.find(p=>p.id==='smiling-aa').movedVertices>0);
 assert.ok(r.runtime.poses.every(p=>p.withinEnvelope));
 if(r.runtime.presets){
  const {expressions,unavailable,speechSweep}=r.runtime.presets;
  assert.equal(expressions.length+unavailable.length,12);
  assert.equal(speechSweep.samples,6*expressions.length);
  assert.deepEqual(speechSweep.failed,[]);
 }
});

test('audit counts moving canonical controls, not primitives, aliases, duplicates or placeholders',async()=>{
 const input=fixture((g,vec,add)=>{
  const left=vec([0,.012,0,0,0,0,0,0,0]),right=vec([0,0,0,0,.012,0,0,0,0]),zero=vec(Array(9).fill(0));
  add('a',[['eyeSquint_L',left],['browOuterUpLeft',left],['mouthPucker',zero],
   ['jawOpen',right],['Jaw_Open',right],['other',right],['other',left]]);
  add('b',[['jawOpen',right],['eyeSquint_R',right]]);
 });
 const before=Buffer.from(input);
 const r=await auditFace(input);
 assert.deepEqual(input,before);
 assert.equal(r.embedded.arkitChannels.length,4);
 assert.equal(r.embedded.distinctArkitFields,3);
 assert.deepEqual(r.embedded.duplicateFields,[['browOuterUpLeft','eyeSquintLeft']]);
 assert.equal(r.embedded.zeroSlots.length,1);
 assert.equal(r.embedded.duplicateSlots.length,2);
 assert.equal(r.embedded.unboundSlots.length,2);
 const control=name=>r.embedded.controls.find(c=>c.channel===name);
 assert.equal(control('eyeSquintLeft').asymmetry,1);
 assert.equal(control('eyeSquintRight').asymmetry,-1);
 assert.equal(control('jawOpen').movedVertices,2);
 assert.ok(Math.abs(control('jawOpen').peak-.024)<1e-6);
});

test('mixed pose bounds are sampled, not inferred from individual morphs',async()=>{
 const {runtime}=await auditFace(fixture((g,vec,add)=>{
  const shift=vec([0,.08,0,0,0,0,0,0,0]);
  add('combined',[['jawOpen',shift],['eyeWideLeft',shift]]);
 }));
 const stress=runtime.poses.find(p=>p.id==='arkit-stress');
 assert.equal(stress.withinEnvelope,false);
 assert.ok(stress.peakHeightFraction>.15);
});

test('an identically sized but renamed skeleton is not an exact Alan rig',async()=>{
 const r=await auditFace(fixture(g=>{g.nodes[g.skins[0].joints[6]].name='OtherJoint'}));
 assert.deepEqual(r.rig.jointCounts,[65]);
 assert.equal(r.rig.compatible,false);
 assert.equal(r.runtime,null);
});

test('a changed bone rest transform fails the original-rig check independently of names',async()=>{
 const {rig}=await auditFace(fixture(g=>{
  const arm=g.nodes[g.skins[0].joints.find(i=>g.nodes[i].name.endsWith('LeftArm'))];
  arm.translation[0]+=.015;
 }));
 assert.equal(rig.compatible,false);
 assert.ok(rig.issues.includes('Rest transform'));
});

test('invalid, non-finite or external input is rejected before reporting coverage',async()=>{
 await assert.rejects(auditFace(original.subarray(0,32)),/GLB/);
 await assert.rejects(auditFace(fixture(g=>{g.buffers[0].uri='https:\/\/example.invalid/x'})),/embedded/);
 await assert.rejects(auditFace(fixture((g,vec,add)=>{
  const id=vec([0,NaN,0,0,0,0,0,0,0]);
  g.accessors[id].min=[0,0,0];g.accessors[id].max=[0,0,0];
  add('bad',[['jawOpen',id]]);
 })),/finite/);
});

test('a scaled copy is visible as such, and mismatched subject-side energy is flagged',async()=>{
 const {embedded}=await auditFace(fixture((g,vec,add)=>{
  const a=vec([0,.01,0,0,0,0,0,0,0]),b=vec([0,.02,0,0,0,0,0,0,0]);
  add('shapes',[['eyeBlinkLeft',a],['eyeSquintLeft',b],['eyeWideRight',a]]);
 }));
 assert.ok(embedded.scaledCopies.some(c=>c.a==='eyeBlinkLeft'&&c.b==='eyeSquintLeft'&&Math.abs(c.gain-2)<1e-6));
 assert.deepEqual(embedded.sideWarnings,['eyeWideRight']);
});
