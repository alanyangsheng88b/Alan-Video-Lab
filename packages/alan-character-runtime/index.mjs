import {clampRotation,poleFor,mirrorTargets} from '../alan-character-rig/index.mjs';
import {Group, Vector3} from 'three';
import {normalizeState, applyFramePatch, sampleState} from '../alan-character-core/index.mjs';
import {loadManifest, validateManifest} from '../alan-character-assets/index.mjs';
import {acquire} from './resources.mjs';
import {bindRig, STAGE} from './rig.mjs';

function tuple(values) {
  return values.length===1 ? (values[0]?.isVector3 ? values[0].toArray() : values[0]) : values;
}
function patched(previous, changes) {
  const result = {...previous, ...changes};
  for (const [key,value] of Object.entries(result)) if (value===null) delete result[key];
  return result;
}
const ease = t=>t*t*(3-2*t);

/**
 * One real Alan actor. No renderer, camera, timeline, persistent storage or
 * event loop is owned here. Reuse an explicit manifest for shared resources.
 */
export async function loadCharacter({manifest, manifestUrl, scene, quality, state = {}, signal} = {}) {
  signal?.throwIfAborted();
  if (scene!=null && !scene.isObject3D) throw TypeError('Alan: expected a Three.js parent');
  let current = normalizeState(quality===undefined ? state : {...state,quality});
  const catalog = validateManifest(manifest ?? await loadManifest(manifestUrl,{signal}));
  const root = new Group(), space = new Group();
  root.name = 'AlanCharacter';
  space.name = 'AlanStageToMeters';
  space.scale.setScalar(1/STAGE);
  root.add(space);
  let active, disposed = false, changing = null, fade = null;

  function live() {
    if (disposed) throw Error('Alan: actor disposed');
    return active;
  }
  function transform() {
    const frame=current.timeline?.tracks.body.length ? sampleState(current) : current;
    root.position.fromArray(frame.position);
    root.rotation.set(...frame.rotation,'XYZ');
    // SkinnedMesh updates inverse bind matrices in updateMatrixWorld, not
    // updateWorldMatrix. CPU bounds and proof exports must be correct even
    // before the host makes its first WebGL draw.
    root.parent?.updateWorldMatrix(true,false);
    root.updateMatrixWorld(true);
  }
  function draw() {
    live().evaluate(current, fade);
    transform();
  }
  function edit(changes) {
    live();
    current = normalizeState({...current,...changes});
    draw();
  }
  // Advanced editing on an animated channel writes a key at the playhead
  // instead of silently changing a value masked by the existing curve.
  function editFrame(changes) {
    live();
    current=applyFramePatch(current,changes);
    fade=null;
    draw();
  }
  // Rebase absolute, measured GLB joint rotations onto a fresh evaluation.
  // Resolve against the requested pin set (changing a pin changes the natural
  // arm pose). Never integrate the previous edit or mutate the saved take.
  function poseOffsets(s,desired) {
    const bound=live();
    try {
      bound.evaluate({...s,keyframes:[],timeline:null,bones:{}});
      return bound.editor.offsets(desired);
    } finally {
      draw();
    }
  }
  async function install(next, qualityOnly = false, initialSignal) {
    live();
    changing?.abort();
    changing = null;
    if (active && next.quality===current.quality) {
      if (!qualityOnly) { fade=null; current=next; draw(); }
      return;
    }
    const operation = changing = new AbortController();
    const abort = () => operation.abort(initialSignal.reason);
    initialSignal?.addEventListener('abort',abort,{once:true});
    let nextRig;
    try {
      initialSignal?.throwIfAborted();
      const lease = await acquire(catalog, next.quality, operation.signal);
      try { operation.signal.throwIfAborted(); } catch (error) { lease.release(); throw error; }
      nextRig = bindRig(lease);
      // Edits and playback may have continued while the next LOD downloaded.
      // Do not roll them back or remove the old rig on a failed switch.
      const state = qualityOnly ? {...current,quality:next.quality} : next;
      nextRig.evaluate(state);
      operation.signal.throwIfAborted();
      const old = active;
      active = nextRig;
      nextRig = null;
      current = state;
      fade = null;
      space.add(active.rigRoot);
      old?.dispose();
      transform();
    } finally {
      nextRig?.dispose();
      if (changing===operation) changing=null;
      initialSignal?.removeEventListener('abort',abort);
    }
  }
  await install(current,false,signal);
  scene?.add(root);
  transform();
  return {
    root, manifest:catalog,
    get model(){return live().model},
    get bones(){return live().bones},
    get rigRoot(){return live().rigRoot},
    get duration(){return current.duration},
    getSourceBytes(){return live().getSourceBytes()},
    getState(){live(); return normalizeState(current)},
    getFrame(){live();return sampleState(normalizeState(current))},
    setTimeline(timeline){
      live();fade=null;
      edit({timeline,duration:timeline?.duration??current.duration});
    },
    async restoreState(state){await install(normalizeState(state))},
    async setQuality(quality){await install(normalizeState({...current,quality}),true)},
    setExpression(id, intensity=1){editFrame({expression:id,intensity,expressionBlend:null})},
    setExpressionBlend(id,intensity=.5){
      if (current.keyframes.length && !current.timeline?.tracks.face.length) throw Error('Alan: 编辑关键帧时，请在相邻帧选择不同表情');
      editFrame({expressionBlend:id==null ? null : {id,intensity}});
    },
    setFaceControls(map){
      editFrame(s=>({faceControls:map && Object.keys(map).length ? patched(s.faceControls,map) : {}}));
    },
    setWardrobe(map){editFrame(s=>({wardrobe:{...s.wardrobe,...map}}))},
    setPose(pose){editFrame({pose,motion:null,time:current.timeline?current.time:0,playing:false})},
    setBone(name,offset){this.setBones({[name]:offset})},
    getRig(){return live().editor.describe(root)},
    setBones(map){
      const next=Object.fromEntries(Object.entries(map).map(([name,value])=>[
        name,value===null ? null : clampRotation(name,value)
      ]));
      editFrame(s=>({bones:patched(s.bones,next)}));
    },
    setTarget(name,target){
      const patch={[name]:target};
      if(target===null&&/^(Left|Right)(Hand|Foot)$/.test(name))patch[poleFor(name)]=null;
      editFrame(s=>({targets:patched(s.targets,patch)}));
    },
    setPole(limb,pole) {
      const key=poleFor(limb);
      editFrame(s=>{
        const values={[key]:pole};
        if(pole!==null&&!s.targets[limb])
          values[limb]=root.worldToLocal(live().bones.get(limb).getWorldPosition(new Vector3())).toArray();
        return {targets:patched(s.targets,values)};
      });
    },
    translateJoint(name,delta,space) {
      const {limb,key,target}=live().editor.translate(root,name,delta,space);
      if(limb)this.setPole(limb,target);
      else this.setTarget(key,target);
    },
    getGrip(side,digit){return live().editor.gripValue(side,digit)},
    setGrip(side,amount,digit) {
      const desired=live().editor.grip(side,amount,digit);
      editFrame(s=>{
        const keep={...s.bones};
        for(const key of Object.keys(desired))delete keep[key];
        return {bones:{...keep,...poseOffsets(s,desired)}};
      });
    },
    mirrorPose() {
      const desired=live().editor.mirror();
      editFrame(s=>{
        const targets=mirrorTargets(s.targets);
        const patch={bones:poseOffsets({...s,targets},desired),targets,gaze:[-s.gaze[0],s.gaze[1]]};
        if(current.timeline&&s.motionLayers){
          // Inserting a body key can replace a crossfade at the playhead.
          const after=sampleState(applyFramePatch(current,patch));
          patch.bones=poseOffsets(after,desired);
        }
        return patch;
      });
    },
    resetPose(kind='default') {
      if(!['default','T','A'].includes(kind))throw TypeError('Alan: 请选择默认、T 或 A 姿势');
      live();
      const base={pose:kind==='default'?'present':'attention',playing:false,motion:null,targets:{},bones:{}};
      fade=null;
      if(kind!=='default'){
        // Evaluate the new key, not the interpolated pose it is replacing.
        // Active action clips, if any, remain on their own source clocks.
        const after=sampleState(applyFramePatch(current,base));
        base.bones=poseOffsets(after,active.editor.referencePose(kind));
      }
      editFrame(base);
    },
    setGaze(...values){editFrame({gaze:tuple(values)})},
    lookAt(...values){
      live();
      const target=tuple(values);
      if (target==null) return this.setTarget('Head',null);
      if (!Array.isArray(target) || target.length!==3 || !target.every(Number.isFinite))
        throw TypeError('Alan: invalid lookAt target');
      this.setTarget('Head',root.worldToLocal(new Vector3(...target)).toArray());
    },
    setMaterial(material){editFrame(s=>({material:{...s.material,...material}}))},
    setPosition(...values){editFrame({position:tuple(values)})},
    setRotation(...values){editFrame({rotation:tuple(values)})},
    playMotion(motion,options={}) {
      live();
      const {speed=current.speed,stride=current.stride,loop=current.loop,fade:seconds=.18,
        duration=current.duration} = options;
      if (!Number.isFinite(seconds)||seconds<0||seconds>5) throw TypeError('Alan: invalid fade');
      if (typeof motion!=='string') throw TypeError('Alan: invalid motion');
      if(current.timeline?.tracks.body.length){
        // Edits on an animated body belong at the current frame. The timeline
        // owns the crossfade and source clocks; do not add a live-only fade.
        editFrame({motion,speed,stride,loop,duration,playing:true});
        return;
      }
      const next = normalizeState({...current,motion,speed,stride,loop,duration,playing:true,time:0});
      fade = seconds>0 ? {snapshot:active.capture(),weight:1,elapsed:0,seconds} : null;
      current = next;
      draw();
    },
    stopMotion(){fade=null;edit({motion:null,time:0,playing:false})},
    pause(){live();current.playing=false},
    resume(){live();if (current.time>=current.duration) this.seek(0);current.playing=true},
    seek(seconds) {
      live();
      if (!Number.isFinite(seconds)) throw TypeError('Alan: invalid playhead');
      current.time = Math.max(0,Math.min(current.duration,seconds));
      fade = null;
      draw();
    },
    update(deltaSeconds) {
      live();
      if (!Number.isFinite(deltaSeconds)||deltaSeconds<0) throw TypeError('Alan: invalid frame delta');
      if (!current.playing || !deltaSeconds) return;
      const time = current.time + deltaSeconds*current.speed;
      if (!Number.isFinite(time)) throw TypeError('Alan: frame delta overflow');
      current.time = current.loop ? time % current.duration : Math.min(time,current.duration);
      if (!current.loop && time>=current.duration) current.playing=false;
      if (fade) {
        fade.elapsed += deltaSeconds;
        if (fade.elapsed>=fade.seconds || !current.playing) fade=null;
        else fade.weight = 1-ease(fade.elapsed/fade.seconds);
      }
      draw();
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      changing?.abort();
      active.dispose();
      active = fade = changing = null;
      root.removeFromParent();
      root.clear();
    }
  };
}
