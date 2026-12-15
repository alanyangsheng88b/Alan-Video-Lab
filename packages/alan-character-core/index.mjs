// Portable, deterministic V1 state. No renderer, globals, I/O or user-controlled URLs.
import { EXPRESSIONS, POSES, MOTIONS, FACE_CONTROLS, SLOTS } from './catalog.mjs';
export { EXPRESSIONS, POSES, MOTIONS, FACE_CONTROLS, SLOTS };
export const CHANNELS = Object.freeze(FACE_CONTROLS.map(c => c.id));
export const QUALITIES = Object.freeze(['low','medium','closeup','v112']);
export const TARGETS = Object.freeze(['Head','LeftHand','RightHand','LeftFoot','RightFoot','Hips']);
const legs = side => ['UpLeg','Leg','Foot','ToeBase','Toe_End'].map(x => side+x);
const arms = side => [
  ...['Shoulder','Arm','ForeArm','Hand'].map(x => side+x),
  ...['Index','Middle','Pinky','Ring','Thumb'].flatMap(d => [1,2,3,4].map(n => side+'Hand'+d+n))
];
export const JOINTS = Object.freeze([
  'Hips', ...legs('Left'), ...legs('Right'), 'Spine','Spine1','Spine2',
  ...arms('Left'),'Neck','Head','HeadTop_End', ...arms('Right')
]);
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

const kinds=['expression','pose','motion','wardrobe','character'];
export function createPreset(kind, name, value) {
  oneOf(kind,kinds,'preset kind');
  if (typeof name!=='string' || !name.trim() || name.trim().length>64) invalid('preset name');
  const state=normalizeState(value);
  if (kind==='motion' && !state.motion && !state.keyframes.length) invalid('empty motion');
  return {schemaVersion:1,kind,name:name.trim(),state};
}
export function applyPreset(input, preset) {
  if (object(preset,'preset').schemaVersion!==1) invalid('preset version');
  const {kind,state}=createPreset(preset.kind,preset.name,object(preset.state,'preset state'));
  const base=normalizeState(input);
  if (kind==='character') return state;
  if (kind==='wardrobe') return {...base,wardrobe:state.wardrobe};
  if (kind==='motion') {
    const {motion,pose,keyframes,loop,speed,stride,duration,bones,targets}=state;
    return {...base,motion,pose,keyframes,loop,speed,stride,duration,bones,targets,time:0,playing:true};
  }
  const frame=sampleState(state);
  if (kind==='pose') {
    const {bones,targets,pose}=frame;
    return {...base,bones,targets,pose,playing:false,motion:null,time:0,
      keyframes:base.keyframes.map(k=>({...k,bones,targets}))};
  }
  const {expression,intensity,faceControls,gaze,expressionBlend}=frame;
  const facial={expression,intensity,faceControls,gaze};
  // Leave FK/IK curves alone. A saved expression sets the face on this take;
  // use a full character preset to restore an authored multi-expression take.
  const result={...base,...facial,keyframes:base.keyframes.map(k=>({...k,...facial}))};
  if (expressionBlend) result.expressionBlend=expressionBlend;
  else delete result.expressionBlend;
  return result;
}
