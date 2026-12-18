import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {createPresenter} from '../src/presenter.js';
import {v11Poses,v11Actions,v11ActingScene,mergeV11Acting} from '../src/v11-acting.mjs';
import {v11PerformanceAt,prepareV11Layers} from '../src/v11-performance.mjs';
import {ARKIT_CHANNELS,VISEME_CHANNELS,V9_ORAL_CORRECTIVES,driveFaceChannels,v11GazeAxes} from '../src/face-channels.mjs';
import {facePresets,expressionSupport} from '../src/face-expressions.mjs';
import {faceSegmentWeight} from '../src/face-pro-segments.mjs';
import {motionLibraryIR} from '../src/motion-library-take.mjs';
import {sampleTake,phaseAnchor} from '../src/motion-controller.mjs';
import {validateScene} from '../src/scene-ir.mjs';

test('V11 acting compiles to native editable SceneIR; only joint/curve data counts as unique',()=>{
 assert.equal(v11Poses.length,60);
 assert.equal(v11Actions.length,30);
 const seen=new Set();
 for(const [kind,rows] of [['pose',v11Poses],['action',v11Actions]]){
  for(const {id} of rows)for(const duration of [1,3.2,4,7.9,30]){
   const scene=v11ActingScene({[kind]:id,duration});
   assert.deepEqual(validateScene(JSON.parse(JSON.stringify(scene))),scene);
   if(duration===4){
    const {take,boneTracks,handTracks}=scene.presenter;
    const key=JSON.stringify([take,boneTracks,handTracks]);
    assert.ok(!seen.has(key),id);seen.add(key);
   }
  }
 }
 assert.equal(seen.size,90);
 assert.throws(()=>v11ActingScene({}));
 assert.throws(()=>v11ActingScene({pose:'present',action:'explain'}));
 assert.throws(()=>v11ActingScene({action:'__proto__'}));
});

test('V11 motion replacement preserves user target, keyed narration and camera; clamped to source duration',()=>{
 const ir=v11ActingScene({action:'explain',duration:1});
 ir.duration=3.87;
 const p=ir.presenter;
 p.take[0].position=[.4,0,-.2];p.take[0].yaw=.6;
 p.targets={RightHand:p.target};
 p.face={blink:false,speech:[{time:0,value:.8}],visemes:[{time:0,value:[1,0,0,0,0,0]}],
  clips:[{id:'original',preset:'happy',duration:1,start:.3,entry:.1,exit:.1,intensity:.5,group:'all'}]};
 p.boneTracks.push({bone:'Neck',keys:[{time:0,value:[.1,0,0]}]});
 const safe=structuredClone(ir),out=mergeV11Acting(ir,{action:'walk'});
 assert.deepEqual(ir,safe);
 assert.deepEqual(out.camera,ir.camera);
 assert.deepEqual(out.presenter.face,p.face);
 assert.deepEqual(out.presenter.targets,p.targets);
 assert.deepEqual(out.presenter.take[0].position,p.take[0].position);
 assert.ok(Math.abs(out.presenter.take[0].yaw-.6)<1e-8);
 assert.equal(out.presenter.take.at(-1).time,3.87);
 assert.deepEqual(out.presenter.boneTracks.find(tr=>tr.bone==='Neck'),p.boneTracks.at(-1));
 const next=mergeV11Acting(out,{pose:'present'});
 assert.equal(next.presenter.handTracks?.Right,undefined);
 assert.deepEqual(next.presenter.face,p.face);
});

