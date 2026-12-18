/**
 * Alan v1.1 controls. The actual hierarchy is read from Three's cloned GLB,
 * never reconstructed from marker positions. Public coordinates are relative
 * to the one-metre actor root; the presenter solves on its native 2.8 stage.
 */
import {Euler, Quaternion, Vector3} from 'three';
import {partitionAlanWardrobe} from '../../src/alan-wardrobe.mjs';
import {JOINTS} from '../alan-character-core/catalog.mjs';

const vec = xyz => new Vector3().fromArray(xyz);
const world = node => node.getWorldPosition(new Vector3());
const orientation = node => node.getWorldQuaternion(new Quaternion());
const xyzEuler = q => new Euler().setFromQuaternion(q.normalize(),'XYZ').toArray().slice(0,3);
const rotation = v => new Quaternion().setFromEuler(new Euler(...v,'XYZ'));
const clamp = (n,min,max) => Math.min(max,Math.max(min,n));
const valid = xyz => Array.isArray(xyz) && xyz.length===3 && Array.from(xyz).every(Number.isFinite);
const deg = n => n*Math.PI/180;
const pairs = {
  LeftHand:'LeftArmPole',RightHand:'RightArmPole',
  LeftFoot:'LeftLegPole',RightFoot:'RightLegPole'
};
const elbows = {LeftForeArm:'LeftHand',RightForeArm:'RightHand',LeftLeg:'LeftFoot',RightLeg:'RightFoot'};
const limbs = Object.keys(pairs);
const sides = ['Left','Right'];
const isFoot = name => name.endsWith('Foot');
const sideOf = name => name.startsWith('Left') ? 'Left' : 'Right';
const middleOf = name => sideOf(name)+(isFoot(name) ? 'Leg' : 'ForeArm');
const startOf = name => sideOf(name)+(isFoot(name) ? 'UpLeg' : 'Arm');
const opposite = name => name.replace(/^(Left|Right)/,s=>s==='Left'?'Right':'Left');

// Rotation bounds are *incremental*, in each actual Mixamo joint frame, not
// anatomical world XYZ. Absolute preset rotations / mirrored poses are computed
// via bind transforms rather than clipping the Euler representation at a pole.
export function rotationLimits(name) {
  if(!JOINTS.includes(name))throw TypeError('Alan: 未知骨骼 '+name);
  const joint=name.replace(/^(Left|Right)/,'');
  let degrees;
  if(/(_End|4)$/.test(joint)) degrees=[0,0,0]; // tip markers have no movable child
  else if(/^Hand(Thumb|Index|Middle|Pinky|Ring)/.test(joint)) degrees=joint.startsWith('HandThumb')?[62,42,72]:[53,35,85];
  else degrees=({
    Hips:[45,90,45], Spine:[30,35,28], Spine1:[30,35,28], Spine2:[42,55,35],
    Head:[46,70,50], Neck:[32,43,26], Shoulder:[50,46,48], Arm:[126,100,115],
    ForeArm:[95,95,122], Hand:[78,60,72], UpLeg:[85,55,105], Leg:[28,24,112],
    Foot:[42,48,47], ToeBase:[38,22,38]
  })[joint];
  return degrees.map(n=>[n ? -deg(n) : 0,deg(n)]);
}

export function clampRotation(name,xyz) {
  if(!valid(xyz))throw TypeError('Alan: 关节旋转需要三个有限弧度值');
  const bounds=rotationLimits(name);
  return xyz.map((value,i)=>clamp(value,...bounds[i]));
}
export function poleFor(name) {
  if(!Object.hasOwn(pairs,name))throw TypeError('Alan: 请选择手腕或脚踝');
  return pairs[name];
}
export function mirrorTargets(targets) {
  return Object.fromEntries(Object.entries(targets).map(([key,[x,y,z]])=>[opposite(key),[-x||0,y,z]]));
}

/**
 * The projected pole is singular on the shoulder-wrist or hip-ankle line.
 * Near that line blend toward the reference bending plane (no frame history:
 * scrubbing / export match). A pole behind the reference is eased back into a
 * bounded cone, preventing the knee from inverting or the elbow snapping 180°.
 */
