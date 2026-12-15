import {Euler,Group,Matrix4,Quaternion,Vector3} from 'three';
import {fixtureModel,disposeFixture} from './geometry.mjs';
import {dimensions,gripOffset,DEFAULT_POSITIONS,PCB_IC} from './stages.mjs';
import {measure} from './contacts.mjs';

const vec=a=>new Vector3(...a);
const pos=node=>new Vector3().setFromMatrixPosition(node.matrixWorld);
const rot=node=>new Quaternion().setFromRotationMatrix(new Matrix4().extractRotation(node.matrixWorld));
const title=side=>side==='right'?'Right':'Left';
const sign=side=>side==='right'?1:-1;
const expand=side=>side==='both'?['right','left']:[side];
const clamp=t=>Math.min(1,Math.max(0,t));
const smooth=t=>{const u=clamp(t);return u*u*(3-2*u)};
function frame(forward,thumb){
  const y=forward.normalize();
  const x=thumb.addScaledVector(y,-thumb.dot(y)).normalize();
  if(x.lengthSq()<.5||y.lengthSq()<.5)return null;
  return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(x,y,x.clone().cross(y)));
}

const handBind=new WeakMap();
function bindWristRotation(actor,wrist){
  if(!handBind.has(wrist)){
    let q;
    actor.model.traverse(mesh=>{
      if(!mesh.isSkinnedMesh||q)return;
      const {bones,boneInverses}=mesh.skeleton;
      const index=bones.indexOf(wrist),parent=bones.indexOf(wrist.parent);
      if(index<0||parent<0)return;
      const m=boneInverses[parent].clone().multiply(boneInverses[index].clone().invert());
      q=new Quaternion().setFromRotationMatrix(new Matrix4().extractRotation(m));
    });
    handBind.set(wrist,q??wrist.quaternion.clone());
  }
  return handBind.get(wrist);
}

// Seekable from the authored event stream. Never derive the pose from a
// previous rendered frame, particularly after undo, a jump or a fresh import.
function ownership(events,id,t) {
  let previous=null,event=null,next=null;
  for(const e of events){
    if(e.id!==id)continue;
    if(e.time>t+1e-6){next=e;break;}
    previous=event;event=e;
  }
  return {previous,event,next};
}