test('V11 expression timing advances the brow before the jaw without bleeding corrections into spoken contact',()=>{
 const caps={reconstructedV9:true,reconstructedV10:true,reconstructedV11:true,arkitChannels:ARKIT_CHANNELS,
  boundChannels:[...ARKIT_CHANNELS,...VISEME_CHANNELS,...V9_ORAL_CORRECTIVES]};
 const rig={capabilities:caps,bound:new Set(caps.boundChannels),bindings:caps.boundChannels.map(channel=>({weights:[0],i:0,channel}))};
 const item={id:'x',preset:'laugh',start:.3,duration:2,entry:.4,exit:.3,intensity:1,group:'all'};
 const face={clips:[item],blink:true,performanceSeed:81};
 const parts=prepareV11Layers(item,expressionSupport(caps,'laugh').weights);
 assert.equal(parts.length,3);
 const at=t=>parts.map(({item,keys})=>({strength:faceSegmentWeight(item,t),weights:keys}));
 assert.ok(at(.5)[0].strength>at(.5)[2].strength);
 for(const time of [0,.3,2.3,4])assert.ok(at(time).every(l=>!l.strength));
 const expected=v11PerformanceAt(.95,face);v11PerformanceAt(2.28,face);
 assert.deepEqual(v11PerformanceAt(.95,face),expected);
 assert.deepEqual(v11PerformanceAt(.95,{...face,clips:[{...item,group:'mouth'}]}),v11PerformanceAt(.95,{...face,clips:[]}));
 const full=driveFaceChannels(rig,{layers:at(1)}).applied;
 // An active V11 laugh seals BOTH eyes with a lifted squint arc, not a
 // downward blink. Natural blink closure must still win over this shape.
 assert.ok(full.cheekSquintLeft>.7&&full.jawOpen>0&&full.mouthV9Grin>0);
 const closed=driveFaceChannels(rig,{layers:at(1),blink:.85}).applied;
 for(const side of ['Left','Right']){
  const blink='eyeBlink'+side,squint='eyeSquint'+side;
  assert.equal(full[blink]+full[squint],1);
  assert.ok(full[squint]>.8&&full[blink]>.1);
  assert.equal(closed[blink],.85);
  assert.equal(closed[blink]+closed[squint],1);
 }
 const gesture=expressionSupport(caps,'wink').weights;
 const wink=driveFaceChannels(rig,{layers:[{strength:1,weights:gesture}]}).applied;
 assert.equal(wink.eyeBlinkLeft+wink.eyeSquintLeft,1);
 assert.ok(wink.eyeSquintLeft>.5&&wink.eyeWideRight>.35);
 assert.equal(wink.eyeBlinkRight,0);
 const smile=expressionSupport(caps,'smile').weights;
 assert.ok(smile.browOuterUpLeft>.3&&smile.browInnerUp>.2);
 const voiced=driveFaceChannels(rig,{layers:at(1),visemes:[0,0,0,0,1,0],explicit:{browInnerUp:.17}}).applied;
 assert.equal(voiced.jawOpen,0);assert.equal(voiced.viseme_mbp,1);assert.equal(voiced.mouthV9Grin,0);
 assert.equal(voiced.browInnerUp,.17);assert.equal(voiced.cheekSquintLeft,full.cheekSquintLeft);
 const set=new Set();
 for(const {id} of facePresets){
  const weights=expressionSupport(caps,id).weights;
  const applied=driveFaceChannels(rig,{layers:[{strength:1,weights}]}).applied;
  assert.ok(Object.values(applied).every(v=>v>=0&&v<=1));set.add(JSON.stringify(applied));
 }
 assert.equal(set.size,12);
});

test('V11 pivot meets both shoe anchors at the cut; the legacy turn remains a free-running score',()=>{
 const delta=(a,b)=>Math.atan2(Math.sin(b-a),Math.cos(b-a));
 const old=motionLibraryIR({action:'turn',duration:4,speed:1,loop:true}).presenter.take;
 assert.ok(Math.abs(old.at(-1).yaw-78.75*Math.PI/180)<1e-8);
 const once=v11ActingScene({action:'pivot',duration:4,loop:false}).presenter.take;
 assert.deepEqual(once.map(f=>f.yaw),motionLibraryIR({action:'turn',duration:4,loop:false}).presenter.take.map(f=>f.yaw));
 for(const [duration,speed,count] of [[3.1,1,1],[3.2,1,1],[3.3,1,1],[4,1,1],[4,1.75,2],[7.9,1,2],[30,2,18],[4,.5,0],[1,.25,0]]){
  const take=v11ActingScene({action:'pivot',duration,speed}).presenter.take;
  const at=t=>sampleTake(take,t);
  const frames=[0,1/120,duration/2,duration-1/120,duration];
  const expected=frames.map(at);
  for(let j=frames.length-1;j>=0;j--)assert.deepEqual(at(frames[j]),expected[j]);
  assert.equal(at(duration).yaw,at(0).yaw);
  assert.ok(Number.isInteger(at(duration).phase));
  for(const offset of [0,.5]){
   const initial=phaseAnchor(take,0,offset),last=phaseAnchor(take,duration,offset);
   assert.deepEqual(initial.position,last.position);
   assert.equal(last.yaw,initial.yaw);
  }
  let total=0,peak=0;
  for(let i=1;i<=duration*120;i++){
   const step=delta(at((i-1)/120).yaw,at(i/120).yaw);
   if(count)assert.ok(step>=-1e-9,'full loop reverses at '+i/120);
   peak=Math.max(peak,Math.abs(step));total+=step;
  }
  assert.ok(peak>0&&peak<.06,'angular discontinuity: '+peak);
  assert.ok(Math.abs(total-2*Math.PI*count)<1e-8);
  assert.ok(Math.abs(delta(at(duration-1/120).yaw,at(1/120).yaw))<.06);
 }
});

