import {performanceBeat} from './performance-beats.mjs';
import {alanGait} from './v11-gait.mjs';
import {v11PerformanceAt,prepareV11Layers} from './v11-performance.mjs';
import {createAlanWardrobe,partitionAlanWardrobe} from './alan-wardrobe.mjs';
import {v9PerformanceAt} from './v9-performance.mjs';
import {v10PerformanceAt} from './v10-performance.mjs';
import {strideAt,stageDistance,phraseGesture,pelvisBounce,gestureTransitionWeight} from './production-performance.mjs';
import * as T from 'three';
import {presenterFinish,preparePresenterSurface,isReconstructedAlan} from './presenter-finish.mjs';
import {fitCapsuleRadius} from './hand-proxy-fit.mjs';
import {speechAccent} from './render-profiles.mjs';
import {pinchContactTarget,contactResiduals} from './component-grasp.mjs';
import {clone} from 'three/addons/utils/SkeletonUtils.js';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {sample} from './scene-ir.mjs';
import {applyOralAccents,expressionSupport} from './face-expressions.mjs';
import {faceSegmentWeight,fitsFaceGroup} from './face-pro-segments.mjs';
import {alanMouthDeltas} from './facial-rig.mjs';
import {bindFaceChannels,blinkEnvelope,driveFaceChannels,v11GazeAxes} from './face-channels.mjs';
import {twoBone} from './dynamics.mjs';
import {sampleTake,motionBlend,phaseAnchor} from './motion-controller.mjs';
import {naturalMotion,speakerBeat,fingerCurl,customFingerCurl,sphereCorrection,capsuleCorrection,gazeWeight} from './natural-motion.mjs';
const V=a=>new T.Vector3(...a), world=o=>o.getWorldPosition(new T.Vector3());
let assetPromise,assetRevision=0;const defaultAssets=new Map();
export const presenterAssetRevision=()=>assetRevision;
export function clearPresenterAsset(){if(assetPromise){assetPromise=null;assetRevision++}}

