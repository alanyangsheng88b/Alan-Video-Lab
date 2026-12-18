import {isReconstructedAlan} from './presenter-finish.mjs';

// Never opt in by filename, forced "Ultra" quality, a target count, or a
// single revision on an unrelated submesh. The approved atlas uses the same
// 1 m rest space as the V9 lid and V10 speech rig.
export function v11Body(actor){
 if(!actor?.faceCapabilities?.reconstructedV9)return;
 return actor.skins?.find(mesh=>{
  const marked=(field,value)=>mesh.userData?.[field]===value||mesh.parent?.userData?.[field]===value;
  return isReconstructedAlan(mesh)&&marked('alanFacialRevision',10)&&marked('alanCharacterRevision',11);
 });
}


// The left edge of the approved nose island picks up a dark fringe from
// packed atlas padding. Its mirrored surface has normal peach albedo. Repair
// only the lost reflectance, before skin classification. Keep lighting,
// normals, nostril relief, the lip chart and separate sclera untouched.
const nasalAlbedo=`
 #if defined(ALAN_RECONSTRUCTED) && !defined(ALAN_LID)
  vec3 v11Nose = vec3(-vAlanRest.x, vAlanRest.yz);
  float v11Bridge = smoothstep(.742,.763,v11Nose.y);
  float v11Strip = smoothstep(.002,.005,v11Nose.x)
                 *(1.-smoothstep(.017,.020,v11Nose.x+.007*v11Bridge))
                 *smoothstep(.722,.725,v11Nose.y)*(1.-smoothstep(.763,.769,v11Nose.y))
                 *smoothstep(.094,.101,v11Nose.z)*(1.-smoothstep(.114,.119,v11Nose.z));
  // Preserve the tiny nostril seat. Its centre and taper are measured
  // from the unaffected opposite island; don't level the entire ala.
  vec3 v11Notch = (v11Nose-vec3(.00821,.72774,.11376))/vec3(.0027,.00135,.0026);
  v11Strip *= smoothstep(.10,1.,dot(v11Notch,v11Notch));
  vec3 v11Tint = mix(vec3(.734,.464,.266),vec3(.785,.52,.285),v11Bridge);
  diffuseColor.rgb += .973*v11Strip*max(v11Tint-diffuseColor.rgb,vec3(0.));
 #endif
`;


// A reversible correction to the legacy atlas' baked-in brim term. A cap
// change at the same playhead must affect the very next draw, without a
// material recompile. The real caster stays the responsibility of shadowMap.
const complexion=`
 #ifdef ALAN_RECONSTRUCTED
  float v11Uncovered = alanSkin * alanV11BareHead * brim;
  diffuseColor.rgb *= 1. + .32*v11Uncovered / max(.42,1.-.32*brim-.26*chin);

  // Smoother peach falloff at the tip of the nose, soft cheeks and ear.
  // The eyelids and face use the same rest-space mask, not a screen tint.
  float v11Ear = smoothstep(.115,.139,ap.x)*(1.-smoothstep(.025,.074,abs(ap.z)))
              * (1.-smoothstep(.027,.048,abs(ap.y-.712)));
  float v11Neck = smoothstep(.50,.55,ap.y) * (1.-smoothstep(.565,.66,ap.y)) * (1.-smoothstep(.043,.104,ap.x));
  diffuseColor.rgb *= 1.-.24*v11Neck*alanSkin;
  #ifdef ALAN_SCULPT_113
   // The base surface already owns the cheeks. Reserve the accent and
   // sharper specular lobe for the tip/ala and the thin rim of the ear.
   float v113Tip = bridge*front*(1.-smoothstep(.73,.754,ap.y));
   float v11Warmth = clamp(.75*v113Tip+.61*v11Ear,.0,1.) * alanSkin;
   diffuseColor.rgb *= mix(vec3(1.),vec3(1.065,.853,.857),v11Warmth);
   roughnessFactor = mix(roughnessFactor,.525,alanSkin*v113Tip);
  #else
  float v11Warmth = clamp(.48*blush+.34*bridge*front+.62*v11Ear,.0,1.) * alanSkin;
  diffuseColor.rgb *= mix(vec3(1.),vec3(1.052,.964,.942),v11Warmth);
  roughnessFactor = mix(roughnessFactor,.49,alanSkin*bridge*front);
  // Fine variation along the nose bridge without painting a fake highlight.
  roughnessFactor = mix(roughnessFactor,.53,alanSkin*blush);
  #endif
  #ifndef ALAN_LID
   // Filter before a thread is subpixel. Fixed in the atlas' unskinned
   // space, so a turning or speaking character doesn't swim in screen noise.
   // A low-contrast crossed stitch follows the dark cotton, not the logo.
   float v11Shirt = fabric * (1.-alanSkin) * smoothstep(.31,.37,ap.y)
                  * (1.-smoothstep(.591,.637,ap.y));
   vec2 v11UV = vec2(vAlanRest.x+.48*vAlanRest.z,vAlanRest.y-.33*vAlanRest.z);
   vec2 v11Thread = vec2(v11UV.x+.25*v11UV.y,v11UV.y-.25*v11UV.x)*vec2(201.,178.);
   vec2 v11Band = 1.-smoothstep(vec2(.14),vec2(.43),fwidth(v11Thread));
   float v11Yarn = .5*dot(cos(6.2831853*v11Thread),v11Band);
   diffuseColor.rgb += v11Shirt * (vec3(.0014,.0016,.0021)+diffuseColor.rgb*.125*v11Yarn);
   roughnessFactor = mix(roughnessFactor,.77+.052*v11Yarn,v11Shirt);
  #endif
 #endif
`;