// Use the actual repository bind matrices, skeleton and all skin weights.
// Only strip image references in memory; the CPU check is not a render.
test('V11 templates drive the 65-joint production rig; compare real poses and deterministic contact',async t=>{
 const bytes=readFileSync(new URL('../public/models/Alan_textured.glb',import.meta.url));
 const n=bytes.readUInt32LE(12),doc=JSON.parse(bytes.subarray(20,20+n));
 delete doc.images;delete doc.textures;delete doc.materials;
 for(const mesh of doc.meshes)for(const prim of mesh.primitives)delete prim.material;
 const json=Buffer.from(JSON.stringify(doc));assert.ok(json.length<=n);
 bytes.fill(32,20,20+n);json.copy(bytes,20);
 const asset=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),'');
 const actor=createPresenter(asset);t.after(()=>actor.dispose());
 const poses=new Set();
 for(const [kind,rows] of [['pose',v11Poses],['action',v11Actions]]){
  for(const {id} of rows){
   const scene=v11ActingScene({[kind]:id});
   const p=scene.presenter,at=t=>actor.pose(p,t,scene.objects.find(o=>o.id===p.target).position);
   const a=at(1.7),b=at(.8);
   assert.deepEqual(at(1.7).bones,a.bones,id);
   assert.ok(a.bones.every(b=>b.position.every(Number.isFinite)));
   assert.ok(a.bones.length>=65);
   for(const side of ['Left','Right']){
    const hand=a.handPose[side];
    assert.ok(Number.isFinite(hand.wristAngle)&&Number.isFinite(hand.elbowBend));
    assert.equal(Object.keys(hand.fingerCurl).length,5);
   }
   if(kind==='pose')poses.add(JSON.stringify(a.bones.map(b=>b.position.map(v=>+v.toFixed(5)))));
   else assert.notDeepEqual(a.bones,b.bones,id);
   if(id==='pivot'){
    const toe=(pose,side)=>pose.bones.find(b=>b.name===side+'ToeBase').position;
    const start=at(0),end=at(4);
    for(const side of ['Left','Right']){
     const a=toe(start,side),b=toe(end,side);
     assert.ok(Math.hypot(...a.map((v,i)=>v-b[i]))<1e-5,'toe at loop cut: '+side);
    }
    let peakSlip=0,peakToe=0,samples=0,last=null;
    for(let i=0;i<241;i++){
     const current=at(i/60);
     for(const [side,foot] of Object.entries(current.footSlip)){
      if(foot.slipSpeed!=null){
       samples++;peakSlip=Math.max(peakSlip,foot.slipSpeed);
       const a=toe(current,side),b=toe(last,side);
       peakToe=Math.max(peakToe,Math.hypot(a[0]-b[0],a[2]-b[2])*60);
      }
     }
     last=current;
    }
    t.diagnostic('pivot: '+samples+' locked samples, peak ankle slip '+peakSlip+', toe '+peakToe+' world units/s');
    assert.ok(peakToe<.001,'toe slip: '+peakToe);
    assert.ok(samples>120);
    assert.ok(peakSlip<.08,'pivot locked slip: '+peakSlip);
   }
  }
 }
 assert.equal(poses.size,60);
});