export function safePole(start,end,reference,desired,leg) {
  const axis=end.clone().sub(start);
  if(axis.lengthSq()<1e-12)return {position:reference.clone(),limited:true};
  axis.normalize();
  const project=v=>v.addScaledVector(axis,-v.dot(axis));
  const ref=project(reference.clone().sub(start));
  if(ref.lengthSq()<1e-9)ref.copy(project(Math.abs(axis.z)<.9 ? new Vector3(0,0,1) : new Vector3(0,-1,0)));
  const radius=clamp(ref.length(),.045,.25);
  ref.normalize();
  const planar=project(desired.clone().sub(start)),length=planar.length();
  const unit=planar.clone().normalize();
  const angle=Math.atan2(ref.clone().cross(unit).dot(axis),clamp(ref.dot(unit),-1,1));
  const max=deg(leg?72:115);
  const fade=value=>{const t=clamp(value,0,1);return t*t*(3-2*t)};
  // Both sides of the antipode must converge on the same result.
  const influence=fade(length/.018)*fade((Math.PI-Math.abs(angle))/deg(23));
  const used=clamp(angle,-max,max)*influence;
  const along=reference.clone().sub(start).dot(axis);
  const position=start.clone().addScaledVector(axis,along).addScaledVector(ref.applyAxisAngle(axis,used),radius);
  return {position,limited:influence<.99999||Math.abs(angle)>max};
}

