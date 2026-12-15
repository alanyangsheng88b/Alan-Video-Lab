// Portable, deterministic V1 state. No renderer, globals, I/O or user-controlled URLs.
import {
  normalizeTimeline, sampleTimeline, insertKey, keyValue, snap, LANES, boneLane
} from '../alan-character-timeline/index.mjs';
import { EXPRESSIONS, POSES, MOTIONS, FACE_CONTROLS, SLOTS, JOINTS, TARGETS } from './catalog.mjs';
export { EXPRESSIONS, POSES, MOTIONS, FACE_CONTROLS, SLOTS, JOINTS, TARGETS };
export const CHANNELS = Object.freeze(FACE_CONTROLS.map(c => c.id));
export const QUALITIES = Object.freeze(['low','medium','closeup','v112']);
// A V11.2 comparison is a pinned asset inside this release, never "latest".
export const RELEASE = Object.freeze({
  schemaVersion:1, characterId:'alan', assetVersion:'11.3.0', assetRevision:'g4'
});
const ids = rows => rows.map(r => r.id);
const emotions = ids(EXPRESSIONS), poses = ids(POSES), motions = ids(MOTIONS), slots = ids(SLOTS);

function invalid(field) {
  throw new TypeError('Alan Character V1: invalid '+field);
}
function object(value, key) {
  if (!value || typeof value !== 'object' || Array.isArray(value) ||
      ![Object.prototype,null].includes(Object.getPrototypeOf(value))) invalid(key);
  return value;
}
function oneOf(value, choices, key) {
  return choices.includes(value) ? value : invalid(key);
}
function number(value, min, max, key) {
  if (!Number.isFinite(value)) invalid(key);
  return Math.min(max, Math.max(min,value)) || 0;
}
function vector(value, size, bound, key) {
  if (!Array.isArray(value) || value.length !== size) invalid(key);
  return Array.from(value, n => number(n,-bound,bound,key));
}
function fields(value, names, validate, key) {
  const result = {};
  for (const [id,x] of Object.entries(object(value,key))) {
    if (!names.includes(id)) invalid(key+' key');
    result[id] = validate(x);
  }
  return result;
}
const bool = (value, key) => oneOf(value,[true,false],key);
function frameData({
  expression='neutral', intensity=1, gaze=[0,0], bones={}, targets={}, faceControls={}
}) {
  return {
    expression:oneOf(expression,emotions,'expression'),
    intensity:number(intensity,0,1,'intensity'),
    gaze:vector(gaze,2,1,'gaze'),
    bones:fields(bones, JOINTS, v=>vector(v,3,Math.PI,'bone rotation'),'bones'),
    targets:fields(targets, TARGETS, v=>vector(v,3,10,'target position'),'targets'),
    faceControls:fields(faceControls, CHANNELS, v=>number(v,0,1,'face control'),'faceControls')
  };
}
function validateKeys(keys, duration) {
  if (!Array.isArray(keys) || keys.length > 301) invalid('keyframes');
  let last = -1;
  return Array.from(keys, key => {
    const {time} = object(key,'keyframe');
    if (!Number.isFinite(time) || time < 0 || time > duration || time <= last) invalid('keyframe time');
    last = time;
    return {time,...frameData(key)};
  });
}

export function normalizeState(input={}) {
  object(input,'state');
  for (const [key,value] of Object.entries(RELEASE)) {
    if (Object.hasOwn(input,key) && input[key] !== value) invalid(key);
  }
  const {
    quality='medium', pose='present', motion=null, playing=false, loop=true,
    time=0, speed=1, stride=1, position=[0,0,0], rotation=[0,0,0], material={},
    wardrobe={}, keyframes=[], expressionBlend
  } = input;
  const duration = number(input.duration===undefined ? 4 : input.duration,1,30,'duration');
  const state = {
    ...RELEASE, quality:oneOf(quality,QUALITIES,'quality'), ...frameData(input),
    pose:oneOf(pose,poses,'pose'), motion:motion===null ? null : oneOf(motion,motions,'motion'),
    playing:bool(playing,'playing'), loop:bool(loop,'loop'), duration,
    time:number(time,0,duration,'time'), speed:number(speed,.25,2,'speed'),
    stride:number(stride,.65,1.2,'stride'),
    position:vector(position,3,1e5,'position'), rotation:vector(rotation,3,1e5,'rotation'),
    material:{roughness:number(object(material,'material').roughness ?? 1,.1,2,'roughness')},
    wardrobe:{
      ...Object.fromEntries(slots.map(id => [id,true])),
      ...fields(wardrobe,slots,x=>oneOf(x,[true,false,'studio'],'wardrobe style'),'wardrobe')
    },
    keyframes:validateKeys(keyframes,duration)
  };
  if (input.timeline!=null) state.timeline=normalizeTimeline(input.timeline,duration);
  if (expressionBlend != null) {
    const blend = object(expressionBlend,'expressionBlend');
    state.expressionBlend = {
      id:oneOf(blend.id,emotions,'expressionBlend.id'),
      intensity:number(blend.intensity,0,1,'expressionBlend.intensity')
    };
  }
  return state;
}
export const createState = normalizeState;

