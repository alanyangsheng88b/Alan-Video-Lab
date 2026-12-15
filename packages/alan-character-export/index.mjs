import {inspectGLB, RELEASE, RIG, sha256} from '../alan-character-assets/index.mjs';
import {JOINTS, normalizeState} from '../alan-character-core/index.mjs';
import {check, read, seal, verify} from './codec.mjs';
import {bake} from './bake.mjs';

const FORMAT='alan-character-release/1', rigName=n=>n?.replace(/^mixamorig[:_]?/,'');
const fpsValues=[12,24,30,60];

async function write(actor,kind,{fps=30}={}){
  check(fpsValues.includes(fps),'支持 12、24、30 或 60 帧/秒');
  const bytes=actor.getSourceBytes();
  const sourceSha256=await sha256(bytes);
  const state=normalizeState(actor.getState());
  check(sourceSha256===RELEASE[state.quality],'模型已切换或来源不匹配，请重试');
  // update(delta) advances the SDK playhead by delta × speed. Standard
  // viewers start mixers at 1x; bake timestamps in wall-clock seconds.
  const duration=state.duration/state.speed;
  const meta={format:FORMAT,kind,sourceSha256,rig:RIG,state,duration,fps,
    frames:Math.ceil(duration*fps)+1};
  check(meta.frames<=3601,'片段过长，请缩短时长或降低采样帧率');
  const result=bake(read(bytes),actor,meta);
  const buffer=await seal(result.g,result.bin);
  // Check the precise downloadable artifact, not just the working rig.
  await inspectRelease(buffer);
  return buffer;
}

export const exportCharacterGLB=(actor,opts)=>write(actor,'character',opts);
export const exportAnimationGLB=(actor,opts)=>write(actor,'animation',opts);

function validateClip(json,meta){
  const clip=json.animations?.[0];
  check(json.animations?.length===1 && Array.isArray(clip.channels) &&
    clip.channels.length>=133 && clip.channels.length<=256 &&
    clip.samplers?.length===clip.channels.length,'缺少动画数据');
  const seen=new Set();
  for(const {target,sampler} of clip.channels){
    const n=json.nodes[target.node], path=target.path;
    const k=target.node+':'+path;
    check(n && !seen.has(k),'动画通道无效');seen.add(k);
    const s=clip.samplers[sampler], input=json.accessors[s.input], output=json.accessors[s.output];
    check(s.interpolation==='LINEAR' && input?.count===meta.frames &&
      input.type==='SCALAR' && input.min?.[0]===0 && Math.abs(input.max?.[0]-meta.duration)<1e-5 &&
      output?.count===meta.frames*(path==='weights'?json.meshes[n.mesh]?.extras?.targetNames?.length:1) &&
      output.type===({weights:'SCALAR',rotation:'VEC4',translation:'VEC3',scale:'VEC3'})[path],
      '动画帧与角色不匹配');
    for(const a of [input,output]){
      const view=json.bufferViews[a.bufferView];
      const width=({SCALAR:1,VEC3:3,VEC4:4})[a.type];
      check(a.componentType===5126 && view?.buffer===0 && view.byteLength===a.count*width*4 &&
        Number.isSafeInteger(view.byteOffset) && view.byteOffset>=0 && view.byteOffset%4===0 &&
        view.byteOffset+view.byteLength<=json.buffers[0].byteLength,'动画数据越界');
    }
  }
  const joints=new Set();
  for(const [index,n] of json.nodes.entries()){
    if(!JOINTS.includes(rigName(n.name)))continue;
    check(seen.has(index+':rotation')&&seen.has(index+':translation'),'动画缺少关键骨骼');
    joints.add(rigName(n.name));
  }
  check(joints.size===65,'动画骨骼不兼容');
  if(meta.kind==='character')check(clip.channels.some(c=>c.target.path==='weights'),'缺少形变动画');
  else check(!json.meshes && !json.skins && !json.images && !json.textures,'独立动作不能包含角色网格或纹理');
}

export async function inspectRelease(buffer){
  const {json}=await verify(buffer);
  const meta=json.asset.extras?.alanRelease;
  check(meta?.format===FORMAT && meta.rig===RIG && ['character','animation'].includes(meta.kind),
    '请使用工作室导出的角色或动作 GLB');
  const state=normalizeState(meta.state);
  check(meta.state?.schemaVersion===1 && meta.sourceSha256===RELEASE[state.quality] &&
    meta.duration===state.duration/state.speed && fpsValues.includes(meta.fps) &&
    meta.frames===Math.ceil(meta.duration*meta.fps)+1 && meta.frames<=3601,'资产版本或动作时长不兼容');
  validateClip(json,meta);
  // A clip-only GLB intentionally has neither a mesh nor a skin. Its 65
  // named targets are not misreported as a skinned character or 52 shapes.
  const facts=inspectGLB(buffer);
  if(meta.kind==='character')check(facts.bones===65 && facts.morphs===52,'角色蒙皮或面部通道不兼容');
  return {kind:meta.kind,state,sha256:await sha256(buffer),sourceSha256:meta.sourceSha256,
    bytes:buffer.byteLength,bones:facts.bones,morphs:facts.morphs,triangles:facts.triangles,
    clips:facts.animations,animatedJoints:65,frames:meta.frames,fps:meta.fps};
}

export async function restoreRelease(actor,buffer){
  const report=await inspectRelease(buffer);
  // Never evaluate untrusted glTF extras, dereference URLs or replace the
  // signed-off source rig. The SDK checks the canonical SHA again on load.
  const state=report.state;
  if(report.kind==='animation'){
    // Apply performance and facial keys without replacing outfit/placement.
    const {quality,wardrobe,position,rotation,material}=actor.getState();
    await actor.restoreState({...state,quality,wardrobe,position,rotation,material});
  }else await actor.restoreState(state);
  return report;
}

export async function exportReleaseZIP(actor,opts){
  // A host must freeze edits/transport until the Promise settles. Validate
  // both views below so a racing source switch cannot silently mix releases.
  const {archive}=await import('./package.mjs');
  const full=await exportCharacterGLB(actor,opts), clip=await exportAnimationGLB(actor,opts);
  return archive(full,clip,await inspectRelease(full),await inspectRelease(clip));
}
