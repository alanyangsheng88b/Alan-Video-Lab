import * as T from 'three';
import {clone} from 'three/addons/utils/SkeletonUtils.js';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {sample} from './scene-ir.mjs';
import {alanMouthDeltas,VISEMES} from './facial-rig.mjs';
import {twoBone} from './dynamics.mjs';
import {sampleTake,motionBlend,stanceAnchor,phaseAnchor} from './motion-controller.mjs';
const V=a=>new T.Vector3(...a), world=o=>o.getWorldPosition(new T.Vector3());
let assetPromise,assetRevision=0;
export const presenterAssetRevision=()=>assetRevision;
export async function usePresenterAsset(file){if(!(file instanceof Blob)||file.size>20*1024*1024)throw Error('GLB 文件过大');const data=await file.arrayBuffer(),header=new DataView(data);if(data.byteLength<20||header.getUint32(0,true)!==0x46546c67)throw Error('必须是 GLB 模型');const gltf=await new GLTFLoader().parseAsync(data,'');const probe=createPresenter(gltf);const capabilities=probe.faceCapabilities;assetPromise=Promise.resolve(gltf);assetRevision++;return capabilities}
export function loadAlan(){if(!assetPromise)assetPromise=new GLTFLoader().loadAsync(import.meta.env.BASE_URL+'models/Alan_textured.glb').catch(e=>{assetPromise=undefined;throw Error('大A模型加载失败：'+e.message)});return assetPromise}
export function createPresenter(gltf){
 const root=new T.Group(),model=clone(gltf.scene);root.add(model);const bones=new Map(),rest=new Map(),skins=[];
 model.traverse(o=>{if(o.isBone){bones.set(o.name.replace(/^mixamorig[:_]?/,''),o);rest.set(o,{q:o.quaternion.clone(),p:o.position.clone()})}if(o.isSkinnedMesh){skins.push(o);o.frustumCulled=false}});
 const faceMeshes=[];model.traverse(o=>{if(o.isSkinnedMesh&&o.geometry?.attributes?.position?.count===9796&&!o.geometry.morphAttributes.position?.length){const data=alanMouthDeltas(o.geometry.attributes.position.array);if(data){o.geometry=o.geometry.clone();o.geometry.morphTargetsRelative=true;o.geometry.morphAttributes.position=data.deltas.map((v,i)=>{const a=new T.BufferAttribute(v,3);a.name=data.names[i];return a});o.updateMorphTargets()}}if(o.morphTargetDictionary&&o.morphTargetInfluences)faceMeshes.push(o)});const gazeMeshes=[];model.traverse(o=>{if(/^Alan_(Iris|Pupil)/.test(o.name))gazeMeshes.push({o,base:o.position.clone()})});const faceNames=new Set(faceMeshes.flatMap(o=>Object.keys(o.morphTargetDictionary)));const faceCapabilities={blink:[...faceNames].some(n=>/blink/i.test(n)),mouth:[...faceNames].some(n=>/jawOpen|mouthOpen|viseme_aa/i.test(n)),gaze:gazeMeshes.length>0,expression:[...faceNames].some(n=>/smile|brow|frown/i.test(n))};
 const required=['Hips','Spine','Head','LeftArm','LeftForeArm','LeftHand','RightArm','RightForeArm','RightHand','LeftUpLeg','LeftLeg','LeftFoot','RightUpLeg','RightLeg','RightFoot'];if(!required.every(n=>bones.has(n))||!skins.length)throw Error('大A骨骼或蒙皮无效');
 model.updateMatrixWorld(true);const bounds=new T.Box3().setFromObject(model,true),height=bounds.max.y-bounds.min.y;if(!Number.isFinite(height)||height<.01)throw Error('大A模型尺寸无效');
 model.position.y-=bounds.min.y;let diagnostics=null;
 function aim(bone,child,goal){root.updateMatrixWorld(true);const a=world(bone),from=world(child).sub(a).normalize(),to=goal.clone().sub(a).normalize();if(from.lengthSq()<1e-10||to.lengthSq()<1e-10)return;const q=new T.Quaternion().setFromUnitVectors(from,to),parentQ=bone.parent.getWorldQuaternion(new T.Quaternion());bone.quaternion.premultiply(parentQ.clone().invert().multiply(q).multiply(parentQ)).normalize();root.updateMatrixWorld(true)}
 function limb(side,target,pole,leg=false){const upper=bones.get(side+(leg?'UpLeg':'Arm')),lower=bones.get(side+(leg?'Leg':'ForeArm')),hand=bones.get(side+(leg?'Foot':'Hand'));const a=world(upper),b=world(lower),c=world(hand);const l1=a.distanceTo(b),l2=b.distanceTo(c),minBend=.035,maxBend=leg?2.45:2.65,reach=bend=>Math.sqrt(l1*l1+l2*l2+2*l1*l2*Math.cos(bend)),delta=target.clone().sub(a),requested=delta.length();if(requested<1e-8)delta.copy(world(lower).sub(a));const limited=a.clone().add(delta.setLength(T.MathUtils.clamp(requested,reach(maxBend),reach(minBend))));const sol=twoBone(a.toArray(),limited.toArray(),pole.toArray(),[l1,l2]);aim(upper,lower,V(sol.points[1]));aim(lower,hand,V(sol.points[2]));const actual=world(hand);return {solver:'two-bone',error:actual.distanceTo(target),solvedError:sol.error,reachable:sol.reachable&&Math.abs(requested-limited.distanceTo(a))<.001,limited:Math.abs(requested-limited.distanceTo(a))>.001,iterations:sol.iterations,points:[world(upper).toArray(),world(lower).toArray(),actual.toArray()],target:target.toArray()}}
 function poseRaw(config,t,target,targets={}){
 for(const [bone,r] of rest){bone.quaternion.copy(r.q);bone.position.copy(r.p)}
 const take=config.take?sampleTake(config.take,t):null;
 const h=config.height,yaw=take?.yaw??config.yaw,forward=new T.Vector3(0,0,1).applyAxisAngle(new T.Vector3(0,1,0),yaw);
 const mode=take?.mode??config.motion,walk=mode==='walk'||mode==='run',wave=mode==='wave',jump=mode==='jump',elapsed=take?take.phase:walk?Math.max(0,Math.min(2,t)):0,speed=take?.mode==='run'?.65:h*.20;
 root.position.set(...(take?.position??config.position));if(!take)root.position.addScaledVector(forward,speed*elapsed);if(take&&jump)root.position.y+=h*.18*Math.sin(Math.PI*Math.min(1,take.actionTime/.9));root.rotation.set(0,yaw,0);root.scale.setScalar(h/height);root.updateMatrixWorld(true);
 const anchors={},footQ={},stanceTargets={};for(const side of ['Left','Right']){const foot=bones.get(side+'Foot');anchors[side]=world(foot);footQ[side]=foot.getWorldQuaternion(new T.Quaternion());const anchor=stanceAnchor(config.take,t,side==='Left'?0:.5);if(anchor&&!jump){const offset=anchors[side].clone().sub(root.position).applyAxisAngle(new T.Vector3(0,1,0),anchor.yaw-yaw);stanceTargets[side]=V(anchor.position).add(offset)}}
 // Lower the pelvis slightly to give the knees room to bend; all offsets reset on every seek.
 const hips=bones.get('Hips'),hip=world(hips);hip.y-=h*(walk?.035+.008*Math.cos(elapsed*4*Math.PI):.025);if(targets.Hips){hip.copy(V(targets.Hips));const base=world(hips);hip.sub(base).clampLength(0,h*.22).add(base)}if(!targets.Hips){const support=Object.values(stanceTargets);if(support.length){const center=support.reduce((a,p)=>a.add(p),new T.Vector3()).divideScalar(support.length);const delta=center.sub(hip);delta.y=0;hip.add(delta.multiplyScalar(.12+.38*(config.balanceStrength??.25)).clampLength(0,h*.10))}}hips.position.copy(hips.parent.worldToLocal(hip));
 bones.get('Spine').quaternion.multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),.012*Math.sin(t*2.2)));root.updateMatrixWorld(true);
 const localOffset=(x,y,z)=>new T.Vector3(x*h,y*h,z*h).applyAxisAngle(new T.Vector3(0,1,0),yaw);
 const point=V(target),limbs={},contacts={};
 for(const side of ['Left','Right']){
  const sign=side==='Left'?1:-1,phase=(elapsed+(side==='Left'?0:.5))%1,stance=phase<.55;
  const foot=anchors[side].clone();
  if(walk){const u=Math.max(0,(phase-.55)/.45),smooth=u*u*(3-2*u);const a=phaseAnchor(config.take,t,side==='Left'?0:.5),b=phaseAnchor(config.take,t,side==='Left'?0:.5,true);if(a&&b){const local=anchors[side].clone().sub(root.position);const anchor=f=>V(f.position).add(local.clone().applyAxisAngle(new T.Vector3(0,1,0),f.yaw-yaw));foot.copy(anchor(a).lerp(anchor(b),smooth))}else foot.addScaledVector(forward,(take?.65:speed)*(stance?-phase:-phase+smooth));foot.y+=stance?0:.055*h*Math.sin(Math.PI*u);}
  const footTarget=targets[side+'Foot']?V(targets[side+'Foot']):stanceTargets[side]??foot;
  const knee=world(bones.get(side+'UpLeg')).add(localOffset(sign*.03,-.08,.40));
  limbs[side+'Foot']=limb(side,footTarget,knee,true);
  // Preserve the rest world-space foot orientation after the two-bone solve.
  const fb=bones.get(side+'Foot');fb.quaternion.copy(fb.parent.getWorldQuaternion(new T.Quaternion()).invert().multiply(footQ[side])).normalize();root.updateMatrixWorld(true);
  contacts[side]={planned:!targets[side+'Foot']&&!jump&&(!walk||stance),locked:!!stanceTargets[side]&&!targets[side+'Foot'],target:footTarget.toArray(),error:limbs[side+'Foot'].error};
  const shoulder=world(bones.get(side+'Arm'));
  const swing=walk?.075*Math.sin(2*Math.PI*elapsed+(side==='Left'?Math.PI:0)):0;
  const relaxed=shoulder.clone().add(localOffset(sign*.035,-.20,.03+swing));
  const gesture=mode==='point'&&side==='Left'?point:mode==='explain'?shoulder.clone().add(localOffset(sign*(.10+.04*Math.sin(t*4+sign)), -.06+.06*Math.sin(t*3+sign),.20)):mode==='think'&&side==='Right'?world(bones.get('Head')).add(localOffset(-.035,-.065,.10)):mode==='show'?shoulder.clone().add(localOffset(sign*.18,-.035,.19)):null;const goal=targets[side+'Hand']?V(targets[side+'Hand']):gesture??(wave&&side==='Left'?shoulder.clone().add(localOffset(.13+.035*Math.sin((take?.actionTime??t)*8),.12,.08)):(walk||take)?relaxed:side==='Left'?point:relaxed);
  const pole=shoulder.clone().add(localOffset(sign*.22,-.18,-.22));
  limbs[side+'Hand']=limb(side,goal,pole);
 }
 if(targets.Head){const head=bones.get('Head'),neck=world(head),direction=V(targets.Head).sub(neck);if(direction.lengthSq()>.0001){const current=new T.Vector3(0,0,1).applyQuaternion(head.getWorldQuaternion(new T.Quaternion()));const delta=new T.Quaternion().setFromUnitVectors(current.normalize(),direction.normalize());const limited=new T.Quaternion().slerp(delta,Math.min(1,.85/Math.max(.001,delta.angleTo(new T.Quaternion()))));const parent=head.parent.getWorldQuaternion(new T.Quaternion());head.quaternion.premultiply(parent.clone().invert().multiply(limited).multiply(parent)).normalize();root.updateMatrixWorld(true)}}
 const controls=Object.fromEntries(['LeftHand','RightHand','LeftFoot','RightFoot','Hips','Head'].map(n=>[n,world(bones.get(n)).toArray()]));if(!targets.Head)controls.Head=world(bones.get('Head')).add(new T.Vector3(0,0,h*.17).applyQuaternion(bones.get('Head').getWorldQuaternion(new T.Quaternion()))).toArray();else controls.Head=targets.Head;
 diagnostics={...limbs.LeftHand,limbs,contacts,motion:mode??'point',takeTime:take?.time??null,rootPosition:root.position.toArray(),pelvis:world(hips).toArray(),controls};updateSkeleton();return diagnostics;
 }
 function solvePose(config,t,target,targets={}){
  const blend=motionBlend(config.take,t,config.blendDuration??.3);
  if(!blend)return poseRaw(config,t,target,targets);
  const current=sampleTake(config.take,t);
  poseRaw({...config,take:[{...blend.from,position:current.position,yaw:current.yaw,phase:current.phase}]},t,target,targets);
  const old=new Map([...rest.keys()].map(b=>[b,{q:b.quaternion.clone(),p:b.position.clone()}])),oldY=root.position.y;
  poseRaw(config,t,target,targets);
  for(const [b,p] of old){b.quaternion.copy(p.q.clone().slerp(b.quaternion,blend.weight));b.position.copy(p.p.clone().lerp(b.position,blend.weight))}
  root.position.y=oldY+(root.position.y-oldY)*blend.weight;root.updateMatrixWorld(true);
  for(const [name,limbData] of Object.entries(diagnostics.limbs)){
   const side=name.startsWith('Left')?'Left':'Right',leg=name.endsWith('Foot');
   const chain=[side+(leg?'UpLeg':'Arm'),side+(leg?'Leg':'ForeArm'),name];
   limbData.points=chain.map(n=>world(bones.get(n)).toArray());limbData.error=V(limbData.points[2]).distanceTo(V(limbData.target));
  }
  Object.assign(diagnostics,diagnostics.limbs.LeftHand,{blendWeight:blend.weight,rootPosition:root.position.toArray(),pelvis:world(bones.get('Hips')).toArray()});
  for(const n of ['LeftHand','RightHand','LeftFoot','RightFoot','Hips'])diagnostics.controls[n]=world(bones.get(n)).toArray();
  for(const side of ['Left','Right']){diagnostics.contacts[side].planned=false;diagnostics.contacts[side].locked=false;diagnostics.contacts[side].error=diagnostics.limbs[side+'Foot'].error}
  updateSkeleton();return diagnostics;
 }
 let previousFeet=null;
 function pose(config,t,target,targets={}){
  solvePose(config,t,target,targets);
  const ikWeight=config.ikWeight??1;if(ikWeight<1){for(const [bone,base] of rest){bone.quaternion.copy(base.q.clone().slerp(bone.quaternion,ikWeight));bone.position.copy(base.p.clone().lerp(bone.position,ikWeight))}}
  for(const tr of config.boneTracks??[]){const bone=bones.get(tr.bone);if(!bone)continue;const max=/Head|Neck/.test(tr.bone)?1.35:/Spine/.test(tr.bone)?1.1:Math.PI;const v=sample(tr.keys,t).map(x=>T.MathUtils.clamp(x,-max,max));bone.quaternion.multiply(new T.Quaternion().setFromEuler(new T.Euler(...v,'XYZ'))).normalize()}
  root.updateMatrixWorld(true);
  if((config.footLock??0)>0){for(const side of ['Left','Right']){const contact=diagnostics.contacts[side];if(!contact.locked)continue;const foot=bones.get(side+'Foot'),actual=world(foot),goal=actual.clone().lerp(V(contact.target),config.footLock),upper=bones.get(side+'UpLeg'),knee=world(bones.get(side+'Leg'));limb(side,goal,knee.distanceTo(world(upper))>.001?knee:world(upper).add(new T.Vector3(0,-.2,.4)),true);root.updateMatrixWorld(true)}}
  diagnostics.faceTarget=targets.Head??target;return measurePose(config,t);
 }
 function applyFace(config,t){const f=config.face??{blink:false,gaze:0,expression:'neutral'};const period=3.7,phase=(t+.8)%period,blink=f.blink===false?0:Math.max(0,1-Math.abs(phase-2.8)/.12),speech=f.speech?.length?sample(f.speech,t):0,vis=f.visemes?.length?sample(f.visemes,t):null;for(const o of faceMeshes){for(const [name,i] of Object.entries(o.morphTargetDictionary)){if(/blink/i.test(name))o.morphTargetInfluences[i]=blink;else if(name.startsWith('viseme_')){const index=VISEMES.indexOf(name.slice(7))-1;o.morphTargetInfluences[i]=index>=0?(vis?vis[index]*(f.speech?.length?Math.max(.15,speech):1):index===0?speech:0):0}else if(/jawOpen|mouthOpen/i.test(name))o.morphTargetInfluences[i]=speech;else if(/smile/i.test(name))o.morphTargetInfluences[i]=f.expression==='happy'?.45:0;else if(/brow.*up/i.test(name))o.morphTargetInfluences[i]=f.expression==='curious'?.3:0}}for(const {o,base} of gazeMeshes){o.position.copy(base);if(f.gaze&&diagnostics.faceTarget&&o.parent){o.geometry.computeBoundingBox();const center=o.geometry.boundingBox.getCenter(new T.Vector3());const local=o.parent.worldToLocal(V(diagnostics.faceTarget)).sub(center).normalize();o.position.x+=T.MathUtils.clamp(local.x,-1,1)*.004*f.gaze;o.position.y+=T.MathUtils.clamp(local.y,-1,1)*.002*f.gaze}}diagnostics.face={...faceCapabilities,blink,speechCue:speech,expression:f.expression??'neutral',gaze:f.gaze??0,mouthSynchronized:false,visemeDriven:!!vis&&faceCapabilities.mouth,headLookAt:!!config.targets?.Head,eyeGazeApplied:!!(f.gaze&&gazeMeshes.length&&diagnostics.faceTarget)}}
 function measurePose(config,t){
  root.updateMatrixWorld(true);
  for(const [name,data] of Object.entries(diagnostics.limbs)){const side=name.startsWith('Left')?'Left':'Right',leg=name.endsWith('Foot'),chain=[side+(leg?'UpLeg':'Arm'),side+(leg?'Leg':'ForeArm'),name];data.points=chain.map(n=>world(bones.get(n)).toArray());data.error=V(data.points[2]).distanceTo(V(data.target))}
  Object.assign(diagnostics,diagnostics.limbs.LeftHand,{pelvis:world(bones.get('Hips')).toArray()});
  for(const n of ['LeftHand','RightHand','LeftFoot','RightFoot','Hips'])diagnostics.controls[n]=world(bones.get(n)).toArray();
  const feet={};for(const side of ['Left','Right']){const contact=diagnostics.contacts[side],actual=world(bones.get(side+'Foot')).toArray(),target=contact.target,prev=previousFeet?.feet[side],dt=t-(previousFeet?.time??t);
   const same=previousFeet?.config===config&&dt>0&&dt<=.25&&prev?.locked&&contact.locked&&Math.hypot(...target.map((v,i)=>v-prev.target[i]))<.001;
   feet[side]={actual,target,locked:!!contact.locked,anchorError:contact.locked?Math.hypot(actual[0]-target[0],actual[2]-target[2]):null,slipSpeed:same?Math.hypot(actual[0]-prev.actual[0],actual[2]-prev.actual[2])/dt:null};
   contact.error=V(actual).distanceTo(V(target));
  }
  previousFeet={config,time:t,feet};diagnostics.footSlip=feet;applyFace(config,t);diagnostics.bones=[...bones].map(([name,bone])=>({name,position:world(bone).toArray()}));updateSkeleton();return diagnostics;
 }
 function capturePose(){return {root:root.position.clone(),rotation:root.quaternion.clone(),scale:root.scale.clone(),bones:new Map([...rest.keys()].map(b=>[b,{q:b.quaternion.clone(),p:b.position.clone()}]))}}
 function restorePose(p){root.position.copy(p.root);root.quaternion.copy(p.rotation);root.scale.copy(p.scale);for(const [b,v] of p.bones){b.quaternion.copy(v.q);b.position.copy(v.p)}root.updateMatrixWorld(true)}
 const referenceCache=new WeakMap();let referenceHits=0;
 function poseLayers(layers){
  if(!layers.length)return null;
  const evaluate=l=>pose(l.config,l.time,l.target,l.targets);
  const base=layers[0];evaluate(base);let accumulated=capturePose(),baseDiagnostics=diagnostics;
  for(const l of layers.slice(1)){
   const weight=T.MathUtils.clamp(l.weight??1,0,1);if(weight<=0)continue;
   let reference=null;if(l.mode==='add'){const key=JSON.stringify([l.referenceTarget??l.target,l.referenceTargets??l.targets]);const saved=referenceCache.get(l.config);if(saved?.key===key){reference=saved.pose;referenceHits++}else{evaluate({...l,time:0,target:l.referenceTarget??l.target,targets:l.referenceTargets??l.targets});reference=capturePose();referenceCache.set(l.config,{key,pose:reference})}}
   evaluate(l);const next=capturePose();
   restorePose(accumulated);
   const blend=weight;
   if(l.mode!=='add'&&(!l.mask||l.mask==='all')){const rootWeight=blend*(l.boneWeights?.Hips??1);root.position.lerp(next.root,rootWeight);root.quaternion.slerp(next.rotation,rootWeight);root.scale.lerp(next.scale,rootWeight)}
   for(const [name,b] of bones){if(l.mask==='upper'&&!/Spine|Neck|Head|Shoulder|Arm|Hand/.test(name))continue;if(l.mask==='lower'&&!/Hips|Leg|Foot|Toe/.test(name))continue;const n=next.bones.get(b),bw=blend*(l.boneWeights?.[name]??1);if(l.mode==='add'){const r=reference.bones.get(b);const q=r.q.clone().invert().multiply(n.q);b.quaternion.multiply(new T.Quaternion().slerp(q,bw)).normalize();b.position.addScaledVector(n.p.clone().sub(r.p),bw)}else{b.quaternion.slerp(n.q,bw);b.position.lerp(n.p,bw)}}
   accumulated=capturePose();
  }
  restorePose(accumulated);diagnostics=baseDiagnostics;diagnostics.rootPosition=root.position.toArray();diagnostics.nla={referenceCacheHits:referenceHits,layers:layers.map(l=>({weight:l.weight??1,mode:l.mode??'replace',mask:l.mask??'all'}))};
  // Mixed poses have no single stance guarantee; report anchor error but do not infer velocity across mixed samples.
  previousFeet=null;return measurePose(base.config,base.time);
 }
 function updateSkeleton(){diagnostics.skeleton=[];for(const bone of bones.values()){if(bone.parent?.isBone)diagnostics.skeleton.push([world(bone.parent).toArray(),world(bone).toArray()])}const feet=Object.values(diagnostics.contacts).filter(c=>c.planned).map(c=>c.target);const center=feet.length?feet.reduce((a,p)=>a.add(V(p)),new T.Vector3()).divideScalar(feet.length):null;const pelvis=V(diagnostics.pelvis);diagnostics.balance={pelvis:diagnostics.pelvis,support:feet,center:center?.toArray()??null,horizontalError:center?Math.hypot(pelvis.x-center.x,pelvis.z-center.z):null,estimated:true};}
 return {root,skins,pose,poseLayers,faceCapabilities,get diagnostics(){return diagnostics}};
}