export function makeKeyframe(state, time=state.time) {
  const data = normalizeState(state);
  if (!Number.isFinite(time) || time < 0 || time > data.duration) invalid('keyframe time');
  return {time,...frameData(data)};
}

// Sample an already-normalized snapshot at absolute seconds. Only current controls
// are evaluated; do not rewrite or iteratively integrate the source keys.
export function sampleState(state, time=state.time) {
  const frame=sampleLegacy(state,time);
  return state.timeline ? sampleTimeline(state.timeline,frame,frame.time) : frame;
}

function sampleLegacy(state, time=state.time) {
  const t = number(time,0,state.duration,'time');
  const keys = state.keyframes;
  if (!keys?.length) return {...state,time:t};
  const out = {...state,time:t};
  delete out.expressionBlend;
  let lo=0, hi=keys.length-1;
  while (lo < hi) {
    const mid=(lo+hi)>>>1;
    if (keys[mid].time < t) lo=mid+1; else hi=mid;
  }
  const a=keys[lo-1], b=keys[lo];
  if (!a || t>=b.time) return {...out,...frameData(b)};
  const u=(t-a.time)/(b.time-a.time), gain=u*u*(3-2*u);
  const mix=(x=0,y=0) => x*(1-gain)+y*gain;
  const mixVector=(x=[0,0,0],y=[0,0,0]) => x.map((n,i)=>mix(n,y[i]));
  const map=(x,y,op) => Object.fromEntries(
    Object.keys({...x,...y}).map(key=>[key,op(x[key],y[key])])
  );
  out.gaze=mixVector(a.gaze,b.gaze);
  out.faceControls=map(a.faceControls,b.faceControls,mix);
  out.bones=map(a.bones,b.bones,mixVector);
  // Absent IK is not an origin target: never pull a hand into the floor.
  out.targets={};
  for (const [id,xyz] of Object.entries(gain<.5?a.targets:b.targets)) {
    out.targets[id]=a.targets[id] && b.targets[id] ? mixVector(a.targets[id],b.targets[id]) : [...xyz];
  }
  out.expression=a.expression;
  if (a.expression===b.expression) out.intensity=mix(a.intensity,b.intensity);
  else {
    out.intensity=a.intensity*(1-gain);
    out.expressionBlend={id:b.expression,intensity:b.intensity*gain};
  }
  return out;
}

const groups = {
  body:['pose','motion','position','rotation','stride'],
  hands:[],gaze:['gaze'],face:['expression','intensity','faceControls','expressionBlend'],
  wardrobe:['wardrobe','material']
};
const comparable=x=>JSON.stringify(x);
const filterMap=(value,check)=>Object.fromEntries(Object.entries(value).filter(([key])=>check(key)));