export function createInteraction(parent,actor){
  const root=new Group(),nodes=new Map(),solved=new Map();
  root.name='AlanInteraction'; parent?.add(root);
  const detach=id=>{disposeFixture(nodes.get(id));nodes.delete(id)};
  let report={contacts:[],warnings:[],positions:{}};
  const save=(b,q)=>{
    solved.set(b,{input:b.quaternion.clone(),output:q.clone()});
    b.quaternion.copy(q);
  };
  function restore(){
    let touched=false;
    for(const [b,{input,output}] of solved){
      // A fresh actor.seek() / LOD change supersedes our temporary overlay.
      if(b.quaternion.equals(output)){b.quaternion.copy(input);touched=true;}
    }
    solved.clear();
    if(touched)actor.root.updateMatrixWorld(true);
  }
  function orient(side,role,objectQ,weight,target,frameState){
    if(weight<=0)return;
    const key=title(side)+'Hand',joint=s=>actor.bones.get(key+s);
    const wrist=joint(''),arm=wrist?.parent;
    if(!wrist||!joint('Middle1')||!joint('Index1')||!joint('Pinky1'))return;
    const p=pos(wrist),s=sign(side);
    const before=frame(pos(joint('Middle1')).sub(p),pos(joint('Index1')).sub(pos(joint('Pinky1'))));
    const wanted=role==='grip'?frame(vec([.23*s,.09,1]),vec([0,1,0])):frame(vec([.78*s,-.75,.11]),vec([0,1,-.3]));
    if(!before||!wanted)return;
    const delta=objectQ.clone().multiply(wanted).multiply(before.invert());
    if(role==='point'&&joint('Index4')){
      // Aim the true distal chain, not the wrist or an unskinned helper.
      // Limit the angular correction during approach to avoid a wrist snap.
      const current=pos(joint('Index4')).sub(p).applyQuaternion(delta);
      const to=target.clone().sub(p);
      if(to.length()>.018&&current.length()>.01){
        const q=new Quaternion().setFromUnitVectors(current.normalize(),to.normalize());
        delta.premultiply(new Quaternion().slerp(q,Math.min(1,.42/Math.max(.001,q.angleTo(new Quaternion())))));
      }
    }
    const correction=new Quaternion().slerp(delta,weight);
    const desired=correction.clone().multiply(rot(wrist));
    if(frameState?.bones?.[key])desired.multiply(new Quaternion().slerp(
      new Quaternion().setFromEuler(new Euler(...frameState.bones[key],'XYZ')),weight));
    // Parallel-transport the bind wrist frame onto the measured elbow–
    // wrist line. Taking a *relative* pronation angle from the V1.1 wrist
    // would inherit its half-turn near the projected +Z singularity.
    const axis=p.clone().sub(pos(arm)).normalize();
    if(axis.lengthSq()>.99){
      const targetArm=desired.clone().multiply(bindWristRotation(actor,wrist).clone().invert());
      const fore=wrist.position.clone().normalize().applyQuaternion(targetArm);
      targetArm.premultiply(new Quaternion().setFromUnitVectors(fore,axis));
      const solvedArm=rot(arm).slerp(targetArm,weight);
      save(arm,rot(arm.parent).invert().multiply(solvedArm).normalize());
      arm.updateMatrixWorld(true);
    }
    save(wrist,rot(arm).invert().multiply(desired).normalize());
    wrist.updateMatrixWorld(true);
  }

  function update(data={},t=0){
    restore();
    const {objects={},events=[]}=data??{};
    const contacts=[],warnings=[],positions={};
    for(const id of nodes.keys())if(!Object.hasOwn(objects,id))detach(id);
    const host=parent??actor.root.parent;
    host?.updateWorldMatrix(true,false);
    actor.root.updateMatrixWorld(true);
    const world=host?.matrixWorld??new Matrix4(),toHost=world.clone().invert();
    const actorMatrix=toHost.clone().multiply(actor.root.matrixWorld);
    const actorQ=new Quaternion().setFromRotationMatrix(new Matrix4().extractRotation(actorMatrix));
    const hostQ=new Quaternion().setFromRotationMatrix(new Matrix4().extractRotation(world));
    const reserved=new Set();
    let constraints,frameState;
    if(events.length){
      constraints=actor.getRig?.().constraints;
      frameState=actor.getFrame?.();
    }
    for(const [id,o] of Object.entries(objects)){
      if(!nodes.has(id)){const prop=fixtureModel(id);nodes.set(id,prop);root.add(prop);}
      const node=nodes.get(id),scale=o.scale??1;
      const {previous,event,next}=ownership(events,id,t);
      const grasp=event?.op==='scene.grasp'?event:null;
      const release=event?.op==='scene.release'?event:null;
      const q=new Quaternion().setFromEuler(new Euler(...(o.rotation??[0,0,0]),'XYZ'));
      const center=vec(o.position??DEFAULT_POSITIONS[id]);
      if(o.space!=='world'){center.applyMatrix4(actorMatrix);q.premultiply(actorQ);}
      if(release?.position)center.fromArray(release.position);
      const worldQ=hostQ.clone().multiply(q);
      const hands=[];
      if(grasp){
        const candidates=[];
        for(const side of expand(grasp.side)){
          const wrist=actor.bones.get(title(side)+'Hand');
          if(!wrist||reserved.has(side)){warnings.push(id+'：手部不存在或已受其他道具约束');continue;}
          reserved.add(side);
          const p=pos(wrist).applyMatrix4(toHost);
          const wanted=p.clone().add(vec(gripOffset(id,side,scale)).applyQuaternion(q));
          candidates.push(wanted);
          hands.push({side,role:'grip'});
        }
        if(candidates.length){
          center.copy(candidates[0]);
          if(candidates.length===2){
            const span=candidates[0].distanceTo(candidates[1]);
            center.lerp(candidates[1],.5);
            if(span>.006)warnings.push(id+'：双手跨度不匹配，夹点相差 '+Math.round(span*1000)+' mm');
          }
        }
        if(grasp.point&&!reserved.has(grasp.point)){
          const start=grasp.pointStart??grasp.time,end=grasp.pointEnd??Infinity;
          const active=t+1e-6>=start&&t<=end+1e-6;
          // Reach full orientation before the forearm crosses the singular
          // forward axis of the legacy hand pose, and keep it on withdrawal.
          const lead=Math.min(1,Math.max(.01,start-grasp.time));
          const strength=active?1:t<start?smooth((t-start+lead)/(.43*lead)):smooth((end+1-t)/.43);
          if(strength>0){
            reserved.add(grasp.point);
            hands.push({side:grasp.point,role:'point',strength,active});
          }
        }
      }else if(next?.op==='scene.grasp'&&t>next.time-.32){
        // Reorient in anticipation while the prop is still resting.
        for(const side of expand(next.side))if(!reserved.has(side)){
          orient(side,'grip',worldQ,smooth(1-(next.time-t)/.32),null,frameState);
        }
      }
      if(release&&previous?.op==='scene.grasp'&&t<release.time+.32){
        for(const side of expand(previous.side))if(!reserved.has(side)){
          orient(side,'grip',worldQ,smooth(1-(t-release.time)/.32),null,frameState);
        }
      }
      // Ground plane is in application metres, never the scaled IK stage.
      const r=new Matrix4().makeRotationFromQuaternion(q).elements;
      const floor=dimensions[id].reduce((sum,n,i)=>sum+Math.abs(r[1+4*i])*n*scale/2,0);
      if(center.y<floor){warnings.push(id+'：已约束至地面');center.y=floor;}
      node.position.copy(center);node.quaternion.copy(q);node.scale.setScalar(scale);
      node.updateMatrix();
      positions[id]=center.toArray();
      const objectWorld=world.clone().multiply(node.matrix);
      const target=vec(id==='pcb'?PCB_IC:[0,0,0]).applyMatrix4(objectWorld);
      const inv=objectWorld.clone().invert();
      for(const {side,role,strength=1,active=true} of hands){
        const key=title(side)+'Hand';
        const reachable=constraints?.[key]?.reachable??!!actor.bones.get(key);
        orient(side,role,worldQ,strength,target,frameState);
        if(!active)continue;
        const result=measure(actor,side,role,id,inv,scale,reachable);
        contacts.push(result);
        if(!reachable)warnings.push(key+'：IK 超出可达范围');
        if(result.gapMm==null)warnings.push(key+'：无有效蒙皮采样');
        else if(result.gapMm>3)warnings.push(key+'：'+(role==='point'?'距目标':'指腹间隙')+' '+result.gapMm+' mm');
        if(result.penetrationMm>2)warnings.push(key+'：壳体穿入 '+result.penetrationMm+' mm');
      }
    }
    root.updateMatrixWorld(true);
    return report={contacts,warnings,positions};
  }
  return {root,update,get report(){return report},dispose(){
    restore();
    for(const id of nodes.keys())detach(id);
    root.removeFromParent();
  }};
}
