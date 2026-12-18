import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {buildIdentityAvatar} from './identity-rig.mjs';
import {createMeasuredGaussianBinding,CorrespondenceFailure as F} from './gaussian-correspondence.mjs';

// This fixture is generated offline from the repo's procedural character.
// It contains no personal photo, real subject, pretrained avatar or private asset.
function candidates(mesh,n,measure){
 const g=mesh.geometry,p=g.attributes.position,t=g.index?.count??p.count;
 const normal=new T.Vector3(),h=new T.Vector3(),k=new T.Vector3();
 const pick=[];
 for(let i=0;i<t;i+=3){
  const ids=Array.from({length:3},(_,j)=>g.index?.getX(i+j)??i+j);
  const rest=ids.map(j=>new T.Vector3().fromBufferAttribute(p,j));
  h.subVectors(rest[1],rest[0]);k.subVectors(rest[2],rest[0]);normal.crossVectors(h,k);
  const area=normal.length(),edge=Math.max(h.length(),k.length());
  if(area<edge*edge*.04||edge<1e-6)continue;
  const bary=[.2,.35,.45],center=rest[0].clone().multiplyScalar(bary[0]).addScaledVector(rest[1],bary[1]).addScaledVector(rest[2],bary[2]);
  const signed=normal.normalize().clone(),u=h.normalize().clone().multiplyScalar(edge*.21),v=signed.clone().cross(h).multiplyScalar(edge*.13);
  const axes=[u.toArray(),v.toArray(),signed.clone().multiplyScalar(edge*.052).toArray()];
  const delta=measure&&g.morphAttributes.position[mesh.morphTargetDictionary[measure]];
  const score=delta?ids.reduce((s,j,l)=>s+bary[l]*new T.Vector3().fromBufferAttribute(delta,j).lengthSq(),0):area;
  pick.push({score,ids,bary,entry:{mesh,triangle:i/3,center:center.toArray(),axes,normal:signed.toArray(),opacity:.93,region:measure?1:0}});
 }
 return pick.sort((a,b)=>b.score-a.score).slice(0,n);
}
const at=(a,i)=>new T.Vector3().fromArray(a,3*i);
const distance=(before,after,i)=>at(before,i).distanceTo(at(after,i));
function moved(binding,before,begin,end){
 const good=[];
 for(let i=begin;i<end;i++)if(binding.status[i]===F.active)good.push(distance(before,binding.positions,i));
 return {active:good.length,max:Math.max(0,...good)};
}
function expected(sample){
 const {mesh}=sample.entry,result=new T.Vector3(),p=new T.Vector3();
 sample.ids.forEach((id,i)=>result.addScaledVector(mesh.getVertexPosition(id,p),sample.bary[i]));
 return result.applyMatrix4(mesh.matrixWorld);
}

test('Alan procedural 65/52 rig separates tested left/right lid, jaw, and arm figure during live pose',()=>{
 const rig=buildIdentityAvatar(T,{style:'chibi',profile:{face:{smile:.11}}},{quality:'low'});
 assert.equal(rig.stats.bones,65);assert.equal(rig.stats.morphs,52);
 const layers=[
  ['Identity_LidUpperLeft','eyeBlinkLeft'],['Identity_LidUpperRight','eyeBlinkRight'],
  ['Identity_LowerLip','jawOpen'],['RightArmSkin',null],
 ].map(([name,control])=>candidates(rig.root.getObjectByName(name),20,control));
 assert.deepEqual(layers.map(x=>x.length),[20,20,20,20]);
 const samples=layers.flat(),binding=createMeasuredGaussianBinding(rig.root,samples.map(x=>x.entry));
 assert.equal(binding.stats.active,80);
 const base=binding.positions.slice();
 rig.setExpression({eyeBlinkLeft:.8});
 binding.update();
 const left=moved(binding,base,0,20),right=moved(binding,base,20,40),lips=moved(binding,base,40,60);
 const blinkFailures={...binding.stats.invalid};
 assert.equal(left.active,19);assert.ok(left.max>.0003&&left.max<.12);
 assert.equal(blinkFailures.excessiveDistortion,1);
 assert.equal(right.active,20);assert.ok(right.max<1e-7);
 assert.equal(lips.active,20);assert.ok(lips.max<1e-7);
 rig.setExpression({jawOpen:.72});
 binding.update();
 const mouth=moved(binding,base,40,60);
 assert.ok(mouth.active>=12&&mouth.max>.001&&mouth.max<.12);
 const mixer=new T.AnimationMixer(rig.root),wave=rig.actions.find(x=>x.name==='wave');
 mixer.clipAction(wave).play();mixer.update(.55);
 rig.root.position.set(.2,-.3,.05);rig.root.rotation.y=.32;
 binding.update();
 const valid=Array.from(binding.status,(_,i)=>i).filter(i=>binding.status[i]===F.active);
 assert.ok(valid.length>=72);
 for(const i of valid)assert.ok(expected(samples[i]).distanceTo(at(binding.positions,i))<2e-7, 'expected actual posed triangle interpolation');
 const angleTransfer=Math.max(...layers[3].map((_,i)=>at(base,60+i).applyMatrix4(rig.root.matrixWorld).distanceTo(at(binding.positions,60+i))));
 assert.ok(angleTransfer>.01);
 assert.equal(rig.stats.bones,65);assert.equal(rig.stats.morphs,52);
 console.log(JSON.stringify({anchors:samples.length,posedActive:binding.stats.active,leftBlink:left,untouchedRight:right,blinkFailures,
  jaw:mouth,rightArmWaveAfterSubtractingRootMotion:angleTransfer,units:'world coordinates of normalized procedural rig'}));
 binding.dispose();
});
