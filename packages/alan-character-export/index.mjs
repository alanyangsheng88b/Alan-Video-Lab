import {inspectGLB, RELEASE, RIG, sha256} from '../alan-character-assets/index.mjs';
import {JOINTS, normalizeState} from '../alan-character-core/index.mjs';
import {check, read, seal, verify} from './codec.mjs';
import {bake} from './bake.mjs';
import {archive,openPackage,validateVersion} from './package.mjs';
import {closeLocalCatalog} from '../alan-character-assets/index.mjs';
import {loadCharacter} from '../alan-character-runtime/index.mjs';
import {Group} from 'three';

const FORMAT='alan-character-release/1', rigName=n=>n?.replace(/^mixamorig[:_]?/,'');
const fpsValues=[12,24,30,60];

// A bounded declarative recipe, never a URI or imported scene graph.
// Keep legacy actor-only publications byte/shape compatible.
async function readScene(input,duration){
  const {normalizeScene}=await import('../alan-character-command/index.mjs');
  return normalizeScene(input,duration);
}

async function write(actor,kind,{fps=30,sceneData}={}){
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
  let writeProps,plan;
  if(sceneData!==undefined){
    const recipe=await readScene(sceneData,state.duration);
    if(Object.keys(recipe.objects).length){
      plan=recipe;
      if(kind==='character')meta.sceneData=recipe;
      ({writeProps}=await import('../alan-character-interaction/index.mjs'));
    }
  }
  const result=bake(read(bytes),actor,meta,writeProps,plan);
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
  let sceneData;
  if(meta.sceneData!==undefined){
    check(meta.kind==='character','独立动作不能包含道具');
    sceneData=await readScene(meta.sceneData,state.duration);
    check(Object.keys(sceneData.objects).length,'无效的空道具清单');
  }
  validateClip(json,meta);
  // A clip-only GLB intentionally has neither a mesh nor a skin. Its 65
  // named targets are not misreported as a skinned character or 52 shapes.
  const facts=inspectGLB(buffer);
  if(meta.kind==='character')check(facts.bones===65 && facts.morphs===52,'角色蒙皮或面部通道不兼容');
  return {kind:meta.kind,state,...(sceneData?{sceneData}:{}),sha256:await sha256(buffer),sourceSha256:meta.sourceSha256,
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
    // An action-only import never overrides the receiving outfit or placement.
    // Retarget a copy. The returned inspection report must continue to
    // describe the exact release, not the receiver's outfit and placement.
    const timeline=state.timeline && structuredClone(state.timeline);
    if(timeline){
      timeline.tracks.wardrobe=[];
      for(const key of timeline.tracks.body) Object.assign(key.value,{position,rotation});
    }
    await actor.restoreState({...state,quality,wardrobe,position,rotation,material,...(timeline?{timeline}:{})});
  }else await actor.restoreState(state);
  return report;
}

export async function exportReleaseZIP(actor,opts){
  // A host must freeze edits/transport until the Promise settles. Validate
  // both views below so a racing source switch cannot silently mix releases.
  const version=validateVersion(opts?.version??(opts?.sceneData?'1.2.0':'1.1.0'));
  const full=await exportCharacterGLB(actor,opts), clip=await exportAnimationGLB(actor,opts);
  return archive(full,clip,await inspectRelease(full),await inspectRelease(clip),
    actor.getSourceBytes(),actor.manifest,version);
}

export async function inspectReleaseZIP(buffer,options){
  const {catalog,...result}=await openPackage(buffer,inspectRelease,options);
  if(catalog)closeLocalCatalog(catalog);
  return result;
}

export async function restoreReleaseZIP(actor,buffer,options){
  const {manifest,sha256}=await inspectReleaseZIP(buffer,options);
  await actor.restoreState(manifest.state);
  return {manifest,sha256};
}

export async function loadCharacterPackage(buffer,{scene,expectedSha256,signal}={}){
  const {manifest,sha256,catalog}=await openPackage(buffer,inspectRelease,{expectedSha256,signal});
  check(catalog,'V1.0 旧包不含离线源，请在有权访问原模型的工作室导入后重新发布');
  // Group the actor and props under a single portable root. External scenes
  // can place that root as usual; no dependency on the studio or its clock.
  const group=manifest.sceneData ? new Group() : null;
  let actor,fixtures;
  function sync(){if(fixtures)fixtures.update(manifest.sceneData,actor.getState().time)}
  function dispose(){
    fixtures?.dispose();fixtures=null;
    actor?.dispose();group?.removeFromParent();closeLocalCatalog(catalog);
  }
  try{
    actor=await loadCharacter({scene:group??scene,manifest:catalog,state:{...manifest.state,playing:false},signal});
    if(group){
      const {createInteraction}=await import('../alan-character-interaction/index.mjs');
      signal?.throwIfAborted();
      fixtures=createInteraction(group,actor);
      sync();
      scene?.add(group);
    }
    return {root:group??actor.root,manifest,sha256,actor,
      play(){actor.resume();sync()},pause:()=>actor.pause(),
      seek(t){actor.seek(t);sync()},update(dt){actor.update(dt);sync()},dispose};
  }catch(error){
    dispose();
    throw error;
  }
}
