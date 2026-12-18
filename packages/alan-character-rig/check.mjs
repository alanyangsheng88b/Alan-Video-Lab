// Invoked by the opt-in SDK check with the owner's approved actor. This file
// neither fetches nor admits alternate assets. All assertions read real bones
// or skinned vertex positions, not the drag-handle transforms.
import assert from 'node:assert/strict';
import {Box3,Quaternion,Vector3} from 'three';
import {createTimeline,insertKey,addClip} from '../alan-character-timeline/index.mjs';

export async function checkRig(a) {
  const start=a.getState(),point=name=>a.root.worldToLocal(a.bones.get(name).getWorldPosition(new Vector3()));
  const distance=(name,position)=>point(name).distanceTo(new Vector3(...position));
  const lengths=(u,m,e)=>[point(u).distanceTo(point(m)),point(m).distanceTo(point(e))];
  const bend=(u,m,e)=>point(m).sub(point(u)).angleTo(point(e).sub(point(m)));
  const chains=[['LeftArm','LeftForeArm','LeftHand'],['RightUpLeg','RightLeg','RightFoot']];
  const tree=a.getRig().joints;
  assert.equal(tree.length,65);
  assert.equal(tree.filter(b=>b.parent==null).length,1);
  assert.equal(tree.find(b=>b.name==='LeftHand').parent,'LeftForeArm');
  assert.equal(tree.find(b=>b.name==='RightHandPinky4').parent,'RightHandPinky3');
  const info=()=>a.getRig().constraints;
  const report={};
  for(const quality of ['medium','low','closeup','v112']){
    await a.restoreState({quality});
    const initial=chains.map(chain=>lengths(...chain));
    const left=[.18,.49,.07];
    a.setTarget('LeftHand',left);
    a.setPole('LeftHand',[.42,.47,-.1]);
    const before=point('LeftForeArm');
    a.setPole('LeftHand',[.16,.33,.1]);
    const sweep=before.distanceTo(point('LeftForeArm'));
    const residual=distance('LeftHand',left);
    assert.ok(sweep>.025&&residual<.0001,quality+' elbow pin '+sweep+' '+residual);
    a.setTarget('RightFoot',[-.065,.10,-.06]);
    const knee=point('RightLeg');
    a.setPole('RightFoot',[-.26,.23,.17]);
    const kneeSweep=knee.distanceTo(point('RightLeg'));
    assert.ok(kneeSweep>.012&&info().RightFoot.error<.0001,quality+' knee pole '+kneeSweep);
    const prop=JSON.stringify(a.getState());
    a.setPosition(4,-2,7);a.setRotation(.25,.2,-.1);
    assert.ok(distance('LeftHand',left)<.0001);
    const local=new Vector3(.002,0,0).applyQuaternion(a.root.getWorldQuaternion(new Quaternion()).invert()
      .multiply(a.bones.get('LeftHand').getWorldQuaternion(new Quaternion())));
    a.translateJoint('LeftHand',[.002,0,0],'local');
    assert.ok(point('LeftHand').sub(new Vector3(...left)).distanceTo(local)<.0001);
    assert.throws(()=>a.translateJoint('Spine',[.1,0,0]));
    await a.restoreState(JSON.parse(prop));
    a.setTarget('LeftHand',[1.8,1,.2]);
    const unreachable=info().LeftHand;
    assert.ok(!unreachable.reachable&&unreachable.limited&&unreachable.error>1);
    a.setTarget('RightFoot',[-.064,-.25,-.06]);
    const floor=info().RightFoot;
    assert.ok(floor.grounded&&floor.limited&&floor.actual[1]>=floor.floor-.0001);
    const elongation=Math.max(...chains.flatMap((c,i)=>lengths(...c).map((n,j)=>Math.abs(n-initial[i][j]))));
    assert.ok(elongation<.0001,quality+' bone length drift '+elongation);
    await a.restoreState(JSON.parse(prop));
    a.setGrip('Left',1);
    const tip=point('LeftHandIndex4'),other=point('RightHandIndex4');
    a.setGrip('Left',0,'Index');
    assert.ok(a.getGrip('Left','Index')<.001&&a.getGrip('Left','Pinky')>.999);
    assert.ok(point('LeftHandIndex4').distanceTo(tip)>.01);
    assert.ok(point('RightHandIndex4').distanceTo(other)<1e-6);
    a.mirrorPose();
    assert.deepEqual(a.getState().targets.RightArmPole,[-.16,.33,.1]);
    assert.ok(distance('RightHand',[-.18,.49,.07])<.0001);
    a.resetPose('T');
    const heightError=Math.max(...['Left','Right'].map(side=>Math.abs(point(side+'Arm').y-point(side+'Hand').y)));
    assert.ok(heightError<.001);
    a.resetPose('A');
    for(const side of ['Left','Right']){
      const direction=point(side+'Hand').sub(point(side+'Arm')).normalize();
      assert.ok(Math.abs(direction.y+Math.sin(38*Math.PI/180))<.01);
    }
    a.resetPose('default');
    assert.equal(a.getState().pose,'present');
    assert.deepEqual(a.getState().bones,{});
    assert.deepEqual(a.getState().targets,{});
    report[quality]={sweep,residual,kneeSweep,elongation,heightError};
  }
  await a.restoreState({pose:'attention'});
  const head=a.bones.get('Head'),prior=head.quaternion.clone();
  a.lookAt(point('Head').add(new Vector3(0,0,1)).toArray());
  assert.ok(head.quaternion.angleTo(prior)<.08,'head must face forward at a centered target');
  let timeline=createTimeline();
  for(const lane of ['hands','body','gaze']) timeline=insertKey(timeline,lane,0,{});
  await a.restoreState({timeline,time:1});
  a.setTarget('LeftHand',[.18,.49,.07]);a.setPole('LeftHand',[.42,.47,-.1]);
  a.setGrip('Right',.7);
  assert.equal(a.getState().timeline.tracks.hands.length,2);
  assert.equal(a.getState().timeline.tracks.body.length,1);
  const saved=JSON.stringify(a.getState()),elbow=point('LeftForeArm');
  a.seek(.2);a.seek(1);
  assert.ok(elbow.distanceTo(point('LeftForeArm'))<1e-6);
  await a.restoreState(JSON.parse(saved));
  assert.ok(Math.abs(a.getGrip('Right')-.7)<.001);
  a.setTarget('LeftHand',null);
  assert.equal(a.getFrame().targets.LeftArmPole,undefined);
  a.resetPose('T');
  assert.ok(Math.abs(point('LeftArm').y-point('LeftHand').y)<.001);
  await a.restoreState({});
  let mix=insertKey(createTimeline(),'body',0,{pose:'present'});
  mix=insertKey(mix,'body',2,{pose:'welcome'});
  for(const sequence of [mix,addClip(mix,{motion:'walk',start:0,duration:3})]){
    await a.restoreState({timeline:sequence,time:1});
    a.resetPose('T');
    assert.ok(Math.abs(point('LeftArm').y-point('LeftHand').y)<.001,'T at a crossfade');
  }
  await a.restoreState({});
  // Exercise the actual weighted sole, not just the ankle marker.
  const minima=[];
  for(const rotation of [[.7,0,.4],[.25,.4,.4],[-.6,0,-.7]]){
    a.setBone('LeftFoot',rotation);
    const min=new Box3().setFromObject(a.root,true).min.y;
    minima.push(min);
    assert.ok(min>=-.0005,'skinned shoe below ground: '+min);
  }
  for(const z of [-2,2]){
    await a.restoreState({});
    a.setBone('LeftLeg',[0,0,z]);
    assert.ok(bend('LeftUpLeg','LeftLeg','LeftFoot')<2.451);
    const mid=point('LeftLeg'),end=point('LeftFoot'),upper=point('LeftUpLeg');
    assert.ok(mid.sub(upper).cross(end.sub(upper)).x>-.00005,'knee must not bend backward');
  }
  await a.restoreState(start);
  console.log('Private character rig (CPU, model metres)',{report,minima});
}
