import {MATERIALS} from './render-profiles.mjs';

// Rendering budgets, NOT output resolutions. Export always requests final,
// even if the operator is editing with auto enabled or with post-FX off.
const profiles = new Map([
 ['edit',    {shadow:0,mobileShadow:0,depthSamples:0,msaa:0}],
 ['preview', {shadow:1024,mobileShadow:512,depthSamples:8,msaa:0}],
 ['hd',      {shadow:1536,mobileShadow:768,depthSamples:12,msaa:2}],
 ['final',   {shadow:2048,mobileShadow:1024,depthSamples:16,msaa:4}],
]);
for(const p of profiles.values())Object.freeze(p);
export function qualitySettings(quality){
 const profile=profiles.get(quality);
 if(!profile)throw Error('请选择性能、均衡、高清或电影级');
 return profile;
}

// Detect only: the custom GLSL passes, section caps and readback currently
// use Three's WebGL2 pipeline. An available adapter is NOT a WebGPU render.
export async function probeWebGPU(gpu=globalThis.navigator?.gpu){
 const result=reason=>({backend:'webgl2',available:reason==='adapter-found',reason});
 if(typeof gpu?.requestAdapter!=='function')return result('no-api');
 try{return result(await gpu.requestAdapter()?'adapter-found':'no-adapter')}
 catch{return result('probe-failed')}
}

// Playback cost is wall time of a completed compositor frame (not GPU time).
// Auto is bounded to one adjacent tier, never cinematic. Avoid changing the
// film look on desktops under load or chasing a single seek, compile or resize.
export function createCinematicQuality(mobile,onChange=()=>{},device=globalThis.navigator){
 const low=!!mobile&&[device?.deviceMemory,device?.hardwareConcurrency].some(v=>v>0&&v<4);
 const floor=low?'edit':'preview',ceiling=low?'preview':'hd';
 let active=floor,auto=true,last=null,since=null,hits=0,blockedUntil=0;
 function reset(){
  hits=0;since=null;last=null;
 }
 function update(next,automatic){
  const changed=next!==active||automatic!==auto;
  active=next;auto=automatic;reset();
  if(changed)onChange(active);
  return active;
 }
 return Object.freeze({
  quality:()=>active,auto:()=>auto,probeWebGPU,
  setQuality(value){
   qualitySettings(value);
   return update(value,false);
  },
  setAuto(value){
   if(typeof value!=='boolean')throw Error('自动画质开关必须是布尔值');
   if(value!==auto){
    blockedUntil=0;
    update(value?floor:active,value);
   }
   return auto;
  },
  observe(ms,now){
   if(!auto||!Number.isFinite(ms)||ms<=0||!Number.isFinite(now)||now<blockedUntil)return active;
   if(last!==null&&(now<=last||now-last>1000))reset();
   // Include time between completed frames: a fast CPU submission alone
   // doesn't mean a queued GPU or a busy compositor has spare capacity.
   const dt=last===null?ms:Math.max(now-last,ms);
   last=now;
   const up=active===floor,fit=up?(ms<8&&dt<25):(ms>28||dt>44);
   if(!fit){hits=0;since=null;return active}
   since??=now;hits++;
   if(hits>=(up?72:16)&&now-since>=(up?4000:1500)){
    blockedUntil=now+6000;
    return update(up?ceiling:floor,true);
   }
   return active;
  }
 });
}

// Use only sample counts actually supported by BOTH color and depth. Bound
// extra multisample storage independently of the output size; if the GPU
// cannot fit it, retain the requested resolution, FXAA, DoF, AO and shading.
export function supportedSamples(gl,hdr){
 try{
  const list=format=>Array.from(gl.getInternalformatParameter(gl.RENDERBUFFER,format,gl.SAMPLES)??[]);
  const depth=list(gl.DEPTH_COMPONENT24);
  return list(hdr?gl.RGBA16F:gl.RGBA8).filter(n=>depth.includes(n)&&n>1).sort((a,b)=>b-a);
 }catch{return []}
}
export function postSamples({quality,mobile,hdr,width,height,support}){
 const count=qualitySettings(quality).msaa;
 const allowance=(mobile?24:112)*1024*1024;
 return support.find(n=>n<=count&&n*(hdr?12:8)*width*height<=allowance)??0;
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
