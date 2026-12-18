import test from 'node:test';
import assert from 'node:assert/strict';
import {faceSegmentWeight,validateFaceSegments} from '../src/face-pro-segments.mjs';
import {createFaceProCommands,addMarkedExpression} from '../src/face-pro-commands.mjs';
import {motionLibraryIR} from '../src/motion-library-take.mjs';
import {driveFaceChannels,bindFaceChannels} from '../src/face-channels.mjs';
import {planEdits} from '../src/edit-operations.mjs';

const smile=['mouthSmileLeft','mouthSmileRight','eyeBlinkLeft','eyeBlinkRight'];
const caps={arkitChannels:smile,boundChannels:smile,arkitCount:4,visemeCount:6};
const args={preset:'smile',intensity:.8,duration:2,entry:.3,exit:.3};
const part=ir=>({id:'alice',kind:'scene',scene:'generated',track:7,start:3,duration:4,offset:0,ir});
const scene=()=>{
 const ir=motionLibraryIR({action:'explain',duration:4});
 ir.presenter.face.speech=[{time:0,value:.7},{time:4,value:1}];
 ir.presenter.face.visemes=[{time:0,value:[0,0,0,0,1,0]},{time:4,value:[1,0,0,0,0,0]}];
 return ir;
};
test('timeboxed smooth fades and multiple tracks keep deterministic bounds',()=>{
 const a=validateFaceSegments([{id:'x',preset:'smile',start:1,duration:2,intensity:.8,entry:.5,exit:.5,group:'all'}],4)[0];
 assert.deepEqual([.99,1,1.25,1.5,2.5,2.75,3].map(t=>faceSegmentWeight(a,t)),[0,0,.4,.8,.8,.4,0]);
 for(const diff of [{duration:NaN},{group:'html'},{id:'a/b'},{entry:1.6},{start:3},{preset:'constructor'}])assert.throws(()=>validateFaceSegments([{...a,...diff}],4));
 assert.throws(()=>validateFaceSegments([a,a],4),/重复/);
});
test('one shared editor action validates stale or locked routes, preserves voice and undo/redo',()=>{
 const actor=part(scene()),prev=actor.ir,s={caps,actor,clips:[actor],frame:120,fps:30,epoch:0,project:1,locked:new Set(),muted:new Set()};let count=0,next;
 const api=createFaceProCommands({read:()=>s,id:()=>String(++count),commit:(a,ir)=>{a.ir=next=ir;s.epoch++},
  shift:op=>{actor.ir=op==='undo'?prev:next;s.epoch++}});
 const prepare=()=>api.plan({revision:api.describe().revision,op:'insert',clipId:'alice',settings:args});
 const stale=prepare();s.frame++;assert.throws(()=>api.apply(stale.token),/过期/);
 s.frame--;s.locked.add(7);assert.throws(prepare,/解锁/);s.locked.clear();
 const {token}=prepare();assert.equal(actor.ir,prev);
 const done=api.apply(token),face=actor.ir.presenter.face;
 assert.equal(face.clips[0].start,1);assert.equal(face.clips[0].duration,2);
 assert.deepEqual(face.speech,prev.presenter.face.speech);assert.deepEqual(face.visemes,prev.presenter.face.visemes);
 const rev=api.undo(done.revision);assert.equal(actor.ir,prev);api.redo(rev);assert.equal(actor.ir,next);
 const moved=api.plan({revision:api.describe().revision,op:'edit',clipId:'alice',segmentId:done.segmentId,start:4.5,duration:1});
 api.apply(moved.token);assert.equal(actor.ir.presenter.face.clips[0].start,1.5);assert.equal(actor.ir.presenter.face.clips[0].duration,1);
});
test('an annotated face pose writes only to the selected actor and exact frame range',()=>{
 const actor=part(scene()),p={clipId:actor.id,objectId:'@presenter',frame:120,startFrame:119,endFrame:124,fps:30};
 const {parts,diff}=planEdits(actor,p,[{op:'face.expression',clipId:actor.id,objectId:'@presenter',value:{preset:'smile',group:'mouth',intensity:.8}}],caps,()=>('x'));
 const x=parts[0].ir.presenter.face.clips[0];
 assert.equal(x.group,'mouth');assert.equal(x.start,119/30-3);
 assert.ok(Math.abs(x.duration-.2)<1e-10);assert.ok(faceSegmentWeight(x,120/30-3)>0);
 assert.equal(faceSegmentWeight(x,125/30-3),0);
 assert.deepEqual(parts[0].ir.presenter.face.visemes,actor.ir.presenter.face.visemes);
 assert.equal(diff[0].op,'face.expression');assert.throws(()=>planEdits(actor,p,[{op:'face.expression',value:{preset:'smile',group:'eyes',intensity:.7}}],caps,()=>('x')),/真实/);
});
test('expressions keep captured columns and Chinese viseme closure intact',()=>{
 const names=['mouthSmileLeft','mouthSmileRight','jawOpen','mouthUpperUpLeft','eyeBlinkLeft','viseme_aa','viseme_mbp'];
 const attr=(x)=>({count:1,getX:()=>x,getY:()=>0,getZ:()=>0});
 const geometry={attributes:{position:attr(0)},morphTargetsRelative:true,morphAttributes:{position:names.map(()=>attr(.02))}};
 const mesh={geometry,morphTargetDictionary:Object.fromEntries(names.map((n,i)=>[n,i])),morphTargetInfluences:names.map(()=>0)};
 const rig=bindFaceChannels([mesh]),base={visemes:[0,0,0,0,.9,0],explicit:{eyeBlinkLeft:.54}};
 const a=driveFaceChannels(rig,base);
 const b=driveFaceChannels(rig,{...base,layers:[{strength:1,weights:{mouthSmileLeft:.7,jawOpen:.6,mouthUpperUpLeft:.4,eyeBlinkLeft:1}}]});
 assert.equal(b.applied.viseme_mbp,a.applied.viseme_mbp);assert.equal(b.applied.jawOpen,a.applied.jawOpen);
 assert.equal(b.applied.mouthUpperUpLeft,a.applied.mouthUpperUpLeft);assert.equal(b.applied.eyeBlinkLeft,a.applied.eyeBlinkLeft);
 assert.ok(b.applied.mouthSmileLeft>a.applied.mouthSmileLeft);
 const closed=driveFaceChannels(rig,{...base,visemes:[0,0,0,0,1,0],controls:{mouthUpperUpLeft:.9}});
 assert.equal(closed.applied.mouthUpperUpLeft,0);
 const unvoiced=driveFaceChannels(rig,{controls:{mouthUpperUpLeft:.9}});
 assert.equal(unvoiced.applied.mouthUpperUpLeft,.9);
});
