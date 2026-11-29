import * as T from 'three';
import {clone} from 'three/addons/utils/SkeletonUtils.js';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {twoBone} from './dynamics.mjs';
const V=a=>new T.Vector3(...a), world=o=>o.getWorldPosition(new T.Vector3());
let assetPromise;
export function loadAlan(){if(!assetPromise)assetPromise=new GLTFLoader().loadAsync(import.meta.env.BASE_URL+'models/Alan_textured.glb').catch(e=>{assetPromise=undefined;throw Error('大A模型加载失败：'+e.message)});return assetPromise}
export function createPresenter(gltf){
 const root=new T.Group(),model=clone(gltf.scene);root.add(model);const bones=new Map(),rest=new Map(),skins=[];
 model.traverse(o=>{if(o.isBone){bones.set(o.name.replace(/^mixamorig[:_]?/,''),o);rest.set(o,{q:o.quaternion.clone(),p:o.position.clone()})}if(o.isSkinnedMesh){skins.push(o);o.frustumCulled=false}});
 const required=['Hips','Spine','Head','LeftArm','LeftForeArm','LeftHand','RightArm','RightForeArm','RightHand'];if(!required.every(n=>bones.has(n))||!skins.length)throw Error('大A骨骼或蒙皮无效');
 model.updateMatrixWorld(true);const bounds=new T.Box3().setFromObject(model,true),height=bounds.max.y-bounds.min.y;if(!Number.isFinite(height)||height<.01)throw Error('大A模型尺寸无效');
 model.position.y-=bounds.min.y;let diagnostics=null;
 function aim(bone,child,goal){root.updateMatrixWorld(true);const a=world(bone),from=world(child).sub(a).normalize(),to=goal.clone().sub(a).normalize();if(from.lengthSq()<1e-10||to.lengthSq()<1e-10)return;const q=new T.Quaternion().setFromUnitVectors(from,to),parentQ=bone.parent.getWorldQuaternion(new T.Quaternion());bone.quaternion.premultiply(parentQ.clone().invert().multiply(q).multiply(parentQ)).normalize();root.updateMatrixWorld(true)}
 function arm(side,target,pole){const upper=bones.get(side+'Arm'),lower=bones.get(side+'ForeArm'),hand=bones.get(side+'Hand');const a=world(upper),b=world(lower),c=world(hand);const sol=twoBone(a.toArray(),target.toArray(),pole.toArray(),[a.distanceTo(b),b.distanceTo(c)]);aim(upper,lower,V(sol.points[1]));aim(lower,hand,V(sol.points[2]));const actual=world(hand);return {solver:'two-bone',error:actual.distanceTo(target),solvedError:sol.error,reachable:sol.reachable,iterations:sol.iterations,points:[world(upper).toArray(),world(lower).toArray(),actual.toArray()],target:target.toArray()}}
 function pose(config,t,target){for(const [bone,r] of rest){bone.quaternion.copy(r.q);bone.position.copy(r.p)}root.position.set(...config.position);root.rotation.set(0,config.yaw,0);root.scale.setScalar(config.height/height);bones.get('Spine').quaternion.multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),.012*Math.sin(t*2.2)));root.updateMatrixWorld(true);
 const scale=config.height,point=V(target),localPoint=(x,y,z)=>root.localToWorld(new T.Vector3(x,y,z));
 const right=world(bones.get('RightArm'));const relaxed=right.clone().add(new T.Vector3(-.035*scale,-.20*scale,.03*scale).applyAxisAngle(new T.Vector3(0,1,0),config.yaw));arm('Right',relaxed,localPoint(-.35,.25,-.25));
 diagnostics=arm('Left',point,localPoint(.35,.20,-.35));return diagnostics;
 }
 return {root,skins,pose,get diagnostics(){return diagnostics}};
}
