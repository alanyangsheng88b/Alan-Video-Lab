import {Vector3} from 'three';
import {isReconstructedAlan} from './presenter-finish.mjs';
import {createPortraitSurfaces} from './face-pro-surfaces.js';

// A studio's key follows the presenter (or the CAD camera target). A fractional
// texel shift between frames makes even motionless edges shimmer. Translate the
// key and its target together, only in the orthographic shadow plane. The
// caster direction, falloff, depth range and world transforms stay authored.
function offset(value,step){
 return Math.round(value/step)*step-value;
}

export function createProductionLook(){
 const surfaces=createPortraitSurfaces();
 const receivers=new WeakMap();
 // Use the stage key already rendered for the CAD and floor. The brim can
 // shade the face, but thin overlapping iris/teeth shells must not cast
 // silhouettes on each other. Never override props attached to the rig.
 function shadowSet(actor){
  if(!receivers.has(actor)){
   const entries=[];
   if(actor.skins.some(isReconstructedAlan))actor.root.traverse(mesh=>{
    if(!mesh.isMesh)return;
    const shell=isReconstructedAlan(mesh)||/^Alan_Lid(Upper|Lower)_[LR]$/.test(mesh.name);
    if(shell||/^Alan_(V7_|OralInterior|UpperTeeth_|LowerTeeth_|Tongue_)/.test(mesh.material?.name)){
     entries.push({mesh,shell,cast:false,receive:false});
    }
   });
   receivers.set(actor,entries);
  }
  return receivers.get(actor);
 }
 const position=new Vector3(),target=new Vector3();
 const back=new Vector3(),right=new Vector3(),up=new Vector3(),delta=new Vector3();
 function lockShadow(light){
  position.copy(light.position);target.copy(light.target.position);
  const {camera,mapSize}=light.shadow;
  const dx=(camera.right-camera.left)/(mapSize.x*camera.zoom);
  const dy=(camera.top-camera.bottom)/(mapSize.y*camera.zoom);
  if(!(dx>0&&dy>0&&Number.isFinite(dx+dy)))return;
  back.subVectors(position,target).normalize();
  right.crossVectors(camera.up,back);
  if(right.lengthSq()<1e-12)return;
  right.normalize();up.crossVectors(back,right);
  delta.copy(right).multiplyScalar(offset(target.dot(right),dx));
  delta.addScaledVector(up,offset(target.dot(up),dy));
  light.position.add(delta);light.target.position.add(delta);
 }
 // The same beauty path serves the timeline and export. Don't bake a review
 // material into the GLTF, change ID/depth passes, or clone maps each frame.
 function draw(actor,light,render){
  const v10=actor?.faceCapabilities?.reconstructedV10;
  const entries=light&&v10?shadowSet(actor):null;
  if(light)lockShadow(light);
  try{
   if(entries)for(const entry of entries){
    const {mesh,shell}=entry;
    entry.cast=mesh.castShadow;entry.receive=mesh.receiveShadow;
    mesh.receiveShadow=true;
    if(!shell)mesh.castShadow=false;
   }
   if(v10)surfaces.enable(actor);
   return render();
  }finally{
   surfaces.restore();
   if(entries)for(const {mesh,cast,receive} of entries){
    mesh.castShadow=cast;mesh.receiveShadow=receive;
   }
   if(light){
    light.position.copy(position);
    light.target.position.copy(target);
   }
  }
 }
 return {draw,dispose:surfaces.dispose};
}
