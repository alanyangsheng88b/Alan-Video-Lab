import {createArticulator} from '../alan-character-acting/articulation.mjs';
import {createRigEditor} from '../alan-character-rig/solver.mjs';
import {createPresenter} from '../../src/presenter.js';
import {v11ActingScene} from '../../src/v11-acting.mjs';
import {sampleState, JOINTS, CHANNELS} from '../alan-character-core/index.mjs';

// The solver uses absolute distances in the original 2.8-unit V11 stage.
// Render through a separate 1 / STAGE parent, never a modifier on the bones.
export const STAGE = 2.8;
const wardrobe = state => Object.fromEntries(Object.entries(state.wardrobe)
  .filter(([,value]) => value !== true)
  .map(([name,value]) => [name, value === false ? 'off' : 'studio']));

function trackedFace(state, preset, strength, base) {
  // Explicit asymmetric keys override, rather than add to a preset. The
  // existing V11 solver still applies its anatomical safety corrections.
  const channels = Object.keys(state.faceControls);
  const [x,y] = state.gaze;
  return {
    blink:true, gaze:state.targets.Head && !(x||y) ? .75 : 0, performanceSeed:base.performanceSeed,
    clips:[{id:'sdk', preset, intensity:strength, group:'all', start:0,
      duration:state.duration + 1e-4, entry:0, exit:0}],
    ...(channels.length ? {arkitTrack:{channels,
      keys:[{time:0, value:channels.map(k=>state.faceControls[k])}]}} : {}),
    ...(x || y ? {controls:{
      irisLeft:[{time:0,value:Math.max(0,x)}], irisRight:[{time:0,value:Math.max(0,-x)}],
      irisUp:[{time:0,value:Math.max(0,y)}], irisDown:[{time:0,value:Math.max(0,-y)}]
    }} : {})
  };
}

export function bindRig(lease) {
  let rig;
  try {
    rig = createPresenter(lease.gltf);
    const model = rig.root.children[0], bones = new Map(), moving = [rig.root];
    model.traverse(node => {
      if (node.isBone) bones.set(node.name.replace(/^mixamorig[:_]?/,''), node);
      if (node.isBone || node.morphTargetInfluences || /^Alan_(Iris|Pupil)/.test(node.name))
        moving.push(node);
    });
    if (bones.size!==65 || !JOINTS.every(key=>bones.has(key)) ||
        !CHANNELS.every(key=>rig.faceCapabilities.arkitChannels.includes(key)) ||
        !rig.faceCapabilities.reconstructedV11 || rig.wardrobe.parts.length!==5)
      throw Error('Alan: 角色缺少兼容的骨骼、表情或服装绑定');
    rig.wardrobe.useStableMask();
    const articulate=createArticulator(moving);
    const editor=createRigEditor(rig,bones,STAGE);

    function capture() {
      return moving.map(node => ({
        node, p:node.position.clone(), q:node.quaternion.clone(),
        weights:node.morphTargetInfluences?.slice()
      }));
    }
    function blend(previous, weight) {
      for (const {node,p,q,weights} of previous) {
        node.position.lerp(p,weight);
        node.quaternion.slerp(q,weight);
        if (weights) {
          const next = node.morphTargetInfluences;
          for (let i=0;i<weights.length;i++) {
            if (node.morphTargetDictionary?.wardrobeCapCompression===i) continue;
            next[i] += (weights[i]-next[i])*weight;
          }
        }
      }
    }

    const rough = new WeakMap();
    // A bounded cache prevents re-compiling both SceneIR recipes on every
    // crossfade frame. Never cache whole timelines, GLBs or evaluated bones.
    const recipes = new Map();
    function recipe(layer){
      const key=[layer.pose,layer.motion,layer.duration,layer.stride,layer.loop].join(':');
      if(!recipes.has(key)){
        const ir=v11ActingScene({...(layer.motion?{action:layer.motion}:{pose:layer.pose}),
          duration:layer.duration,stride:layer.stride,loop:layer.loop});
        if(recipes.size>=12) recipes.delete(recipes.keys().next().value);
        recipes.set(key,{base:ir.presenter,target:ir.objects.find(o=>o.id===ir.presenter.target).position});
      }
      return recipes.get(key);
    }
    let faceKey, faces;
    function evaluate(input, fade) {
      const s = input.keyframes.length || input.timeline ? sampleState(input,input.time) : input;
      const layers=(s.motionLayers??[s]).map(l=>({...recipe(l),time:l.time,weight:l.weight??1}));
      const {base}=layers[0];
      const costuming = wardrobe(s);
      const targets = editor.stageTargets(s.targets);
      const expressions=s.expressionLayers??[
        {id:s.expression,intensity:s.intensity},
        ...(s.expressionBlend?.intensity?[s.expressionBlend]:[])
      ];
      const signature=JSON.stringify([s.duration,expressions,s.gaze,s.faceControls,!!s.targets.Head,base.face.performanceSeed]);
      if(signature!==faceKey){
        const strength=Math.min(1,expressions.reduce((n,e)=>n+e.intensity,0));
        faces=expressions.map(e=>trackedFace(s,e.id,strength,base.face));
        faceKey=signature;
      }
      const solve=face=>{
        // Only the body clock is clip-local. Facial keys, blink, gaze and
        // speech stay on the master clock even when a body clip wraps.
        const configured=layers.map(({base,target,time,weight})=>({
          config:{...base,wardrobe:costuming,targets,bindSpaceAim:true,face,faceTime:s.time},
          time,weight,target,targets
        }));
        if(configured.length>1) rig.poseLayers(configured);
        else {
          const {config,time,target}=configured[0];
          rig.pose(config,time,target,targets);
        }
      };

      // Every solve occurs in the same canonical actor frame, independent of
      // parent scene scale/heading. No remove/add events or visible mutation.
      const parent = rig.root.parent;
      rig.root.parent = null;
      try {
        solve(faces[0]);
        let total=expressions[0].intensity;
        for(let i=1;i<faces.length;i++){
          const previous=capture(),weight=expressions[i].intensity;
          solve(faces[i]);
          blend(previous,total/(total+weight));
          total+=weight;
        }
        articulate(s.speech?.visemeWeights);
        editor.applyFK(s.bones);
        if (fade) blend(fade.snapshot, fade.weight);
        editor.finish(s,targets);
        // Include lazily created sport/under-layer materials. Never compound
        // multipliers across frames or mutate the parsed shared materials.
        for (const skin of rig.skins) {
          const m = skin.material;
          if (!Number.isFinite(m.roughness)) continue;
          if (!rough.has(m)) rough.set(m,m.roughness);
          m.roughness = Math.min(1,rough.get(m)*s.material.roughness);
        }
      } finally {
        rig.root.parent = parent;
      }
    }
    return {model, bones, editor, rigRoot:rig.root, capture, evaluate,
      getSourceBytes:()=>lease.bytes.slice(0),
      dispose(){rig.dispose(); lease.release()}};
  } catch (error) {
    rig?.dispose();
    lease.release();
    throw error;
  }
}