// The existing legacy curve is still the base. Apply a patch to a sampled
// frame, not a stale project snapshot. A keyed lane only writes its own values;
// all other lanes and independently editable speech remain untouched.
export function applyFramePatch(input,patch) {
  const base=normalizeState(input),frame=sampleState(base);
  const edits=object(typeof patch==='function'?patch(frame):patch,'frame patch');
  const {timeline}=base;
  if (!timeline && !base.keyframes.length) return normalizeState({...base,...edits});
  const applied={...edits};
  // Keep speech-derived mouth weights out of manually saved expression keys.
  if (frame.expressionControls && edits.faceControls){
    const authored={...frame.expressionControls};
    for (const name of Object.keys({...frame.faceControls,...edits.faceControls})){
      if (frame.faceControls[name]===edits.faceControls[name]) continue;
      if (!Object.hasOwn(edits.faceControls,name)) delete authored[name];
      else authored[name]=edits.faceControls[name];
    }
    applied.faceControls=authored;
  }
  const next=normalizeState({...frame,faceControls:frame.expressionControls??frame.faceControls,...applied});
  const output={...base,...applied};
  if (timeline) {
    const owns=lane=>timeline.tracks[lane].length>0;
    for (const [lane,fields] of Object.entries(groups)){
      if(!owns(lane))continue;
      const before=keyValue(lane,frame);
      // A clip controls only the visible action. Editing a hand, foot or root
      // inside that clip must not bake its temporary motion into the base keys.
      if (lane==='body' && frame.bodySource){
        for (const field of ['pose','motion','stride'])
          if(!Object.hasOwn(applied,field)) next[field]=frame.bodySource[field];
      }
      const after=keyValue(lane,next);
      if(comparable(before)!==comparable(after)){
        output.time=snap(timeline,base.time);
        output.timeline=insertKey(output.timeline,lane,output.time,after);
      }
      for(const field of fields) if(Object.hasOwn(applied,field)){
        if(Object.hasOwn(base,field))output[field]=base[field];
        else delete output[field];
      }
    }
    for(const field of ['bones','targets']) if(Object.hasOwn(applied,field)){
      output[field]={
        ...filterMap(base[field],name=>owns(boneLane(name))),
        ...filterMap(next[field],name=>!owns(boneLane(name)))
      };
    }
  }
  if (base.keyframes.length){
    const old=sampleLegacy(base,output.time);
    const free={...old};
    for(const key of ['expression','intensity','faceControls','gaze','bones','targets']){
      if(!Object.hasOwn(applied,key))continue;
      if (key==='bones'||key==='targets'){
        const owned=name=>timeline?.tracks[boneLane(name)].length;
        free[key]={...filterMap(old[key],owned),...filterMap(next[key],n=>!owned(n))};
      } else if (!timeline?.tracks[key==='gaze'?'gaze':'face'].length) free[key]=next[key];
    }
    if (comparable(frameData(old))!==comparable(frameData(free))) {
      const key={time:output.time,...frameData(free)};
      output.keyframes=[...base.keyframes.filter(k=>Math.abs(k.time-key.time)>1e-6),key].sort((a,b)=>a.time-b.time);
    }
  }
  return normalizeState(output);
}

const kinds=['expression','pose','motion','wardrobe','character'];
export function createPreset(kind, name, value) {
  oneOf(kind,kinds,'preset kind');
  if (typeof name!=='string' || !name.trim() || name.trim().length>64) invalid('preset name');
  const state=normalizeState(value);
  if (kind==='motion' && !state.motion && !state.keyframes.length &&
      !state.timeline?.clips.length && !LANES.some(l=>state.timeline?.tracks[l].length)) invalid('empty motion');
  return {schemaVersion:1,kind,name:name.trim(),state};
}
export function applyPreset(input, preset) {
  if (object(preset,'preset').schemaVersion!==1) invalid('preset version');
  const {kind,state}=createPreset(preset.kind,preset.name,object(preset.state,'preset state'));
  const base=normalizeState(input);
  if (kind==='character') return state;
  if (kind==='wardrobe') return applyFramePatch(base,{wardrobe:sampleState(state).wardrobe});
  if (kind==='motion') {
    const {motion,pose,keyframes,loop,speed,stride,duration,bones,targets}=state;
    const take={...base,motion,pose,keyframes,loop,speed,stride,duration,bones,targets,time:0,playing:true};
    // A saved motion is a complete take, never mixed with stale motion clips.
    if (state.timeline) take.timeline=state.timeline;
    else delete take.timeline;
    return take;
  }
  const frame=sampleState(state);
  if (kind==='pose') {
    const {bones,targets,pose}=frame;
    if (base.timeline) return applyFramePatch(base,{bones,targets,pose,playing:false,motion:null});
    return {...base,bones,targets,pose,playing:false,motion:null,time:0,
      keyframes:base.keyframes.map(k=>({...k,bones,targets}))};
  }
  const {expression,intensity,faceControls,gaze,expressionBlend}=frame;
  const facial={expression,intensity,faceControls:frame.expressionControls??faceControls,gaze};
  if (base.timeline) return applyFramePatch(base,{...facial,expressionBlend:expressionBlend??null});
  // Leave FK/IK curves alone. A saved expression sets the face on this take;
  // use a full character preset to restore an authored multi-expression take.
  const result={...base,...facial,keyframes:base.keyframes.map(k=>({...k,...facial}))};
  if (expressionBlend) result.expressionBlend=expressionBlend;
  else delete result.expressionBlend;
  return result;
}