test('V11 physical gaze owns only proven primitive axes, with explicit zeros authoritative',()=>{
 const weights=[0,0,0,0],other=[0,0];
 const axes=['eyeLookInLeft','eyeLookOutLeft','eyeLookUpLeft','eyeLookDownLeft'];
 const rig={capabilities:{reconstructedV11:true,arkitChannels:axes},bound:new Set(axes),
  bindings:axes.map((channel,i)=>({channel,i,weights:i<2?weights:other}))};
 const mesh={morphTargetInfluences:weights};
 assert.equal(v11GazeAxes(rig,mesh),1);
 assert.equal(v11GazeAxes(rig,{morphTargetInfluences:other}),2);
 assert.equal(v11GazeAxes(rig,{morphTargetInfluences:[]}),0);
 rig.bindings.forEach(item=>item.weights=weights);
 assert.equal(v11GazeAxes(rig,mesh),3);
 const controls={eyeLookInLeft:.55,eyeLookUpLeft:.8};
 const a=driveFaceChannels(rig,{lookX:.7,lookY:-.9,controls}).applied;
 assert.equal(a.eyeLookInLeft,.55);assert.equal(a.eyeLookOutLeft,0);
 assert.equal(a.eyeLookDownLeft,0);assert.equal(a.eyeLookUpLeft,.8);
 const explicit=Object.freeze({eyeLookInLeft:0,eyeLookDownLeft:.6});
 const b=driveFaceChannels(rig,{lookX:.7,lookY:-.9,controls,explicit}).applied;
 assert.equal(b.eyeLookInLeft,0);assert.equal(b.eyeLookOutLeft,0);
 assert.equal(b.eyeLookUpLeft,0);assert.equal(b.eyeLookDownLeft,.6);
 rig.capabilities.reconstructedV11=false;
 assert.equal(v11GazeAxes(rig,mesh),0);
 assert.equal(driveFaceChannels(rig,{lookX:.7,controls,explicit}).applied.eyeLookOutLeft,.7);
});

test('V11 tongue has an exclusive oral budget; speech and lip seals win without modifying capture',()=>{
 const keys=[...ARKIT_CHANNELS,...VISEME_CHANNELS,...V9_ORAL_CORRECTIVES];
 const rig={capabilities:{reconstructedV11:true,arkitChannels:ARKIT_CHANNELS},
  bound:new Set(keys),bindings:keys.map(channel=>({channel,i:0,weights:[0]}))};
 const explicit=Object.freeze({tongueOut:1,eyeWideLeft:.54,jawOpen:.8,mouthUpperUpLeft:.8,jawForward:.6});
 const at=(input={})=>driveFaceChannels(rig,{explicit,...input}).applied;
 const silent=at();
 assert.equal(silent.tongueOut,1);
 assert.equal(silent.jawOpen,0);assert.equal(silent.jawForward,0);assert.equal(silent.mouthUpperUpLeft,0);
 const seal=at({controls:{mouthClose:1}});
 assert.equal(seal.tongueOut,0);assert.equal(seal.jawOpen,0);
 const press=at({controls:{mouthPressLeft:1,mouthPressRight:1}});
 assert.equal(press.tongueOut,0);assert.equal(press.jawOpen,0);
 for(const visemes of [[0,0,0,0,1,0],[1,0,0,0,0,0],[0,0,0,0,0,0]]){
  const spoken=at({visemes});
  assert.equal(spoken.tongueOut,0);assert.equal(spoken.eyeWideLeft,.54);
  if(visemes[4]){
   assert.equal(spoken.viseme_mbp,1);assert.equal(spoken.jawOpen,0);assert.equal(spoken.mouthUpperUpLeft,0);
  }
 }
 assert.equal(at({speech:.25}).tongueOut,0);
 assert.equal(at({controls:{viseme_mbp:1}}).tongueOut,0);
 rig.capabilities.reconstructedV11=false;
 assert.equal(at({speech:.25}).tongueOut,1);
});
