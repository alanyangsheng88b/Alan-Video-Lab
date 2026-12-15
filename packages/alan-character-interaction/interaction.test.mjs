import test from 'node:test';
import assert from 'node:assert/strict';
import {Group,Scene,Vector3} from 'three';
import {STAGES,stagesFor,gripPose,handPose,createInteraction,writeProps} from './index.mjs';
import {appendData} from '../alan-character-export/codec.mjs';

test('pins follow local part axes, authored scale and translation; do not mutate the preset',()=>{
  const ref=structuredClone(STAGES);
  const stages=stagesFor({id:'pcb',position:[1,.7,.3],rotation:[0,Math.PI,0],scale:2});
  const delta=(t,k)=>new Vector3(...t[k]).sub(new Vector3(...t.center));
  assert.deepEqual(stages.table.center,[1,.7,.3]);
  const world=delta(stages.table,'chip'), old=delta(ref.table,'chip');
  assert.ok(world.distanceTo(old.multiply(new Vector3(-2,2,-2)))<1e-7);
  stages.table.center[0]=9;
  assert.deepEqual(ref,STAGES);
});
test('grip controls are independently addressable, with correct G4 keys',()=>{
  assert.equal(Object.keys(gripPose('left',.3)).length,15);
  assert.deepEqual(Object.keys(gripPose('Right',.9,'Index')),['RightHandIndex1','RightHandIndex2','RightHandIndex3']);
  assert.ok(handPose('left','point').LeftHand);
  assert.throws(()=>gripPose('right',NaN));
  assert.throws(()=>handPose('left','unknown'));
});
test('actor-local vs world, seekable release, pickable meshes, no leaked nodes',()=>{
  const scene=new Scene(),root=new Group();
  scene.add(root);
  const actor={root,bones:new Map(),model:root}, fixtures=createInteraction(scene,actor);
  const payload={objects:{pcb:{id:'pcb',space:'actor',position:[.1,.5,.2]},chip:{id:'chip',position:[.3,.5,.1],space:'world'},probe:{id:'probe',space:'actor',position:[0,.3,.6]}},events:[]};
  const at=id=>fixtures.root.children.find(n=>n.userData.propId===id).getWorldPosition(new Vector3());
  root.position.set(1,0,2); root.rotation.y=Math.PI/2;
  fixtures.update(payload,0);
  assert.ok(at('pcb').distanceTo(new Vector3(1.2,.5,1.9))<1e-6);
  assert.ok(at('chip').distanceTo(new Vector3(.3,.5,.1))<1e-6);
  fixtures.root.traverse(node=>{if(node.isMesh)assert.ok(node.geometry.attributes.position.count && node.userData.propId)});
  payload.events.push({op:'scene.release',id:'pcb',time:1,position:[.1,.2,.3]});
  fixtures.update(payload,1);
  assert.ok(at('pcb').distanceTo(new Vector3(.1,.2,.3))<1e-6);
  fixtures.update(payload,.99);
  assert.ok(at('pcb').distanceTo(new Vector3(1.2,.5,1.9))<1e-6);
  fixtures.dispose();
  assert.deepEqual(scene.children,[root]);
});
test('portable fixture geometry uses ordinary glTF mesh + TRS, no external buffers or images',()=>{
  const root=new Group(),actor={root,bones:new Map(),model:root};
  const g={scene:0,scenes:[{nodes:[]}],nodes:[],meshes:[],materials:[],accessors:[],bufferViews:[]};
  const writer=appendData(g,new Uint8Array()),tracks=[];
  const out=writeProps(g,writer,(id,path,size,get)=>tracks.push({id,path,size,get}),actor,
    {objects:{pcb:{id:'pcb',position:STAGES.table.center}},events:[]});
  out.sample(0); root.position.x=1; out.sample(.1);
  assert.ok(g.meshes.length>0 && g.materials.length>1 && g.scenes[0].nodes.length===1);
  assert.ok(Math.abs(tracks.find(t=>t.path==='translation').get()[0]-1-STAGES.table.center[0])<1e-6);
  assert.ok(writer.finish().length>0);
  out.dispose();
});