// Derive a muted warm rim from incident light; no emission, screen halo,
// extra textures or extra draws. This is thin-surface wrap, not volume SSS.
const earScatter=`
 #ifdef ALAN_RECONSTRUCTED
  vec3 v11Thin = diffuseColor.rgb * wrap * vec3(.124,.044,.019);
  outgoingLight += alanSkin * v11Ear * v11Thin;
 #endif
`;

// Keep narrow wet glints but compress broad white glare on dark irises.
// No synthetic glint attached to the screen. Actual specular comes from the
// scene's softboxes and filtered environment, and the original catchlight
// mesh is never touched. Preserve the separation between limbus and pupil.
const wetEye=`
 vec3 v11Reflection = reflectedLight.directSpecular+reflectedLight.indirectSpecular;
 float v11Peak = max(0.,dot(v11Reflection,vec3(.2126,.7152,.0722))-.036);
 float v11Energy = 1./(1.+2.85*v11Peak);
 reflectedLight.directSpecular *= v11Energy;
 reflectedLight.indirectSpecular *= v11Energy;
`;

// Keep the actual catchlight geometry separate. Reduce the diffuse PMREM
// haze on the darker cornea but let a narrow moving softbox glint through.
const clearCornea=`
 float v113Glint = smoothstep(.04,.36,v11Peak);
 reflectedLight.directSpecular *= mix(.29,.58,v113Glint);
 reflectedLight.indirectSpecular *= .32;
`;

// The opaque interior receives the full rear studio strip at grazing angles.
// Attenuate only its direct bounce and specular return. Preserve real lip
// silhouette, occlusion, the authored glaze on the teeth and the tongue.
const cavityOcclusion=`
 reflectedLight.directDiffuse *= vec3(.58,.40,.40);
 reflectedLight.directSpecular *= .045;
 reflectedLight.indirectSpecular *= .12;
`;

export const v11Eye=name=>/^Alan_V7_(IrisChestnut|IrisDarkRim|Pupil|EyeIvory)$/.test(name);
export function applyV11Material(local,skin,bareHead,sculpt=false){
 const cavity=local.name==='Alan_OralInterior';
 const coat=sculpt&&v11Eye(local.name)&&local.name!=='Alan_V7_EyeIvory';
 const response=skin?'skin':cavity?'cavity':coat?'olive-cornea':'cornea';
 if(!skin&&!cavity){
  // Keep the original ivory color. Slightly green chestnut follows the
  // supplied art rather than replacing the iris with a flat colored disc.
  if(local.name==='Alan_V7_IrisChestnut'){
   if(coat){local.color.r*=.41;local.color.g*=1.03;local.color.b*=.57}
   else{local.color.r*=.79;local.color.g*=1.16;local.color.b*=.89}
  }
  local.roughness=local.name==='Alan_V7_EyeIvory'?.29:coat?.125:.205;
  local.metalness=0;
 }
 const key=local.customProgramCacheKey()+'-alan-v11-'+response;
 const prepare=local.onBeforeCompile;
 local.customProgramCacheKey=()=>key;
 local.onBeforeCompile=(shader,renderer)=>{
  prepare.call(local,shader,renderer);
  if(skin){
   // Do not emit references to varyings absent in a substitute shader.
   if(!shader.fragmentShader.includes('float studioFace =')||
      !shader.fragmentShader.includes('float alanSkin =')||
      !shader.fragmentShader.includes('vec3 wrap ='))return;
   shader.uniforms.alanV11BareHead=bareHead;
   shader.fragmentShader='uniform float alanV11BareHead;\n'+shader.fragmentShader
    .replace('#include <roughnessmap_fragment>',nasalAlbedo+'\n#include <roughnessmap_fragment>')
    .replace('#include <metalnessmap_fragment>',complexion+'\n#include <metalnessmap_fragment>')
    .replace('#include <opaque_fragment>',earScatter+'\n#include <opaque_fragment>');
  }else{
   shader.fragmentShader=shader.fragmentShader
    .replace('#include <aomap_fragment>','#include <aomap_fragment>\n'+(cavity?cavityOcclusion:coat?wetEye+clearCornea:wetEye));
  }
 };
}