export async function usePresenterAsset(file,{qualify}={}){if(!(file instanceof Blob)||file.size>20*1024*1024)throw Error('GLB 文件过大');const data=await file.arrayBuffer(),header=new DataView(data);if(data.byteLength<20||header.getUint32(0,true)!==0x46546c67)throw Error('必须是 GLB 模型');const gltf=preparePresenterSurface(await new GLTFLoader().parseAsync(data,''));const probe=createPresenter(gltf);const capabilities=probe.faceCapabilities;probe.dispose();if(qualify&&!qualify(capabilities))throw Error('角色表情或骨骼不符合此精度档');assetPromise=Promise.resolve(gltf);assetRevision++;return capabilities}
export function loadAlan(quality='2048'){if(assetPromise)return assetPromise;const name=quality==='original'?'Alan_textured.glb':quality==='1024'?'Alan_preview_1024.glb':'Alan_preview_2048.glb';if(!defaultAssets.has(name))defaultAssets.set(name,new GLTFLoader().loadAsync(import.meta.env.BASE_URL+'models/'+name).catch(e=>{defaultAssets.delete(name);throw Error('大A模型加载失败：'+e.message)}));return defaultAssets.get(name)}
export function createPresenter(gltf){
 const root=new T.Group(),model=clone(gltf.scene);root.add(model);const bones=new Map(),rest=new Map(),skins=[],ownedMaterials=new Set(),ownedGeometry=new Set(),ownedSkeletons=new Set();
 model.traverse(o=>{if(o.isBone){bones.set(o.name.replace(/^mixamorig[:_]?/,''),o);rest.set(o,{q:o.quaternion.clone(),p:o.position.clone()})}if(o.isSkinnedMesh){skins.push(o);ownedSkeletons.add(o.skeleton);o.frustumCulled=false}if(o.isMesh){
  const fix=m=>{const n=presenterFinish(m,o);ownedMaterials.add(n);return n};
  o.castShadow=true;o.receiveShadow=false;
  o.material=Array.isArray(o.material)?o.material.map(fix):fix(o.material)
 }});
 const faceMeshes=[];model.traverse(o=>{if(o.isSkinnedMesh&&o.geometry?.attributes?.position?.count===9796&&!o.geometry.morphAttributes.position?.length){const data=alanMouthDeltas(o.geometry.attributes.position.array);if(data){o.geometry=o.geometry.clone();ownedGeometry.add(o.geometry);o.geometry.morphTargetsRelative=true;o.geometry.morphAttributes.position=data.deltas.map((v,i)=>{const a=new T.BufferAttribute(v,3);a.name=data.names[i];return a});o.updateMorphTargets()}}if(o.morphTargetDictionary&&o.morphTargetInfluences)faceMeshes.push(o)});const gazeMeshes=[];model.traverse(o=>{if(o.isMesh&&o.geometry?.attributes?.position&&/^Alan_(Iris|Pupil)/.test(o.name))gazeMeshes.push({o,base:o.position.clone()})});
 const required=['Hips','Spine','Head','LeftArm','LeftForeArm','LeftHand','RightArm','RightForeArm','RightHand','LeftUpLeg','LeftLeg','LeftFoot','RightUpLeg','RightLeg','RightFoot'];if(!required.every(n=>bones.has(n))||!skins.length)throw Error('大A骨骼或蒙皮无效');
 model.updateMatrixWorld(true);const bounds=new T.Box3().setFromObject(model,true),height=bounds.max.y-bounds.min.y;if(!Number.isFinite(height)||height<.01)throw Error('大A模型尺寸无效');
 model.position.y-=bounds.min.y;root.updateMatrixWorld(true);let diagnostics=null;
 const wardrobe=createAlanWardrobe(model,skins);
 // Use the lowest heel/toe edge of the fitted boot shell, not the angled
 // ToeBase bone. All measurements are normalized by the actual asset height.
 const bootProfile={};
 const boot=skins.find(o=>o.material?.name==='tripo_mat_af9a3f0f');
 const soles=boot&&partitionAlanWardrobe(boot.geometry)?.slots;
 for(const side of ['Left','Right']){
  const ankle=world(bones.get(side+'Foot'));
  let heel=Infinity,toe=-Infinity;
  if(soles){
   const edge=new T.Vector3(),p=boot.geometry.attributes.position;
   for(const i of soles[side.toLowerCase()+'Shoe'][0]){
    if(p.getY(i)>.0001)continue;
    edge.fromBufferAttribute(p,i).applyMatrix4(boot.matrixWorld);
    heel=Math.min(heel,edge.z);toe=Math.max(toe,edge.z);
   }
  }
  bootProfile[side]=Number.isFinite(heel)&&toe>heel?
   {heel:(heel-ankle.z)/height,toe:(toe-ankle.z)/height,depth:ankle.y/height}:
   {heel:-.062,toe:.126,depth:ankle.y/height};
 }
 const subjectSide=mesh=>{
  const left=world(bones.get('LeftArm')),right=world(bones.get('RightArm'));
  const mid=left.clone().lerp(right,.5),axis=left.sub(right);
  const center=new T.Box3().setFromBufferAttribute(mesh.geometry.attributes.position).getCenter(new T.Vector3());
  const x=mesh.localToWorld(center).sub(mid).dot(axis);
  return Math.abs(x)<1e-8?null:x>0?'Left':'Right';
 };
 const faceRig=bindFaceChannels(faceMeshes,gazeMeshes.length>0,subjectSide),faceCapabilities=faceRig.capabilities;
 const reconstructedV9=skins.some(isReconstructedAlan)&&faceCapabilities.arkitChannels.length>=25;
 if(reconstructedV9)faceCapabilities.reconstructedV9=true;
 const reconstructedV10=reconstructedV9&&skins.some(mesh=>
  isReconstructedAlan(mesh)&&(mesh.userData?.alanFacialRevision===10||mesh.parent?.userData?.alanFacialRevision===10));
 if(reconstructedV10)faceCapabilities.reconstructedV10=true;
 const reconstructedV11=reconstructedV10&&skins.some(mesh=>mesh.userData?.alanCharacterRevision===11||mesh.parent?.userData?.alanCharacterRevision===11);
 if(reconstructedV11){
  faceCapabilities.reconstructedV11=true;
  // Mesh children of a two-primitive glTF may inherit extras from their node.
  if(skins.some(mesh=>mesh.userData?.alanSculptRevision===113||mesh.parent?.userData?.alanSculptRevision===113))
   faceCapabilities.reconstructedV113=true;
  for(const eye of gazeMeshes)eye.axes=v11GazeAxes(faceRig,eye.o);
 }
 const restWorld=new Map([...rest.keys()].map(b=>[b,b.getWorldQuaternion(new T.Quaternion())])),parentRest=new Map([...rest.keys()].map(b=>[b,b.parent.getWorldQuaternion(new T.Quaternion())]));
 const sideNames=['Left','Right'],unit=(v,fallback)=>v.lengthSq()>1e-10?v.normalize():fallback.clone().normalize();
 const frame=(direction,thumb)=>{const y=direction.clone().normalize(),x=unit(thumb.clone().addScaledVector(y,-thumb.dot(y)),Math.abs(y.z)<.8?new T.Vector3(0,0,1):new T.Vector3(1,0,0));x.addScaledVector(y,-x.dot(y)).normalize();const z=x.clone().cross(y).normalize();return new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(x,y,z))};
 const hands={};for(const side of sideNames){const hand=bones.get(side+'Hand'),middle=bones.get(side+'HandMiddle1'),index=bones.get(side+'HandIndex1'),pinky=bones.get(side+'HandPinky1');if(!middle||!index||!pinky)continue;
  const dir=world(middle).sub(world(hand)).normalize(),thumb=world(index).sub(world(pinky)).normalize(),basis=frame(dir,thumb),palm=dir.clone().cross(thumb).normalize().multiplyScalar(side==='Left'?1:-1),fingerAxes=new Map();
  for(const digit of ['Thumb','Index','Middle','Ring','Pinky'])for(let j=1;j<=3;j++){const bone=bones.get(side+'Hand'+digit+j),child=bones.get(side+'Hand'+digit+(j+1));if(!bone)continue;const previous=bones.get(side+'Hand'+digit+(j-1));const direction=child?world(child).sub(world(bone)):previous?world(bone).sub(world(previous)):null;if(!direction||direction.lengthSq()<1e-10)continue;const axis=direction.normalize().cross(palm);if(axis.lengthSq()<1e-10)continue;axis.normalize().applyQuaternion(restWorld.get(bone).clone().invert());fingerAxes.set(bone,{axis,digit,j})}
  hands[side]={hand,basis,restQ:restWorld.get(hand),fingerAxes,middle};
 }
 // Compute once per asset from the actual weighted rest skin, before root scaling.
 const fittedRadii=new Map(),weighted=new Map();
 for(const skin of skins){const pos=skin.geometry.getAttribute('position'),idx=skin.geometry.getAttribute('skinIndex'),weights=skin.geometry.getAttribute('skinWeight');if(!pos||!idx||!weights||pos.count>200000)continue;
  for(let i=0;i<pos.count;i++){let best=-1,w=.55;for(let j=0;j<4;j++){const v=weights.getComponent(i,j);if(v>=w){w=v;best=idx.getComponent(i,j)}}if(best<0)continue;const bone=skin.skeleton.bones[best],name=bone?.name.replace(/^mixamorig[:_]?/,'');if(!name||! /^(Left|Right)Hand(Thumb[123]|Index[123]|Middle[123]|Ring[123]|Pinky[123])?$/.test(name))continue;const p=skin.getVertexPosition(i,new T.Vector3()).applyMatrix4(skin.matrixWorld).toArray();if(!weighted.has(name))weighted.set(name,[]);weighted.get(name).push(p)}
 }
 for(const side of sideNames){const h=hands[side];if(!h)continue;for(const digit of ['Thumb','Index','Middle','Ring','Pinky'])for(let j=1;j<=3;j++){const name=side+'Hand'+digit+j,b=bones.get(name),child=bones.get(side+'Hand'+digit+(j+1));if(!b)continue;const a=world(b),end=child?world(child):fingertip(side,digit)?.point;if(!end)continue;const fit=fitCapsuleRadius(a.toArray(),end.toArray(),weighted.get(name)??[],height);if(fit)fittedRadii.set(name,fit)}const name=side+'Hand',fit=fitCapsuleRadius(world(h.hand).toArray(),world(h.middle).toArray(),weighted.get(name)??[],height);if(fit)fittedRadii.set(name,fit)}
 const radiusFor=(name,fallback)=>{const fit=fittedRadii.get(name);return fit?{radius:fit.radius*root.scale.x,radiusSource:'weighted-rest-skin',radiusSamples:fit.samples}:{radius:fallback,radiusSource:'height-fallback',radiusSamples:0}};
 const Q=(axis,a)=>new T.Quaternion().setFromAxisAngle(axis,a),X=new T.Vector3(1,0,0),Y=new T.Vector3(0,1,0),Z=new T.Vector3(0,0,1);
 function modelPose(name,q){const b=bones.get(name);if(!b)return;const p=parentRest.get(b);b.quaternion.copy(p.clone().invert().multiply(q).multiply(p).multiply(rest.get(b).q)).normalize()}
 function armFK(side,p,yaw){
  const upper=bones.get(side+'Arm'),lower=bones.get(side+'ForeArm'),wrist=bones.get(side+'Hand');
  // Unlike local XYZ rotation on Mixamo, lower first, then swing about the actor's lateral axis.
  modelPose(side+'Arm',Q(Y,p.spread).multiply(Q(X,-p.forward)).multiply(Q(Z,-p.sign*p.lower)));
  const direction=world(lower).sub(world(upper)).normalize(),forward=Z.clone().applyAxisAngle(Y,yaw);
  const toward=unit(forward.clone().addScaledVector(direction,-forward.dot(direction)),new T.Vector3(p.sign,0,0));
  const lowerDir=direction.clone().multiplyScalar(Math.cos(p.bend)).addScaledVector(toward,Math.sin(p.bend)).normalize();
  aim(lower,wrist,world(lower).add(lowerDir));return {elbow:world(lower),wrist:world(wrist)}
 }
 function fingertip(side,digit){
  const end=bones.get(side+'Hand'+digit+'4');if(end)return {point:world(end),proxy:false};
  const a=bones.get(side+'Hand'+digit+'2'),b=bones.get(side+'Hand'+digit+'3');if(!a||!b)return null;
  const tip=world(b);return {point:tip.clone().add(tip.clone().sub(world(a)).multiplyScalar(.65)),proxy:true};
 }
 // Bounded two-digit CCD: preserve authored curl and minimize error to the requested gap.
 function opposeThumb(side,weight,targetGap=0){
  if(weight<=.05)return;const identity=new T.Quaternion(),limit=.16*weight,base=new Map();
  for(const digit of ['Thumb','Index'])for(let j=1;j<=3;j++){const b=bones.get(side+'Hand'+digit+j);if(b)base.set(b,b.quaternion.clone())}
  for(let i=0;i<2;i++)for(const digit of ['Thumb','Index'])for(const j of [3,2,1]){
   const other=digit==='Thumb'?'Index':'Thumb',b=bones.get(side+'Hand'+digit+j),tip=fingertip(side,digit),goal=fingertip(side,other);if(!b||!tip||!goal)continue;
   const target=pinchContactTarget(tip.point.toArray(),goal.point.toArray(),targetGap,new T.Vector3(digit==='Thumb'?1:-1,0,0).applyQuaternion(hands[side].hand.getWorldQuaternion(new T.Quaternion())).toArray());if(!target)continue;
   const origin=world(b),from=tip.point.clone().sub(origin),to=V(target).sub(origin);if(from.lengthSq()<1e-9||to.lengthSq()<1e-9)continue;
   const old=b.quaternion.clone(),error=Math.abs(tip.point.distanceTo(goal.point)-targetGap);if(error<.001*root.scale.x)continue;
   const q=new T.Quaternion().setFromUnitVectors(from.normalize(),to.normalize()),angle=q.angleTo(identity),delta=identity.clone().slerp(q,Math.min(1,limit/Math.max(.001,angle))),parent=b.parent.getWorldQuaternion(new T.Quaternion());
   b.quaternion.premultiply(parent.clone().invert().multiply(delta).multiply(parent)).normalize();
   const actual=fingertip(side,digit);if(!actual||Math.abs(actual.point.distanceTo(goal.point)-targetGap)>error+1e-8||b.quaternion.angleTo(rest.get(b).q)>1.55||b.quaternion.angleTo(base.get(b))>.33*weight)b.quaternion.copy(old);
  }
 }
 function poseHand(side,style,yaw,target=null,weight=1,digits=null,layer=null,targetGap=0,lecture=null){
  const h=hands[side];if(!h)return;const wrist=world(h.hand),elbow=world(bones.get(side+'ForeArm')),fore=unit(wrist.clone().sub(elbow),Y);
  const forward=Z.clone().applyAxisAngle(Y,yaw),up=Y.clone(),inward=new T.Vector3(side==='Left'?-1:1,0,0).applyAxisAngle(Y,yaw);
  // When a bent running forearm swings past straight ahead, projecting
  // forward onto the palm plane is singular. Use the actor's lateral axis.
  const lateralThumb=new T.Vector3(-1,0,0).applyAxisAngle(Y,yaw).cross(fore);
  const reference=(style==='run'||style==='wave')&&lateralThumb.lengthSq()>.01?lateralThumb:forward;
  let direction=fore.clone(),thumb=reference.clone();
  if(lecture&&style==='point'&&target){
   const toward=unit(target.clone().sub(wrist),fore),angle=fore.angleTo(toward);
   direction=unit(fore.clone().lerp(toward,Math.min(.60,.26/Math.max(.001,angle))),fore);
   thumb=up.clone().addScaledVector(forward,.36);
   if(thumb.clone().cross(direction).lengthSq()<.03)thumb=forward;
  }
  else if(lecture&&side==='Left'){
   // The speaker starts palm-up, turns the open palm to greet the audience
   // and recovers to the object. Keep a forward component at the zenith.
   direction=unit(fore.clone().lerp(up,.08),fore);
   const palm=forward.clone().addScaledVector(up,style==='wave'?.77*(1-lecture.wave):1.42);
   thumb=palm.cross(direction);
  }
  else if(lecture&&side==='Right'){
   const palm=inward.clone().addScaledVector(forward,-.83);
   thumb=palm.cross(direction).negate();
  }
  else if(style==='wave'){direction=unit(fore.clone().lerp(up,.16),fore);thumb=inward}
  else if(style==='lift'||style==='flip'){thumb=up.clone().cross(direction).multiplyScalar(side==='Left'?1:-1);if(style==='flip')thumb.negate();if(thumb.lengthSq()<.01)thumb=forward}
  else if(style==='show'||style==='explain'){
   direction=unit(fore.clone().lerp(forward,.10),fore);
   // Palm = direction × thumb, with opposite handedness. Build from the
   // desired up/inward palm, not a reversed thumb that shows knuckles.
   const palm=up.clone().addScaledVector(inward,style==='show'?.38:.72);
   thumb=palm.cross(direction).multiplyScalar(side==='Left'?1:-1);
   if(thumb.lengthSq()<.01)thumb=forward;
  }
  else if(style==='point'&&target){const toward=unit(target.clone().sub(wrist),fore);const ang=fore.angleTo(toward);direction=unit(fore.clone().lerp(toward,Math.min(.25,.30/Math.max(.001,ang))),fore)}
  const relaxed=frame(fore,reference).multiply(h.basis.clone().invert()).multiply(h.restQ),wanted=frame(direction,thumb).multiply(h.basis.clone().invert()).multiply(h.restQ);
  wanted.copy(relaxed.slerp(wanted,weight));
  // Share axial rotation with the forearm instead of concentrating all pronation at the wrist.
  const lower=bones.get(side+'ForeArm'),now=h.hand.getWorldQuaternion(new T.Quaternion()),delta=wanted.clone().multiply(now.clone().invert()).normalize();
  if(delta.w<0){delta.x*=-1;delta.y*=-1;delta.z*=-1;delta.w*=-1}
  const along=delta.x*fore.x+delta.y*fore.y+delta.z*fore.z,twist=2*Math.atan2(along,delta.w),shared=T.MathUtils.clamp(twist*.80,-1.55,1.55),parent=lower.parent.getWorldQuaternion(new T.Quaternion());
  lower.quaternion.premultiply(parent.clone().invert().multiply(Q(fore,shared)).multiply(parent)).normalize();
  h.hand.quaternion.copy(h.hand.parent.getWorldQuaternion(new T.Quaternion()).invert().multiply(wanted)).normalize();
  for(const [bone,{axis,digit,j}] of h.fingerAxes){
   let base=T.MathUtils.lerp(fingerCurl('relax',digit,j),customFingerCurl(style,digit,j,digits),weight);
   if(lecture&&!digits){
    const curl=style==='point'?(digit==='Index'?0:.68):side==='Right'?.70:lecture.curl;
    base=T.MathUtils.lerp(base,fingerCurl('grip',digit,j),curl);
   }
   const angle=layer?T.MathUtils.lerp(base,customFingerCurl(style,digit,j,layer),layer[5]):base;
   bone.quaternion.copy(rest.get(bone).q).multiply(Q(axis,angle)).normalize()
  }
  if((style==='pinch'||style==='ok')&&!digits&&!(layer?.[5]>.001))opposeThumb(side,weight,targetGap);
 }
 function graspFrame(event,profile,origin){
  const side=event.side,h=hands[side];if(!h)return null;
  const wrist=h.hand,elbow=bones.get(side+'ForeArm'),actorHeight=root.scale.x*height,yaw=root.rotation.y;
  const weight=Math.max(.25,event.attach),shape=profile.style;
  const targetGap=shape==='pinch'&&Number.isFinite(profile.contactGap)?Math.max(0,profile.contactGap):0;
  poseHand(side,shape,yaw,null,weight,profile.digits,null,targetGap);
  const contact=()=>{const a=fingertip(side,'Thumb'),b=fingertip(side,'Index');if(shape==='pinch'&&a&&b)return a.point.clone().lerp(b.point,.5);return world(h.middle).lerp(world(wrist),.38).addScaledVector(new T.Vector3(0,1,0),profile.radius*.35)};
  const desired=V(event.phase==='release'?event.place:origin),before=contact();
  if(event.phase!=='hold'){
   const shift=desired.clone().sub(before).clampLength(0,actorHeight*.22).multiplyScalar(1-event.attach*.65),oldQ=wrist.getWorldQuaternion(new T.Quaternion());
   limb(side,world(wrist).add(shift),world(elbow).add(new T.Vector3(0,0,.06*actorHeight)));
   wrist.quaternion.copy(wrist.parent.getWorldQuaternion(new T.Quaternion()).invert().multiply(oldQ)).normalize();
  }
  const point=contact(),tipA=fingertip(side,'Thumb'),tipB=fingertip(side,'Index');
  const pinchGap=tipA&&tipB?tipA.point.distanceTo(tipB.point):null;
  diagnostics.grasp={object:event.object,side,phase:event.phase,attachment:event.attach,contact:point.toArray(),targetError:point.distanceTo(desired),pinchGap,targetPinchGap:shape==='pinch'?targetGap:null,pinchGapError:shape==='pinch'&&pinchGap!==null?Math.abs(pinchGap-targetGap):null,tipProxy:!!(tipA?.proxy||tipB?.proxy),proxy:true};
  diagnostics.handPose[side]=measureHand(side);
  return {point,rotation:wrist.getWorldQuaternion(new T.Quaternion()),tips:tipA&&tipB?[tipA.point.clone(),tipB.point.clone()]:null};
 }
 function handCollisionSamples(side,query){
  if(!query)return null;
  const probes=[];const push=(name,point)=>{if(point)probes.push({name,hit:query(point)})};
  for(const digit of ['Thumb','Index','Middle','Ring','Pinky']){
   for(let j=1;j<=3;j++){const b=bones.get(side+'Hand'+digit+j);if(b)push(digit+j,world(b))}
   push(digit+'Tip',fingertip(side,digit)?.point);
  }
  const h=hands[side];if(h){push('wrist',world(h.hand));push('palm',world(h.hand).lerp(world(h.middle),.5))}
  const capsules=[];if(query.capsule&&h){const H=root.scale.x*height;for(const digit of ['Thumb','Index','Middle','Ring','Pinky']){const joints=[1,2,3].map(j=>bones.get(side+'Hand'+digit+j)).map(b=>b?world(b):null);joints.push(fingertip(side,digit)?.point??null);for(let i=0;i<3;i++){const a=joints[i],b=joints[i+1];if(a&&b){const proxy=radiusFor(side+'Hand'+digit+(i+1),H*(digit==='Thumb'?.006:.0045)*(1-i*.15));const hit=query.capsule(a,b,proxy.radius);capsules.push({name:digit+(i+1),...proxy,distance:hit?.distance??null,surfaceOverlap:hit?.surfaceOverlap??null});push(digit+'Mid'+(i+1),a.clone().lerp(b,.5))}}}const a=world(h.hand),b=world(h.middle),proxy=radiusFor(side+'Hand',H*.012),hit=query.capsule(a,b,proxy.radius);capsules.push({name:'Palm',...proxy,distance:hit?.distance??null,surfaceOverlap:hit?.surfaceOverlap??null})}
  const depths=probes.map(p=>p.hit?.depth??null),known=depths.filter(Number.isFinite),overlaps=capsules.map(c=>c.surfaceOverlap).filter(Number.isFinite);
  return {fittedCapsuleCount:capsules.filter(c=>c.radiusSource==='weighted-rest-skin').length,capsuleCount:capsules.length,capsuleUnknown:capsules.length-overlaps.length,maxSurfaceOverlap:overlaps.length?Math.max(...overlaps):null,capsules,sampleCount:probes.length,unknown:depths.length-known.length,maxDepth:known.length?Math.max(...known):null,probes:probes.map((p,i)=>({name:p.name,depth:depths[i]}))};
 }
 function refineGraspContacts(side,targets,weight=1,query=null){
  const h=hands[side],digits=['Thumb','Index'];if(!h||!Array.isArray(targets)||targets.length!==2||!diagnostics.grasp)return null;
  const read=()=>digits.map(d=>fingertip(side,d)?.point??null),initial=read();if(initial.some(p=>!p))return null;
  const targetArrays=targets.map(p=>p.toArray()),before=contactResiduals(initial.map(p=>p.toArray()),targetArrays);if(!before)return null;
  const base=new Map(),identity=new T.Quaternion(),stepLimit=.12*T.MathUtils.clamp(weight,0,1),totalLimit=.25*T.MathUtils.clamp(weight,0,1);let corrections=0;const collisionBefore=handCollisionSamples(side,query);
  for(const digit of digits)for(let j=1;j<=3;j++){const b=bones.get(side+'Hand'+digit+j);if(b)base.set(b,b.quaternion.clone())}
  for(let sweep=0;sweep<3;sweep++)for(let i=0;i<2;i++)for(const j of [3,2,1]){
   const digit=digits[i],b=bones.get(side+'Hand'+digit+j),tip=fingertip(side,digit)?.point,goal=targets[i];if(!b||!tip||!goal)continue;
   const error=tip.distanceTo(goal),hit=query?.(tip);if(error<.0005*Math.max(root.scale.x,1e-6)&&!(hit?.depth>0))continue;
   const origin=world(b),from=tip.clone().sub(origin),to=(hit?.depth>0?V(hit.point).addScaledVector(V(hit.normal),.0001):goal.clone()).sub(origin);if(from.lengthSq()<1e-12||to.lengthSq()<1e-12)continue;
   const q=new T.Quaternion().setFromUnitVectors(from.normalize(),to.normalize()),angle=q.angleTo(identity),delta=identity.clone().slerp(q,Math.min(1,stepLimit/Math.max(angle,1e-8))),parent=b.parent.getWorldQuaternion(new T.Quaternion()),old=b.quaternion.clone();
   b.quaternion.premultiply(parent.clone().invert().multiply(delta).multiply(parent)).normalize();
   const next=fingertip(side,digit)?.point,nextHit=next&&query?.(next);if(!next||(hit?.depth!=null&&(nextHit?.depth==null||nextHit.depth>hit.depth+1e-9))||next.distanceTo(goal)>error+1e-9||b.quaternion.angleTo(rest.get(b).q)>1.55||b.quaternion.angleTo(base.get(b))>totalLimit)b.quaternion.copy(old);else corrections++;
  }
  const tips=read();if(tips.some(p=>!p))return null;
  const after=contactResiduals(tips.map(p=>p.toArray()),targetArrays),collisionAfter=handCollisionSamples(side,query);if(!after||after.total>before.total+1e-8||(collisionBefore?.maxDepth!=null&&(collisionAfter?.maxDepth==null||collisionAfter.unknown>collisionBefore.unknown||collisionAfter.maxDepth>collisionBefore.maxDepth+1e-9))||(collisionBefore?.maxSurfaceOverlap!=null&&(collisionAfter?.maxSurfaceOverlap==null||collisionAfter.capsuleUnknown>collisionBefore.capsuleUnknown||collisionAfter.maxSurfaceOverlap>collisionBefore.maxSurfaceOverlap+1e-9))){for(const [b,q] of base)b.quaternion.copy(q);return {tips:initial,before,after:before,corrections:0,collisionBefore,collisionAfter:collisionBefore,collisionFallback:true}}
  const gap=tips[0].distanceTo(tips[1]),g=diagnostics.grasp;g.contact=tips[0].clone().lerp(tips[1],.5).toArray();g.pinchGap=gap;g.pinchGapError=g.targetPinchGap==null?null:Math.abs(gap-g.targetPinchGap);diagnostics.handPose[side]=measureHand(side);
  return {tips,before,after,corrections,collisionBefore,collisionAfter,collisionFallback:false};
 }
 function measureHand(side){const h=hands[side],w=world(bones.get(side+'Hand')),e=world(bones.get(side+'ForeArm')),s=world(bones.get(side+'Arm'));if(!h)return null;
  const finger=world(h.middle).sub(w).normalize(),fore=w.clone().sub(e).normalize(),upper=e.clone().sub(s).normalize();const palmQ=h.hand.getWorldQuaternion(new T.Quaternion()).multiply(h.restQ.clone().invert());
  const restDir=new T.Vector3(0,1,0).applyQuaternion(h.basis),restThumb=new T.Vector3(1,0,0).applyQuaternion(h.basis),normal=restDir.cross(restThumb).normalize().multiplyScalar(side==='Left'?1:-1).applyQuaternion(palmQ);
  const curl={};for(const [bone,{digit,j}] of h.fingerAxes){if(j===2)curl[digit]=bone.quaternion.angleTo(rest.get(bone).q)}
  const a=fingertip(side,'Thumb'),b=fingertip(side,'Index');return {wristAngle:fore.angleTo(finger),elbowBend:upper.angleTo(fore),palmNormal:normal.toArray(),fingerCurl:curl,pinchGap:a&&b?a.point.distanceTo(b.point):null,tipProxy:!!(a?.proxy||b?.proxy)}
 }
 function aim(bone,child,goal){const a=world(bone),from=world(child).sub(a).normalize(),to=goal.clone().sub(a).normalize();if(from.lengthSq()<1e-10||to.lengthSq()<1e-10)return;const q=new T.Quaternion().setFromUnitVectors(from,to),parentQ=bone.parent.getWorldQuaternion(new T.Quaternion());bone.quaternion.premultiply(parentQ.clone().invert().multiply(q).multiply(parentQ)).normalize();}
 function limb(side,target,pole,leg=false){const upper=bones.get(side+(leg?'UpLeg':'Arm')),lower=bones.get(side+(leg?'Leg':'ForeArm')),hand=bones.get(side+(leg?'Foot':'Hand'));const a=world(upper),b=world(lower),c=world(hand);const l1=a.distanceTo(b),l2=b.distanceTo(c),minBend=.035,maxBend=leg?2.45:2.65,reach=bend=>Math.sqrt(l1*l1+l2*l2+2*l1*l2*Math.cos(bend)),delta=target.clone().sub(a),requested=delta.length();if(requested<1e-8)delta.copy(world(lower).sub(a));const limited=a.clone().add(delta.setLength(T.MathUtils.clamp(requested,reach(maxBend),reach(minBend))));const sol=twoBone(a.toArray(),limited.toArray(),pole.toArray(),[l1,l2]);aim(upper,lower,V(sol.points[1]));aim(lower,hand,V(sol.points[2]));const actual=world(hand);return {solver:'two-bone',error:actual.distanceTo(target),solvedError:sol.error,reachable:sol.reachable&&Math.abs(requested-limited.distanceTo(a))<.001,limited:Math.abs(requested-limited.distanceTo(a))>.001,iterations:sol.iterations,points:[world(upper).toArray(),world(lower).toArray(),actual.toArray()],target:target.toArray()}}
 // After the first rotation, remeasure links under the non-uniform parent
 // scales. Refine only small, reachable pin errors; never chase distant goals.
 function solvePin(side,goal,pole,leg,height){
  const pin=limb(side,goal,pole,leg);
  if(!pin.reachable||pin.error<=1e-7||pin.error>=height*.001)return pin;
  const next=limb(side,goal,pole,leg);
  next.iterations+=pin.iterations;
  return next;
 }
 function poseRaw(config,t,target,targets={},performance){
 for(const [bone,r] of rest){bone.quaternion.copy(r.q);bone.position.copy(r.p)}
 const take=config.take?sampleTake(config.take,t):null;
 const h=config.height,yaw=take?.yaw??config.yaw,forward=new T.Vector3(0,0,1).applyAxisAngle(new T.Vector3(0,1,0),yaw);
 const mode=take?.mode??config.motion,walk=mode==='walk'||mode==='run',wave=mode==='wave',jump=mode==='jump',elapsed=take?take.phase:walk?Math.max(0,t):0,speed=take?.mode==='run'?.65:h*.20,clock=take?.motionTime;
 // Library keys carry independent performance time. Their explicit in/out poses
 // blend through solvePose instead of re-closing every gesture at the clip edge.
 const style=naturalMotion(mode??'point',elapsed,clock===undefined?t:clock+.36,
  take?.actionTime??(wave?t%1.9:t),clock===undefined?config.take?.at(-1)?.time??10:Infinity);
 root.position.set(...(take?.position??config.position));if(!take&&walk)root.position.addScaledVector(forward,stageDistance(elapsed,h,speed));if(take&&jump)root.position.y+=h*.18*Math.sin(Math.PI*Math.min(1,take.actionTime/.9));root.rotation.set(0,yaw,0);root.scale.setScalar(h/height);
 // The short shins of this rig tuck behind the shell of the shorts under
 // a large swing. Keep the shoe clear of the hem on the bounded stage.
 if(clock!==undefined&&walk)style.swingLift=style.run?.035:.024;
 const gait=alanGait(config.take,take,style),step={};
 const anchors={},footQ={},stanceTargets={},stepOrigins={},duty=style.run?.42:.55;
 const support=new T.Vector3();let totalLoad=0;
 const speaker=take&&['wave','point','show','explain','idle'].includes(mode)&&config.speechAccent>0&&config.face?.speech?.length
  ?speakerBeat(config.face.speech,t,config.take.at(-1).time,config.speechAccent):null;
 for(const side of sideNames){
  const foot=bones.get(side+'Foot'),sidePhase=side==='Left'?0:.5;
  anchors[side]=world(foot);footQ[side]=foot.getWorldQuaternion(new T.Quaternion());
  if(speaker&&config.footLock>0&&!targets[side+'Foot'])stanceTargets[side]=anchors[side];
  if(!walk||!take)continue;
  if(gait){
   step[side]=gait.sampleFoot(side==='Left',bootProfile[side]);
   continue;
  }
  const origin=stepOrigins[side]=phaseAnchor(config.take,t,sidePhase);
  if(!origin)continue;
  const phase=(elapsed+sidePhase)%1;
  const offset=anchors[side].clone().sub(root.position).applyAxisAngle(Y,origin.yaw-yaw);
  const plant=V(origin.position).add(offset);
  if(phase<duty)stanceTargets[side]=plant;
  // Transfer weight over a fraction of the stride, independently of the
  // exact foot lock. In flight the remaining support fades toward neutral.
  const ramp=.18,release=Math.min(duty,.5);
  const load=T.MathUtils.smoothstep(phase,0,ramp)*(1-T.MathUtils.smoothstep(phase,release,release+ramp));
  support.addScaledVector(plant,load);totalLoad+=load;
 }
 // Lower the pelvis slightly to give the knees room to bend; all offsets reset on every seek.
 const hips=bones.get('Hips'),hip=world(hips);hip.y-=h*(walk?.035+.008*Math.cos(elapsed*4*Math.PI):.025);const accent=speaker?.stroke??(!walk&&!jump?speechAccent(config.face?.speech,t)*(config.speechAccent??0):0);
 // Replace the sharp |sin| cusp by a smooth step without lowering the peak.
 if(gait){
  hip.y=world(hips).y-gait.sink*h;
  hip.add(new T.Vector3(gait.sway*h,0,0).applyAxisAngle(Y,yaw));
 }else hip.y+=h*(walk?pelvisBounce(style.bob,elapsed):style.bob);
 if(!targets.Hips&&(speaker||accent))hip.add(new T.Vector3(h*(speaker ? .025*speaker.load : .018*accent),0,0).applyAxisAngle(Y,yaw));
 if(targets.Hips){hip.copy(V(targets.Hips));const base=world(hips);hip.sub(base).clampLength(0,h*.22).add(base)}
 if(!targets.Hips&&totalLoad>0){
  // Do not normalize fading weights back to a full foot of support.
  const delta=support.addScaledVector(hip,-totalLoad);delta.y=0;
  hip.add(delta.multiplyScalar(.12+.38*(config.balanceStrength??.25)).clampLength(0,h*.10));
 }
 hips.position.copy(hips.parent.worldToLocal(hip));
 const load=speaker?.load??0,nod=speaker?.nod??0;
 const audition=clock!==undefined;
 const lecturing=speaker&&mode!=='idle'||audition&&['wave','point','explain','show'].includes(mode);
 const phrase=reconstructedV10&&performance&&speaker&&(mode==='show'||mode==='explain')
  ?phraseGesture(config.face.speech,t,config.take.at(-1).time,config.speechAccent):null;
 const lecture=lecturing?{wave:style.gestureWeight,curl:.032+.018*Math.sin((clock??t)*3.4-.45)+(phrase?.curl??0)}:null;
 const breath=speaker ? .012*Math.sin(1.69*t-.9) : 0;
 // Look to the exhibit, then meet the audience as the greeting lifts.
 const attention=lecture&&wave&&!targets.Head ? 1-lecture.wave : 0;
 modelPose('Hips',Q(Y,style.hipYaw-.058*load).multiply(Q(Z,gait?.roll??0)));
 modelPose('Spine2',Q(Y,style.torsoYaw+.08*accent+.14*load).multiply(Q(X,style.lean-.07*accent+breath)).multiply(Q(Z,-.07*load-(gait?.roll??0)*1.2)));
 // Breathe *before* solving arm IK. A post-solve chest rotation moves pinned
 // hands away from their target even during a locked, motionless gesture.
 if(performance&&!targets.Hips){
  const chest=bones.get('Spine2')??bones.get('Spine');
  chest.quaternion.multiply(Q(X,performance.chest-(phrase?.lean??0))).normalize();
 }
 modelPose('Head',Q(Y,style.headYaw-.06*load+.235*attention).multiply(Q(X,-style.lean*.35+.095*nod-breath*.65-.055*attention)).multiply(Q(Z,.042*load)));
 const localOffset=(x,y,z)=>new T.Vector3(x*h,y*h,z*h).applyAxisAngle(new T.Vector3(0,1,0),yaw);
 const point=V(target),limbs={},contacts={};
 for(const side of ['Left','Right']){
  const sign=side==='Left'?1:-1,phase=(elapsed+(side==='Left'?0:.5))%1,stance=phase<duty;
  const foot=anchors[side].clone();
  let orientation=footQ[side];
  const rocker=targets[side+'Foot']?null:step[side];
  if(rocker){
   const {from,to,heading,pitch,dy,dz,travel}=rocker;
   const local=anchors[side].clone().sub(root.position);
   const anchor=f=>V(f.position).add(local.clone().applyAxisAngle(Y,f.yaw-yaw));
   foot.copy(anchor(from).lerp(anchor(to),travel));
   foot.add(new T.Vector3(0,dy*h,dz*h).applyAxisAngle(Y,heading));
   orientation=Q(Y,heading).multiply(Q(X,pitch)).multiply(Q(Y,-yaw)).multiply(footQ[side]);
   if(rocker.planted)stanceTargets[side]=foot;
  }else if(walk&&!targets[side+'Foot']){
   const a=stepOrigins[side],b=take?phaseAnchor(config.take,t,side==='Left'?0:.5,true):null;
   const stride=strideAt(phase,duty,a?.yaw??yaw,b?.yaw??yaw);
   if(a&&b){
    const local=anchors[side].clone().sub(root.position);
    const anchor=f=>V(f.position).add(local.clone().applyAxisAngle(Y,f.yaw-yaw));
    foot.copy(anchor(a).lerp(anchor(b),stride.travel));
   }else{
    // A free walk stops translating at the edge of the stage. Anchor to
    // the actual bounded path; linear extrapolation slides through the floor.
    const distance=time=>stageDistance(time,h,speed),start=elapsed-phase;
    const step=T.MathUtils.lerp(distance(start),distance(start+1),stride.travel);
    foot.addScaledVector(forward,step-distance(elapsed));
    if(stance)stanceTargets[side]=foot;
   }
   foot.y+=style.swingLift*h*stride.lift;
   // Hold the planted heading through root turns. Pitch about the actor's
   // transverse axis (not the world's X), then turn on the shortest arc.
   orientation=Q(Y,stride.heading).multiply(Q(X,-.16*stride.lift)).multiply(Q(Y,-yaw)).multiply(footQ[side]);
  }
  const footTarget=targets[side+'Foot']?V(targets[side+'Foot']):stanceTargets[side]??foot;
  const knee=world(bones.get(side+'UpLeg')).add(localOffset(sign*(rocker?.014:.03),-.08,.40));
  limbs[side+'Foot']=targets[side+'Foot']?solvePin(side,footTarget,knee,true,h):limb(side,footTarget,knee,true);
  const fb=bones.get(side+'Foot');
  fb.quaternion.copy(fb.parent.getWorldQuaternion(new T.Quaternion()).invert().multiply(orientation)).normalize();
  contacts[side]={...(rocker?{phase:rocker.contact,pitch:rocker.pitch}:{}),
   planned:!targets[side+'Foot']&&!jump&&(!walk||(rocker?rocker.planted:stance)),locked:!!stanceTargets[side]&&!targets[side+'Foot'],target:footTarget.toArray(),error:limbs[side+'Foot'].error};
  const baseArm=style.arms[side],arm=accent?{...baseArm,bend:baseArm.bend+.12*accent,forward:baseArm.forward+.07*accent}:baseArm,fk=armFK(side,arm,yaw),shoulder=world(bones.get(side+'Arm')),explicit=targets[side+'Hand'];
  // Automatic pointing is reach-limited; user-authored IK targets remain exact where reachable.
  let goal=explicit?V(explicit):null;
  if(!goal&&mode==='point'&&side==='Left'){const delta=point.clone().sub(shoulder),reach=shoulder.distanceTo(fk.elbow)+fk.elbow.distanceTo(fk.wrist);if(delta.lengthSq()>.0001)goal=fk.wrist.clone().lerp(shoulder.clone().add(delta.clampLength(reach*.52,reach*(lecture?.937:.88))),style.gestureWeight)}
  if(!goal&&mode==='think'&&side==='Right'){goal=fk.wrist.clone().lerp(world(bones.get('Head')).add(localOffset(-.045,-.035,.13)),style.gestureWeight)}
  if(!goal&&lecture&&wave){
   if(side==='Left'){
    const approach=shoulder.clone().add(localOffset(.207,.061+.012*accent,.057));
    const high=shoulder.clone().add(localOffset(.149+.019*Math.sin(take.actionTime*9),.147,.076));
    goal=approach.lerp(high,lecture.wave);
   }else{
    // Bend the other elbow beside the waist instead of mirroring the beat.
    goal=world(hips).add(localOffset(-.148,.044,.108));
   }
  }
  // Keep the open hand visible in front of the exhibit across the
  // point-to-explain blend. Do not aim it down the lens on the return cut.
  if(!goal&&lecture&&side==='Left'&&(mode==='show'||mode==='explain')){
   const rise=(audition ? .039 : phrase ? .007 : .014)*Math.sin(2.31*(clock??t)-.42)+.017*accent+(phrase?.rise??0);
   const reach=phrase?.forward??0;
   const open=mode==='show'?localOffset(audition?.235:.193,.024+rise,.076+reach):localOffset(.181,-.017+rise,.078+reach);
   goal=fk.wrist.clone().lerp(shoulder.clone().add(open),style.gestureWeight);
  }
  if(!goal&&audition&&side==='Right'&&(mode==='show'||mode==='explain')){
   // Give a demonstration two open hands; keep a single leading hand for a
   // lecture. Avoid pointing both forearms straight into the portrait lens.
   goal=mode==='show'?shoulder.clone().add(localOffset(-.22,.014-.029*Math.cos(2.15*clock),.081)):
     world(hips).add(localOffset(-.149,.049+.016*Math.sin(2.17*clock),.11));
  }
  if(!goal&&wave&&side==='Left'&&style.gestureWeight>.001){
   const raised=shoulder.clone().add(localOffset(.10+.025*Math.sin((take?.actionTime??t)*10),.14,.08));
   // Arc the hand in front of the elbow pole during lift/lower. A straight
   // chord through that pole reverses the forearm in just a couple frames.
   const w=style.gestureWeight;
   goal=fk.wrist.clone().lerp(raised,w).addScaledVector(forward,.09*h*4*w*(1-w));
  }
  if(!explicit&&['explain','show'].includes(mode)&&!config.handTracks?.[side]&&!config.handPose?.[side]){
   const strength=performanceBeat(config.performanceBeats?.[side],t);
   if(strength>0){
    const target=shoulder.clone().add(localOffset(.17*sign,-.025,.12));
    goal=(goal??fk.wrist.clone()).lerp(target,strength);
   }
  }
  if(goal){const pole=lecture&&!explicit?shoulder.clone().add(localOffset(.19*sign,-.065,.014)):wave&&side==='Left'?shoulder.clone().add(localOffset(.18,-.045,.04)):fk.elbow.clone().add(localOffset(sign*.05,-.035,-.015));limbs[side+'Hand']=explicit?solvePin(side,goal,pole,false,h):limb(side,goal,pole)}
  else limbs[side+'Hand']={solver:'natural-fk',error:0,solvedError:0,reachable:true,limited:false,iterations:0,points:[shoulder.toArray(),fk.elbow.toArray(),fk.wrist.toArray()],target:fk.wrist.toArray()};
  const override=config.handPose?.[side],automatic=explicit||override||(!wave&&side==='Right')?null:lecture;
  poseHand(side,override?.style??(explicit?'relax':arm.hand),yaw,mode==='point'?point:null,
   override?.weight??(explicit||automatic?1:style.gestureWeight),override?.digits??(!override&&!explicit?arm.digits:undefined),
   config.handTracks?.[side]?.length?sample(config.handTracks[side],t):null,0,automatic);
 }
 if(targets.Head){const head=bones.get('Head'),neck=world(head),direction=V(targets.Head).sub(neck);if(direction.lengthSq()>.0001){const current=new T.Vector3(0,0,1);
   // Mixamo's head joint may have a rolled bind frame: +Z in head-local
   // coordinates is not the character's forward axis. Keep legacy hosts opt-in.
   if(config.bindSpaceAim)current.applyQuaternion(restWorld.get(head).clone().invert());
   current.applyQuaternion(head.getWorldQuaternion(new T.Quaternion()));const delta=new T.Quaternion().setFromUnitVectors(current.normalize(),direction.normalize());const limited=new T.Quaternion().slerp(delta,Math.min(1,.85/Math.max(.001,delta.angleTo(new T.Quaternion()))));const parent=head.parent.getWorldQuaternion(new T.Quaternion());head.quaternion.premultiply(parent.clone().invert().multiply(limited).multiply(parent)).normalize();}}
 const controls=Object.fromEntries(['LeftHand','RightHand','LeftFoot','RightFoot','Hips','Head'].map(n=>[n,world(bones.get(n)).toArray()]));if(!targets.Head)controls.Head=world(bones.get('Head')).add(new T.Vector3(0,0,h*.17).applyQuaternion(bones.get('Head').getWorldQuaternion(new T.Quaternion()))).toArray();else controls.Head=targets.Head;
 diagnostics={...limbs.LeftHand,limbs,contacts,motion:mode??'point',takeTime:take?.time??null,rootPosition:root.position.toArray(),pelvis:world(hips).toArray(),controls};return diagnostics;
 }
 function solvePose(config,t,target,targets={},performance){
  const blend=motionBlend(config.take,t,config.blendDuration??.3);
  if(!blend)return poseRaw(config,t,target,targets,performance);
  if(reconstructedV10&&performance&&config.speechAccent>0){
   const speaking=['wave','point','show','explain','idle'];
   const mode=sampleTake(config.take,t).mode;
   if(speaking.includes(blend.from.mode)&&speaking.includes(mode))blend.weight=gestureTransitionWeight(blend.weight);
  }
  // Reconstruct the true outgoing pose instead of a one-key clip that
  // prematurely closes its gesture envelope and loses the stance history.
  poseRaw(config,blend.outgoingTime,target,targets,motionFaceCues(config,blend.outgoingTime));
  const old=new Map([...rest.keys()].map(b=>[b,{q:b.quaternion.clone(),p:b.position.clone()}]));
  const plants=diagnostics.contacts;
  const oldOffsetY=root.position.y-sampleTake(config.take,blend.outgoingTime).position[1];
  poseRaw(config,t,target,targets,performance);
  for(const [b,p] of old){b.quaternion.copy(p.q.clone().slerp(b.quaternion,blend.weight));b.position.copy(p.p.clone().lerp(b.position,blend.weight))}
  root.position.y=T.MathUtils.lerp(sampleTake(config.take,t).position[1]+oldOffsetY,root.position.y,blend.weight);
  for(const [name,limbData] of Object.entries(diagnostics.limbs)){
   const side=name.startsWith('Left')?'Left':'Right',leg=name.endsWith('Foot');
   const chain=[side+(leg?'UpLeg':'Arm'),side+(leg?'Leg':'ForeArm'),name];
   // Slerping two valid IK poses does not preserve a world-space pin. Project
   // it back before applying user-authored IK strength and bone overrides.
   if(targets[name]){
    const end=bones.get(name),rotation=end.getWorldQuaternion(new T.Quaternion());
    const solved=solvePin(side,V(targets[name]),world(bones.get(chain[1])),leg,config.height);
    end.quaternion.copy(end.parent.getWorldQuaternion(new T.Quaternion()).invert().multiply(rotation)).normalize();
    Object.assign(limbData,solved);
   }
   limbData.points=chain.map(n=>world(bones.get(n)).toArray());limbData.error=V(limbData.points[2]).distanceTo(V(limbData.target));
  }
  Object.assign(diagnostics,diagnostics.limbs.LeftHand,{blendFrom:blend.from.mode,blendWeight:blend.weight,rootPosition:root.position.toArray(),pelvis:world(bones.get('Hips')).toArray()});
  for(const n of ['LeftHand','RightHand','LeftFoot','RightFoot','Hips'])diagnostics.controls[n]=world(bones.get(n)).toArray();
  for(const side of sideNames){
   // A stationary speaker changes gestures, not supporting feet. Replant
   // after interpolation only when both solves agree on the same anchor.
   const c=diagnostics.contacts[side],old=plants[side];
   const keep=config.footLock>0&&c.locked&&old.locked&&V(c.target).distanceToSquared(V(old.target))<1e-12;
   c.planned=keep;c.locked=keep;c.error=diagnostics.limbs[side+'Foot'].error;
  }
  return diagnostics;
 }
 // Optional bounded wrist proxy correction. Explicit authored IK targets retain priority.
 function correctHandContacts(config,t,target,targets){
  const strength=config.collisionStrength??0;if(strength<=0)return;
  const h=config.height,head=world(bones.get('Head')),spine=world(bones.get('Spine2')??bones.get('Spine')),hips=world(bones.get('Hips')),front=Z.clone().applyAxisAngle(Y,root.rotation.y),proxies=[[head,head,h*.13],[hips,spine,h*.15]];
  const positions=Object.fromEntries(sideNames.map(side=>[side,world(bones.get(side+'Hand'))]));
  const results={corrections:0,remaining:0};
  for(const side of sideNames){
   if(targets[side+'Hand'])continue;
   const wrist=positions[side],other=positions[side==='Left'?'Right':'Left'],goal=wrist.clone();
   const otherSide=side==='Left'?'Right':'Left',otherElbow=world(bones.get(otherSide+'ForeArm')),otherShoulder=world(bones.get(otherSide+'Arm'));const colliders=[...proxies,[other,other,h*.065],[otherShoulder,otherElbow,h*.055],[otherElbow,other,h*.05]];for(const [a,b,radius] of colliders)goal.fromArray(capsuleCorrection(goal.toArray(),a.toArray(),b.toArray(),radius,front.toArray()));
   const elbowPoint=world(bones.get(side+'ForeArm')),mid=elbowPoint.clone().lerp(wrist,.5);for(const [a,b,radius] of proxies){const safe=V(capsuleCorrection(mid.toArray(),a.toArray(),b.toArray(),radius+h*.025,front.toArray()));goal.add(safe.sub(mid).clampLength(0,h*.045))}
   if(goal.distanceToSquared(wrist)>1e-8){
    goal.sub(wrist).clampLength(0,h*.12).multiplyScalar(strength).add(wrist);
    const elbow=world(bones.get(side+'ForeArm')),oldQ=bones.get(side+'Hand').getWorldQuaternion(new T.Quaternion());
    const solved=limb(side,goal,elbow.clone().addScaledVector(front,.03*h));
    const hand=bones.get(side+'Hand');hand.quaternion.copy(hand.parent.getWorldQuaternion(new T.Quaternion()).invert().multiply(oldQ)).normalize();
    diagnostics.limbs[side+'Hand']={...solved,collisionCorrected:true};positions[side]=world(hand);results.corrections++;
   }
   for(const [a,b,radius] of colliders){const actual=positions[side].toArray(),safe=capsuleCorrection(actual,a.toArray(),b.toArray(),radius,front.toArray());results.remaining=Math.max(results.remaining,Math.hypot(...safe.map((v,i)=>v-actual[i])))}
  }
  diagnostics.collision={...results,method:'bounded wrist and forearm capsule proxy',fullBody:false};
 }
 let previousFeet=null;
 function pose(config,t,target,targets={}){
  const performance=motionFaceCues(config,t);
  solvePose(config,t,target,targets,performance);
  correctHandContacts(config,t,target,targets);
  const ikWeight=config.ikWeight??1;if(ikWeight<1){for(const [bone,base] of rest){bone.quaternion.copy(base.q.clone().slerp(bone.quaternion,ikWeight));bone.position.copy(base.p.clone().lerp(bone.position,ikWeight))}}
  for(const tr of config.boneTracks??[]){const bone=bones.get(tr.bone);if(!bone)continue;const max=/Head|Neck/.test(tr.bone)?1.35:/Spine/.test(tr.bone)?1.1:Math.PI;const v=sample(tr.keys,t).map(x=>T.MathUtils.clamp(x,-max,max));bone.quaternion.multiply(new T.Quaternion().setFromEuler(new T.Euler(...v,'XYZ'))).normalize()}
  
  if((config.footLock??0)>0){for(const side of ['Left','Right']){const contact=diagnostics.contacts[side];if(!contact.locked)continue;const foot=bones.get(side+'Foot'),actual=world(foot),goal=actual.clone().lerp(V(contact.target),config.footLock),upper=bones.get(side+'UpLeg'),knee=world(bones.get(side+'Leg'));const footRotation=foot.getWorldQuaternion(new T.Quaternion());limb(side,goal,knee.distanceTo(world(upper))>.001?knee:world(upper).add(new T.Vector3(0,-.2,.4)),true);foot.quaternion.copy(foot.parent.getWorldQuaternion(new T.Quaternion()).invert().multiply(footRotation)).normalize();}}
  const gaze=config.face?.gaze??0,head= bones.get('Head');
  if(gaze>0&&!targets.Head){const pos=world(head),front=Z.clone().applyAxisAngle(Y,root.rotation.y),look=V(target).sub(pos);if(look.lengthSq()>.0001){
   const speech=config.face?.speech?.length?sample(config.face.speech,t):0;
   const incoming=gazeWeight(diagnostics.motion,t,speech);
   const amount=gaze*(diagnostics.blendFrom?T.MathUtils.lerp(gazeWeight(diagnostics.blendFrom,t,speech),incoming,diagnostics.blendWeight):incoming);
   const dir=front.clone().lerp(look.normalize(),amount).normalize(),delta=new T.Quaternion().setFromUnitVectors(front,dir),limited=new T.Quaternion().slerp(delta,Math.min(1,.45/Math.max(.001,delta.angleTo(new T.Quaternion())))),parent=head.parent.getWorldQuaternion(new T.Quaternion());head.quaternion.premultiply(parent.clone().invert().multiply(limited).multiply(parent)).normalize();diagnostics.autoHeadGaze=amount}}
  if(performance&&!targets.Head){
   head.quaternion.multiply(new T.Quaternion().setFromEuler(new T.Euler(...performance.head,'XYZ'))).normalize();
  }
  diagnostics.faceTarget=targets.Head??target;return measurePose(config,t,performance);
 }
 function motionFaceCues(config,time){
  // A clip-local body clock must not restart the independent facial track.
  time=config.faceTime??time;
  const f=config.face;
  if(reconstructedV11)return v11PerformanceAt(time,f,faceCapabilities.reconstructedV113);
  if(!reconstructedV9||!Number.isInteger(f?.performanceSeed))return null;
  if(reconstructedV10)return v10PerformanceAt(time,f.performanceSeed,f.speech);
  return v9PerformanceAt(time,f.performanceSeed,f.speech?.length?sample(f.speech,time):0);
 }
 const layerCache=new WeakMap();
 function applyFace(config,t,cues){
  t=config.faceTime??t;
  const f=config.face??{blink:false};
  const blink=f.blink===false?0:cues?.blink??blinkEnvelope(t);
  const mouthEnvelope=f.mouthSpeech?.length?f.mouthSpeech:f.speech;
  const speech=mouthEnvelope?.length?sample(mouthEnvelope,t):0;
  const visemes=f.visemes?.length?sample(f.visemes,t).map(v=>v*(mouthEnvelope?.length?speech:1)):null;
  const expression=f.expressionKeys?.length?sample(f.expressionKeys,t):null;
  const automatic=[f.expression==='happy'?.45:0,f.expression==='curious'?.3:0,0,0];
  const track=f.arkitTrack,weights=track?sample(track.keys,t):[];
  const explicit=track?Object.fromEntries(track.channels.map((name,i)=>[name,weights[i]])):{};
  const gaze=f.gaze??0,aim=gaze&&diagnostics.faceTarget;
  const look=aim?bones.get('Head').worldToLocal(V(aim)).normalize().multiplyScalar(gaze):new T.Vector3();
  if(aim&&config.bindSpaceAim)look.applyQuaternion(restWorld.get(bones.get('Head')));
  const controls={};
  const implicitEyeDrift=cues&&!config.targets?.Head&&!track?.channels?.some(k=>k.startsWith('eyeLook'))&&!Object.keys(f.controls??{}).some(k=>k.startsWith('iris')||k.startsWith('eyeLook'));
  if(implicitEyeDrift&&!faceCapabilities.gazeMeshes){look.x+=cues.eyeX*.13;look.y+=cues.eyeY*.10}
  if(f.controls)for(const [id,keys] of Object.entries(f.controls))controls[id]=sample(keys,t);
  if(f.oralAccents)applyOralAccents(f,t,faceCapabilities,controls);
  let layers=[];
  if(f.clips?.length){
   let prepared=layerCache.get(f);
   if(!prepared){
    prepared=f.clips.flatMap(item=>{
     const support=expressionSupport(faceCapabilities,item.preset,f);
     const keys=Object.fromEntries(Object.entries(support.weights).filter(([name])=>fitsFaceGroup(name,item.group)));
     return reconstructedV11?prepareV11Layers(item,keys):[{item,keys}];
    });
    layerCache.set(f,prepared);
   }
   layers=prepared.map(({item,keys})=>({strength:faceSegmentWeight(item,t),weights:keys})).filter(x=>x.strength>0);
  }
  // Local +X is Alan's left. Reuse the legacy iris curves as offsets
  // in morph space, but move each primitive only once on each axis.
  const dx=(controls.irisLeft??0)-(controls.irisRight??0)+(implicitEyeDrift?cues.eyeX*.31:0);
  const dy=(controls.irisUp??0)-(controls.irisDown??0)+(implicitEyeDrift?cues.eyeY*.22:0);
  if(reconstructedV11&&faceCapabilities.gazeMeshes){look.x+=dx;look.y+=dy}
  const {drivenCount,applied}=driveFaceChannels(faceRig,{blink,expression:expression??automatic,serious:f.expression==='serious',
   speech,visemes,explicit,controls,layers,lookX:look.x,lookY:look.y});
  for(const {o,base,axes=0} of gazeMeshes){
   o.position.copy(base);
   if(axes===3)continue;
   if(aim&&o.parent){
    if(!o.geometry.boundingBox)o.geometry.computeBoundingBox();
    const center=o.geometry.boundingBox.getCenter(new T.Vector3()).applyQuaternion(o.quaternion).add(base);
    const local=o.parent.worldToLocal(V(aim)).sub(center).normalize();
    o.position.x+=local.x*.004*gaze;o.position.y+=local.y*.002*gaze;
   }
   if(dx||dy){
    o.position.x=base.x+T.MathUtils.clamp(o.position.x-base.x+dx*.004,-.004,.004);
    o.position.y=base.y+T.MathUtils.clamp(o.position.y-base.y+dy*.002,-.002,.002);
   }
   if(axes&1)o.position.x=base.x;
   if(axes&2)o.position.y=base.y;
  }
  diagnostics.face={...faceCapabilities,canBlink:faceCapabilities.blink,canGaze:faceCapabilities.gaze,
   blink,speechCue:speech,expression:f.expression??'neutral',gaze,mouthSynchronized:false,expressionTrack:!!(expression||f.controls||layers.length),
   expressionLayerCount:layers.length,reconstructedV9,naturalPerformance:!!cues,
   expressionWeights:expression,visemeDriven:!!visemes&&faceCapabilities.mouth,visemeWeights:visemes,
   headLookAt:!!config.targets?.Head,eyeGazeApplied:!!(aim&&faceCapabilities.gaze||faceCapabilities.gazeMeshes&&(controls.irisLeft||controls.irisRight||controls.irisUp||controls.irisDown)),
   applied,
   trackCount:weights.length,drivenCount};
 }
 function measurePose(config,t,performance=motionFaceCues(config,t)){
  wardrobe.apply(config.wardrobe);diagnostics.wardrobeParts=[...wardrobe.parts];
  root.updateMatrixWorld(true);
  
  for(const [name,data] of Object.entries(diagnostics.limbs)){const side=name.startsWith('Left')?'Left':'Right',leg=name.endsWith('Foot'),chain=[side+(leg?'UpLeg':'Arm'),side+(leg?'Leg':'ForeArm'),name];data.points=chain.map(n=>world(bones.get(n)).toArray());data.error=V(data.points[2]).distanceTo(V(data.target))}
  Object.assign(diagnostics,diagnostics.limbs.LeftHand,{pelvis:world(bones.get('Hips')).toArray()});
  for(const n of ['LeftHand','RightHand','LeftFoot','RightFoot','Hips'])diagnostics.controls[n]=world(bones.get(n)).toArray();
  const feet={};for(const side of ['Left','Right']){const contact=diagnostics.contacts[side],actual=world(bones.get(side+'Foot')).toArray(),target=contact.target,prev=previousFeet?.feet[side],dt=t-(previousFeet?.time??t);
   // A rocker pins the heel or toe while the ankle moves. Only two flat
   // samples measure ankle slip; whole-sole contact is checked on the skin.
   const flat=contact.phase===undefined||contact.phase==='flat';
   const same=flat&&prev?.flat&&previousFeet?.config===config&&dt>0&&dt<=.25&&prev?.locked&&contact.locked&&Math.hypot(...target.map((v,i)=>v-prev.target[i]))<.001;
   feet[side]={actual,target,flat,locked:!!contact.locked,anchorError:contact.locked?Math.hypot(actual[0]-target[0],actual[2]-target[2]):null,slipSpeed:same?Math.hypot(actual[0]-prev.actual[0],actual[2]-prev.actual[2])/dt:null};
   contact.error=V(actual).distanceTo(V(target));
  }
  previousFeet={config,time:t,feet};diagnostics.footSlip=feet;diagnostics.handPose=Object.fromEntries(sideNames.map(side=>[side,measureHand(side)]));diagnostics.motionEngine='alan-3d-natural-fk-ik';applyFace(config,t,performance);diagnostics.bones=[...bones].map(([name,bone])=>({name,position:world(bone).toArray()}));updateSkeleton();return diagnostics;
 }
 function capturePose(){return {root:root.position.clone(),rotation:root.quaternion.clone(),scale:root.scale.clone(),bones:new Map([...rest.keys()].map(b=>[b,{q:b.quaternion.clone(),p:b.position.clone()}]))}}
 function restorePose(p){root.position.copy(p.root);root.quaternion.copy(p.rotation);root.scale.copy(p.scale);for(const [b,v] of p.bones){b.quaternion.copy(v.q);b.position.copy(v.p)}}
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
   for(const [name,b] of bones){if(l.mask==='hands'&&!/Hand(?:Thumb|Index|Middle|Ring|Pinky)/.test(name))continue;if(l.mask==='upper'&&!/Spine|Neck|Head|Shoulder|Arm|Hand/.test(name))continue;if(l.mask==='lower'&&!/Hips|Leg|Foot|Toe/.test(name))continue;const n=next.bones.get(b),bw=blend*(l.boneWeights?.[name]??1);if(l.mode==='add'){const r=reference.bones.get(b);const q=r.q.clone().invert().multiply(n.q);b.quaternion.multiply(new T.Quaternion().slerp(q,bw)).normalize();b.position.addScaledVector(n.p.clone().sub(r.p),bw)}else{b.quaternion.slerp(n.q,bw);b.position.lerp(n.p,bw)}}
   accumulated=capturePose();
  }
  restorePose(accumulated);diagnostics=baseDiagnostics;diagnostics.rootPosition=root.position.toArray();diagnostics.nla={referenceCacheHits:referenceHits,layers:layers.map(l=>({weight:l.weight??1,mode:l.mode??'replace',mask:l.mask??'all'}))};
  // Mixed poses have no single stance guarantee; report anchor error but do not infer velocity across mixed samples.
  previousFeet=null;return measurePose(base.config,base.time);
 }
 function updateSkeleton(){diagnostics.skeleton=[];for(const bone of bones.values()){if(bone.parent?.isBone)diagnostics.skeleton.push([world(bone.parent).toArray(),world(bone).toArray()])}const feet=Object.values(diagnostics.contacts).filter(c=>c.planned).map(c=>c.target);const center=feet.length?feet.reduce((a,p)=>a.add(V(p)),new T.Vector3()).divideScalar(feet.length):null;const pelvis=V(diagnostics.pelvis);diagnostics.balance={pelvis:diagnostics.pelvis,support:feet,center:center?.toArray()??null,horizontalError:center?Math.hypot(pelvis.x-center.x,pelvis.z-center.z):null,estimated:true};}
 // Optional last pass for hosts adding FK/gesture layers after the solve.
 // Preserve authored wrist/foot orientation; never stretch a link to reach.
 function reprojectPins(targets,poles={}){
  for(const [name,xyz] of Object.entries(targets)){
   if(!/^(Left|Right)(Hand|Foot)$/.test(name))continue;
   const side=name.startsWith('Left')?'Left':'Right',leg=name.endsWith('Foot');
   const end=bones.get(name),q=end.getWorldQuaternion(new T.Quaternion());
   const pole=poles[name]?V(poles[name]):world(bones.get(side+(leg?'Leg':'ForeArm')));
   solvePin(side,V(xyz),pole,leg,height*root.scale.x);
   end.quaternion.copy(end.parent.getWorldQuaternion(new T.Quaternion()).invert().multiply(q)).normalize();
  }
 }
 // Expose copies only; editor operations cannot mutate the bind pose or rig topology.
 function gripPose(side,amount,digit){
  const output={};
  for(const [bone,finger] of hands[side].fingerAxes){
   if(digit&&finger.digit!==digit)continue;
   const angle=T.MathUtils.lerp(fingerCurl('open',finger.digit,finger.j),fingerCurl('fist',finger.digit,finger.j),amount);
   output[side+'Hand'+finger.digit+finger.j]=rest.get(bone).q.clone().multiply(Q(finger.axis,angle)).normalize();
  }
  return output;
 }
 return {root,skins,pose,poseLayers,reprojectPins,gripPose,
  bootProfile:side=>({...bootProfile[side]}),graspFrame,refineGraspContacts,handCollisionSamples,faceCapabilities,wardrobe,dispose(){wardrobe.dispose();root.removeFromParent();for(const m of ownedMaterials)m.dispose();for(const g of ownedGeometry)g.dispose();for(const s of ownedSkeletons)s.dispose();root.clear()},get diagnostics(){return diagnostics}};
}
