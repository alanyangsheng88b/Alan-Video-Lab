import {Euler, Quaternion} from 'three';
import {createPresenter} from '../../src/presenter.js';
import {v11ActingScene} from '../../src/v11-acting.mjs';
import {sampleState, JOINTS, CHANNELS} from '../alan-character-core/index.mjs';

// The solver uses absolute distances in the original 2.8-unit V11 stage.
// Render through a separate 1 / STAGE parent, never a modifier on the bones.
export const STAGE = 2.8;
const scale = xyz => xyz.map(v => v * STAGE);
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
    let base, target, motionKey, faceKey, first, second;
    function evaluate(input, fade) {
      const s = input.keyframes.length ? sampleState(input,input.time) : input;
      const key = [s.pose,s.motion,s.duration,s.stride,s.loop].join(':');
      if (key!==motionKey) {
        const ir = v11ActingScene({...(s.motion ? {action:s.motion} : {pose:s.pose}),
          duration:s.duration, stride:s.stride, loop:s.loop});
        base = ir.presenter;
        target = ir.objects.find(item=>item.id===base.target).position;
        motionKey = key;
        faceKey = null;
      }
      const costuming = wardrobe(s);
      const targets = Object.fromEntries(Object.entries(s.targets).map(([k,v])=>[k,scale(v)]));
      const config = {...base, wardrobe:costuming, targets};
      const mix = s.expressionBlend, total = s.intensity + (mix?.intensity ?? 0);
      const signature = JSON.stringify([s.expression,s.intensity,mix,s.gaze,s.faceControls,!!s.targets.Head]);
      if (signature!==faceKey) {
        const strength = Math.min(1,total);
        first = trackedFace(s,s.expression,strength,base.face);
        second = mix?.intensity ? trackedFace(s,mix.id,strength,base.face) : null;
        faceKey = signature;
      }

      // Every solve occurs in the same canonical actor frame, independent of
      // parent scene scale/heading. No remove/add events or visible mutation.
      const parent = rig.root.parent;
      rig.root.parent = null;
      try {
        rig.pose({...config, face:first}, s.time, target, targets);
        if (second) {
          const previous = capture();
          rig.pose({...config, face:second}, s.time, target, targets);
          blend(previous, s.intensity / total);
        }
        for (const [name,offset] of Object.entries(s.bones))
          bones.get(name).quaternion.multiply(new Quaternion().setFromEuler(new Euler(...offset,'XYZ'))).normalize();
        if (fade) blend(fade.snapshot, fade.weight);
        if (Object.keys(targets).length) rig.reprojectPins(targets);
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
    return {model, bones, rigRoot:rig.root, capture, evaluate,
      getSourceBytes:()=>lease.bytes.slice(0),
      dispose(){rig.dispose(); lease.release()}};
  } catch (error) {
    rig?.dispose();
    lease.release();
    throw error;
  }
}
