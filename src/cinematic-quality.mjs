import {MATERIALS} from './render-profiles.mjs';

// One immutable budget per device/tier; resolution remains a separate control.
const profiles = new Map([
 ['edit',    {shadow:0,mobileShadow:0,depthSamples:0}],
 ['preview', {shadow:1024,mobileShadow:512,depthSamples:8}],
 ['final',   {shadow:2048,mobileShadow:1024,depthSamples:16}],
]);
for(const p of profiles.values())Object.freeze(p);
export function qualitySettings(quality){
 const profile=profiles.get(quality);
 if(!profile)throw Error('请选择实时编辑、高质量预览或最终渲染');
 return profile;
}
export function createCinematicQuality(mobile,onChange){
 let active=mobile?'edit':'preview';
 return Object.freeze({
  quality:()=>active,
  setQuality(value){
   qualitySettings(value);
   if(value!==active){active=value;onChange(value)}
   return active;
  }
 });
}

// Artistic material classes, not a claim about manufacturing. Generic solids can
// have arbitrary IDs (even "die"); never infer an electronic part from those.
function profileFor(template,o){
 if(template==='recipe'||!template)return o.metalness>.48?'metal':'plastic';
 if(o.id==='body'){
  if(template==='pcb')return 'pcb';
  if(template==='resistor')return 'ceramic';
  if(template==='connector'||template==='capacitor')return 'plastic';
  return 'package';
 }
 if(/^(die|freewheel)$/.test(o.id))return 'silicon';
 if(/^(trace|turn|clip)/.test(o.id))return 'copper';
 if(/^pad/.test(o.id))return template==='pcb'?'gold':'solder';
 if(/^(tab|base|thermal|vent|plate)$/.test(o.id))return 'metal';
 if(/^(key|cover|seal|band|dot|film)$/.test(o.id))return 'plastic';
 if(o.id==='ceramic')return 'ceramic';
 return 'solder';
}

// Author defaults only when building a new shot. Never run on loading a project
// or on every frame. Allow explicit overrides, including zero-valued effects.
export function applyCadFilm(ir){
 const template=ir.cad?.sculta?.template;
 for(const o of ir.objects){
  if(o.shape!=='mesh'||o.material)continue;
  const profile=profileFor(template,o);
  Object.assign(o,MATERIALS[profile],{material:profile});
  o.detail??=profile==='package'?.35:profile==='silicon'?.12:.24;
 }
 const focus=ir.objects.find(o=>o.id==='die')??ir.objects.find(o=>o.id==='body')??ir.objects[0];
 if(focus&&ir.cinema?.focus===undefined)ir.camera.autoFocus??=focus.id;
 ir.cinema={studio:true,shadow:true,environment:.8,exposure:1,focus:6,aperture:.07,
  vignette:.09,bloom:.065,fxaa:true,grade:.12,ssao:.32,lut:'neutral',...ir.cinema};
 return ir;
}

// Supply a render-only, local-coordinate projection for native CAD triangles.
// Never repack the engineering mesh: preserve the indexed faces, anchor points,
// imported UVs and mm measurements, and don't enlarge the serialized project.
export function surfaceUVs(positions,normals){
 const uv=new Float32Array(positions.length/3*2);
 for(let i=0,j=0;i<positions.length;i+=3){
  const x=Math.abs(normals[i]),y=Math.abs(normals[i+1]),z=Math.abs(normals[i+2]);
  const side=x>z&&x>y,top=!side&&y>z;
  uv[j++]=positions[i+(side?2:0)];
  uv[j++]=positions[i+(top?2:1)];
 }
 return uv;
}
