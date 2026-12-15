import {applyV11Material,v11Body,v11Eye} from './v11-portrait-material.mjs';
import {isReconstructedAlan} from './presenter-finish.mjs';

// The workbench owns these cloned material variants. The author's geometry,
// maps, V9 reference, physical catchlight meshes and export scene stay intact.
// The rest-space varying and skin gate are supplied by presenter-finish.mjs.
const complexion=`
 #ifdef ALAN_RECONSTRUCTED
  float studioFace = alanSkin * alanFace * front;
  float bridge = 1.0-smoothstep(.007,.024,length((ap.xy-vec2(.0,.722))*vec2(1.,.75)));
  float flush = clamp(.7*blush+.32*bridge,.0,1.);
  diffuseColor.rgb *= mix(vec3(1.),vec3(1.018,1.003,1.012)
    *mix(vec3(1.),vec3(1.05,.93,.92),flush),studioFace);
  roughnessFactor = mix(roughnessFactor,.565-.058*bridge+.025*blush,studioFace);
  #ifndef ALAN_LID
   // A crossed weave on the cap only. Fade each axis before it aliases in
   // thumbnails or in a grazing view. The signature and eyes are not cloth.
   float twillMask = fabric * smoothstep(.817,.861,ap.y);
   vec2 weave = vec2(vAlanRest.x+.36*vAlanRest.z,vAlanRest.y-.62*vAlanRest.z)*vec2(164.,152.);
   vec2 resolved = 1.0-smoothstep(vec2(.16),vec2(.46),fwidth(weave));
   float fiber = dot(resolved,sin(6.2831853*weave))*.5;
   diffuseColor.rgb += twillMask * (vec3(.0028,.0034,.0052)+diffuseColor.rgb*.115*fiber);
   roughnessFactor = mix(roughnessFactor,.705+.054*fiber,twillMask);
  #endif
 #endif
`;
// Bounded soft return from the existing direct light, not volumetric SSS.
const softReturn=`
 #ifdef ALAN_RECONSTRUCTED
  outgoingLight += studioFace * diffuseColor.rgb * wrap * vec3(.082,.036,.018);
 #endif
`;
// Suppress broad white reflections on light-facing dark surfaces. Leave the
// authored catchlight geometry exactly as supplied, including its emissive.
const eyeResponse=`
 vec3 cornealSum = reflectedLight.directSpecular + reflectedLight.indirectSpecular;
 float glare = max(0.,dot(cornealSum,vec3(.21,.72,.07))-.034);
 float balance = 1./(1.+5.*glare);
 reflectedLight.directSpecular *= balance;
 reflectedLight.indirectSpecular *= balance;
`;

function variant(mesh,v11,bareHead){
 const base=mesh.material;
 if(!base?.isMeshStandardMaterial)return;
 const skin=isReconstructedAlan(mesh)||base.name==='Alan_V7_SoftLid'&&/^Alan_Lid(Upper|Lower)_[LR]$/.test(mesh.name);
 const cavity=v11&&mesh.isSkinnedMesh&&base.name==='Alan_OralInterior';
 if(!skin&&!cavity&&!(v11?v11Eye(base.name):/^Alan_V7_(IrisChestnut|IrisDarkRim|Pupil)$/.test(base.name)))return;
 const local=base.clone();
 const key=base.customProgramCacheKey()+(skin?'-v10-weave':'-v10-eye');
 local.customProgramCacheKey=()=>key;
 local.onBeforeCompile=(shader,renderer)=>{
  base.onBeforeCompile(shader,renderer);
  if(skin){
   shader.fragmentShader=shader.fragmentShader
    .replace('#include <metalnessmap_fragment>',complexion+'\n#include <metalnessmap_fragment>')
    .replace('#include <opaque_fragment>',softReturn+'\n#include <opaque_fragment>');
  }else if(!v11){
   shader.fragmentShader=shader.fragmentShader
    .replace('#include <aomap_fragment>','#include <aomap_fragment>\n'+eyeResponse);
  }
 };
 if(v11)applyV11Material(local,skin,bareHead);
 return {mesh,base,local};
}

export function createPortraitSurfaces(){
 let subject=null,body=null,active=false;
 const bareHead={value:0};
 const materials=[];
 function restore(){
  if(!active)return;
  for(const {mesh,base} of materials)mesh.material=base;
  active=false;
 }
 function dispose(){
  restore();
  for(const {local} of materials)local.dispose();
  materials.length=0;subject=body=null;
 }
 function enable(actor){
  if(!actor.faceCapabilities?.reconstructedV9||!actor.skins.some(o=>
    isReconstructedAlan(o)&&(o.userData.alanFacialRevision===10||o.parent?.userData?.alanFacialRevision===10)))return;
  if(subject!==actor){
   dispose();subject=actor;body=v11Body(actor);
   actor.root.traverse(o=>{
    const entry=o.isMesh&&variant(o,!!body,bareHead);
    if(entry)materials.push(entry);
   });
  }
  bareHead.value=body?.userData?.alanCapHidden===true?1:0;
  for(const {mesh,local} of materials)mesh.material=local;
  active=true;
 }
 return {enable,restore,dispose};
}