export function createRigEditor(rig,bones,stage) {
  const rest=new Map(), names=new Map([...bones].map(([name,node])=>[node,name]));
  rig.root.updateMatrixWorld(true);
  const hierarchy=[];
  for(const [name,node] of bones) {
    let parent=node.parent,depth=0;
    while(parent&&!names.has(parent))parent=parent.parent;
    for(let n=node.parent;n;n=n.parent)if(names.has(n))depth++;
    rest.set(name,{local:node.quaternion.clone(),parent:orientation(node.parent),
      world:orientation(node),position:world(node)});
    hierarchy.push({name,parent:names.get(parent)??null,depth,limits:rotationLimits(name)});
  }
  const shoe=new Map(sides.map(side=>[side,rig.bootProfile(side)]));
  const floors=name=>isFoot(name) ? shoe.get(sideOf(name)).depth : 0;
  const stagePoint=name=>world(bones.get(name)).divideScalar(stage);
  const scale=xyz=>xyz.map(n=>n*stage);
  let lastTargets={},poleLimits={},footFloor={};
  function stageTargets(targets) {
    const result={};
    for(const [name,target] of Object.entries(targets)) {
      if(name.endsWith('Pole'))continue;
      const xyz=scale(target);
      if(isFoot(name))xyz[1]=Math.max(xyz[1],floors(name)*stage);
      result[name]=xyz;
    }
    return result;
  }

  // Capture the original shoe indices before the wardrobe mask ever changes.
  // FK roll can put an outer edge below the ankle-centre heel/toe estimate.
  // Measure weighted support vertices with the actual skinning matrices only
  // on edited legs, never pay a whole-model bounds pass during playback.
  const boot=rig.skins.find(o=>o.material?.name==='tripo_mat_af9a3f0f');
  const shells=boot&&partitionAlanWardrobe(boot.geometry)?.slots;
  const sole=new Map(sides.map(side=>{
    const ids=shells?.[side.toLowerCase()+'Shoe']?.[0]??[];
    const index=[...new Set(ids)].filter(i=>boot.geometry.attributes.position.getY(i)<.035);
    return [side,index];
  }));
  function supportHeight(name) {
    const side=sideOf(name),indices=sole.get(side),{heel,toe,depth}=shoe.get(side);
    if(indices.length) {
      rig.root.updateMatrixWorld(true);
      let min=Infinity;
      const p=new Vector3();
      for(const i of indices)min=Math.min(min,boot.getVertexPosition(i,p).applyMatrix4(boot.matrixWorld).y);
      return Math.max(depth,(world(bones.get(name)).y-min)/stage);
    }
    const q=orientation(bones.get(name)).multiply(rest.get(name).world.clone().invert());
    const edge=z=>-new Vector3(0,-depth,z).applyQuaternion(q).y;
    return Math.max(depth,edge(heel),edge(toe));
  }

  function finish(state,targets) {
    lastTargets=state.targets;
    poleLimits={};footFloor={};
    const pins={},poles={};
    for(const name of limbs) {
      const side=sideOf(name),leg=isFoot(name);
      const pole=state.targets[pairs[name]],pin=targets[name];
      const footFK=leg&&['Hips',side+'UpLeg',side+'Leg',name,side+'ToeBase'].some(key=>state.bones[key]);
      if(!pin&&!pole&&!footFK)continue;
      const end=stagePoint(name);
      const goal=pin ? vec(pin).divideScalar(stage) : end;
      if(leg) {
        const floor=footFloor[name]=supportHeight(name);
        if(!pin&&!pole&&goal.y>=floor-1e-5)continue;
        goal.y=Math.max(goal.y,floor);
      }
      pins[name]=scale(goal.toArray());
      if(pole||leg) {
        const start=stagePoint(startOf(name));
        // Raising a buried ankle changes the hip–ankle line. The knee
        // sampled before that lift may now be *behind* the new line; use
        // the same heading-relative anterior reference as the gait solver.
        const neutral=leg ? new Vector3(side==='Left'?.03:-.03,-.08,.4)
          .applyQuaternion(rig.root.quaternion).add(start) : stagePoint(middleOf(name));
        const solved=pole ? safePole(start,goal,neutral,vec(pole),leg) : {position:neutral,limited:false};
        poles[name]=scale(solved.position.toArray());
        poleLimits[name]=solved.limited;
      }
    }
    if(Object.keys(pins).length)rig.reprojectPins(pins,poles);
  }

  function describe(root) {
    // Convert a world point to an actor-local point even if the host scene
    // translates, scales or rotates the actor or its parent.
    root.updateWorldMatrix(true,true);
    const inverse=root.matrixWorld.clone().invert();
    const positions=new Map();
    for(const [name,b] of bones)positions.set(name,new Vector3().setFromMatrixPosition(b.matrixWorld).applyMatrix4(inverse));
    const joints=hierarchy.map(({name,parent,depth,limits})=>({
      name,parent,depth,position:positions.get(name).toArray(),limits:limits.map(r=>[...r])
    }));
    const constraints={};
    for(const name of limbs) {
      const actual=positions.get(name),pole=lastTargets[pairs[name]],target=lastTargets[name];
      const floor=footFloor[name]??floors(name);
      const error=target ? actual.distanceTo(vec(target)) : 0;
      const limited=error>.0005||!!(isFoot(name)&&target&&target[1]<floor-1e-6);
      constraints[name]={
        target:target?[...target]:null,actual:actual.toArray(),error,limited,reachable:!limited,
        pole:pole?[...pole]:positions.get(middleOf(name)).toArray(),poleLimited:!!poleLimits[name],
        floor,grounded:isFoot(name)&&Math.abs(actual.y-floor)<.0015
      };
    }
    return {joints,constraints};
  }

  function translate(root,name,delta,space='actor') {
    if(!valid(delta)||!['actor','local'].includes(space)||!bones.has(name))
      throw TypeError('Alan: 无效的关节平移');
    const d=vec(delta),node=bones.get(name);
    if(space==='local')d.applyQuaternion(orientation(root).invert().multiply(orientation(node)));
    const limb=elbows[name],key=limb ? pairs[limb] : name;
    if(!limb&&!limbs.includes(name)&&name!=='Hips'&&name!=='Head')
      throw TypeError('Alan: 此关节只能旋转；平移会拉伸骨骼');
    const p=lastTargets[key]?vec(lastTargets[key]):root.worldToLocal(world(node));
    if(name==='Head'&&!lastTargets.Head)p.z+=.8;
    return {limb,key,target:p.add(d).toArray()};
  }
  function mirror() {
    // Mixamo hands and forearms do NOT share mirrored local XYZ frames.
    // Reflect the actual bind-relative rotations in the actor's sagittal
    // plane, then rebase them on the other joint's own glTF bind transform.
    const desired={};
    for(const [name,node] of bones) {
      const src=rest.get(name),key=opposite(name),dest=rest.get(key);
      const q=src.parent.clone().multiply(node.quaternion).multiply(src.world.clone().invert());
      q.set(q.x,-q.y,-q.z,q.w);
      desired[key]=dest.parent.clone().invert().multiply(q).multiply(dest.world);
    }
    return desired;
  }

  function referencePose(kind) {
    if(!['T','A'].includes(kind))throw TypeError('Alan: 请选择 T 或 A 姿势');
    const desired={};
    for(const [name,bind] of rest) {
      if(/(Leg|Foot|Toe)/.test(name))continue; // retain grounded legs, not raw bind height
      desired[name]=bind.local.clone();
    }
    for(const side of sides) {
      const sign=side==='Left'?1:-1,down=kind==='A'?deg(38):0;
      const axis=new Vector3(sign*Math.cos(down),-Math.sin(down),0);
      let correction=new Quaternion();
      for(const [key,next] of [['Arm','ForeArm'],['ForeArm','Hand']]) {
        const bind=rest.get(side+key);
        const direction=rest.get(side+next).position.clone().sub(bind.position).normalize();
        const desiredSwing=new Quaternion().setFromUnitVectors(direction,axis);
        desired[side+key]=bind.parent.clone().invert().multiply(correction.invert()).multiply(desiredSwing).multiply(bind.world);
        correction=desiredSwing;
      }
    }
    return desired;
  }
  function grip(side,amount,digit) {
    if(!sides.includes(side)||!Number.isFinite(amount)||
       (digit!==undefined&&!['Thumb','Index','Middle','Ring','Pinky'].includes(digit)))
      throw TypeError('Alan: 无效的手指或抓握力度');
    return rig.gripPose(side,clamp(amount,0,1),digit);
  }
  function gripValue(side,digit) {
    const open=grip(side,0,digit),fist=grip(side,1,digit);
    let count=0,sum=0;
    for(const [name,q] of Object.entries(open)) {
      // Signed twist on the measured anatomical curl axis. Accidental sideways
      // splay cannot masquerade as a clenched finger in the inspector.
      const base=q.clone().invert(),range=base.clone().multiply(fist[name]);
      const turn=base.multiply(bones.get(name).quaternion);
      const axis=new Vector3(range.x,range.y,range.z).normalize();
      const twist=turn.x*axis.x+turn.y*axis.y+turn.z*axis.z;
      const amount=2*Math.atan2(turn.w<0?-twist:twist,Math.abs(turn.w));
      const span=range.angleTo(new Quaternion());
      if(span>1e-6) { count++;sum+=clamp(amount/span,0,1); }
    }
    return count?sum/count:0;
  }
  // Capture authored offsets against a clean evaluated base, not last frame.
  function offsets(desired) {
    const result={};
    for(const [name,q] of Object.entries(desired)) {
      const offset=bones.get(name).quaternion.clone().invert().multiply(q).normalize();
      if(offset.angleTo(new Quaternion())>1e-6)result[name]=xyzEuler(offset);
    }
    return result;
  }
  function applyFK(authored) {
    for(const [name,offset] of Object.entries(authored)) {
      const bone=bones.get(name),next=bone.quaternion.clone().multiply(rotation(offset)).normalize();
      const tip=elbows[name];
      if(tip) {
        // Reject knee hyperextension and limit the final combined bend, not
        // just the magnitude of an offset on a limb which was already bent.
        // Measure both links in the upper joint's local frame, independent of
        // parent orientation, traversal order and the bind's left/right roll.
        const upper=bone.position.clone().normalize(),child=bones.get(tip).position.clone().normalize();
        const axis=child.clone().applyQuaternion(next);
        const leg=isFoot(tip),max=leg?2.45:2.65;
        const from=child.clone().applyQuaternion(bone.quaternion);
        const forward=from.clone().addScaledVector(upper,-from.dot(upper));
        const bend=upper.angleTo(axis);
        if(leg&&forward.lengthSq()>1e-8) {
          forward.normalize();
          const plane=upper.clone().cross(forward);
          const angle=clamp(Math.atan2(axis.dot(forward),axis.dot(upper)),0,max);
          const sway=clamp(Math.asin(clamp(axis.dot(plane),-1,1)),-deg(12),deg(12));
          const wanted=upper.clone().multiplyScalar(Math.cos(angle)).addScaledVector(forward,Math.sin(angle))
            .multiplyScalar(Math.cos(sway)).addScaledVector(plane,Math.sin(sway));
          next.premultiply(new Quaternion().setFromUnitVectors(axis,wanted.normalize()));
        } else if(bend>max) {
          const back=new Quaternion().setFromUnitVectors(axis,upper);
          next.premultiply(new Quaternion().slerp(back,(bend-max)/bend));
        }
      }
      bone.quaternion.copy(next).normalize();
    }
  }
  return {stageTargets,applyFK,finish,describe,translate,mirror,referencePose,grip,gripValue,offsets};
}
