// Authoring data only: no Three.js, clocks, storage, URLs or UI dependencies.
import {POSES, MOTIONS, FACE_CONTROLS, EXPRESSIONS, SLOTS, JOINTS, TARGETS} from '../alan-character-core/catalog.mjs';

export const LANES = Object.freeze(['body','hands','face','speech','gaze','wardrobe']);
export const EASINGS = Object.freeze(['linear','smooth','in','out','hold']);
export const EPSILON = 1e-7;
const ids = rows=>rows.map(x=>x.id);
const motions=ids(MOTIONS), poses=ids(POSES), controls=ids(FACE_CONTROLS), emotions=ids(EXPRESSIONS);
const slots=ids(SLOTS);
export const speechChannel = name=>/^(jaw|mouth(?!Smile|Frown|Dimple)|tongueOut)/.test(name);
const mouth=controls.filter(speechChannel);
export function boneLane(name){
  if (/^(Head|Neck)/.test(name)) return 'gaze';
  if (/^(Left|Right)(Hand|ArmPole)/.test(name)) return 'hands';
  return 'body';
}

export function fail(key){throw TypeError('Alan timeline: invalid '+key)}
export function object(x,key){
  return x && typeof x==='object' && [null,Object.prototype].includes(Object.getPrototypeOf(x)) ? x : fail(key);
}
export const bounded=(x,min,max,key)=>Number.isFinite(x) && x>=min && x<=max ? x : fail(key);
export const clamp=(x,min,max)=>Math.min(max,Math.max(min,x));
export const member=(x,list,key)=>list.includes(x)?x:fail(key);
const str=(x,n,key)=>typeof x==='string' && x.length<=n && !/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(x)?x:fail(key);
const vec=(x,n,limit,key)=>Array.isArray(x)&&x.length===n?Array.from(x,v=>bounded(v,-limit,limit,key)):fail(key);
const entries=(x,names,check,key)=>Object.fromEntries(Object.entries(object(x,key)).map(
  ([name,v])=>[member(name,names,key),check(v,name)]
));
export function validateEase(ease){
  if (!Array.isArray(ease)) return member(ease,EASINGS,'ease');
  if (ease.length!==4) fail('cubic ease');
  return Array.from(ease, v=>bounded(v,0,1,'cubic ease'));
}

export function normalizeValue(lane,value){
  member(lane,LANES,'lane'); object(value,'key value');
  const v={};
  if (lane==='body' || lane==='hands' || lane==='gaze') {
    const check=(names,bound,k)=>entries(value[k]??{},names,(xyz,name)=>{
      if (boneLane(name)!==lane) fail('bone in '+lane+': '+name);
      return vec(xyz,3,bound,k);
    },k);
    v.bones=check(JOINTS,Math.PI,'bones');
    v.targets=check(TARGETS,10,'targets');
    if (lane==='gaze') v.gaze=vec(value.gaze??[0,0],2,1,'gaze');
    if (lane==='body'){
      v.pose=member(value.pose??'present',poses,'pose');
      v.motion=value.motion==null?null:member(value.motion,motions,'motion');
      v.stride=bounded(value.stride??1,.65,1.2,'stride');
      v.position=vec(value.position??[0,0,0],3,1e5,'position');
      v.rotation=vec(value.rotation??[0,0,0],3,1e5,'rotation');
    }
  } else if (lane==='wardrobe') {
    v.wardrobe=entries(value.wardrobe??{},slots,x=>member(x,[true,false,'studio'],'style'),'wardrobe');
    if (value.material!==undefined)
      v.material={roughness:bounded(object(value.material,'material').roughness,.1,2,'roughness')};
  } else {
    v.intensity=bounded(value.intensity??1,0,1,'intensity');
    v.faceControls=entries(value.faceControls??{},lane==='speech'?mouth:controls,
      x=>bounded(x,0,1,'face control'),'face channel');
    if (lane==='face') {
      v.expression=member(value.expression??'neutral',emotions,'expression');
      if (value.expressionBlend!=null){
        const blend=object(value.expressionBlend,'expression blend');
        v.expressionBlend={id:member(blend.id,emotions,'blend id'),intensity:bounded(blend.intensity,0,1,'blend intensity')};
      }
    } else {
      for (const name of ['viseme','syllable','character'])
        if (value[name]!==undefined) v[name]=str(value[name],32,name);
    }
  }
  return v;
}

function clip(row,id,max){
  const start=bounded(row.start,0,max,'clip start');
  const duration=bounded(row.duration,1/120,max-start+EPSILON,'clip duration');
  const sourceDuration=bounded(row.sourceDuration??clamp(duration,1,30),1,30,'source duration');
  return {id,start,duration,sourceDuration,motion:member(row.motion,motions,'clip motion'),
    offset:bounded(row.offset??0,0,1e6,'source offset'),
    speed:bounded(row.speed??1,.25,4,'clip speed'),
    loop:member(row.loop??true,[true,false],'clip loop'),
    fadeIn:bounded(row.fadeIn??0,0,duration+EPSILON,'fade in'),
    fadeOut:bounded(row.fadeOut??0,0,duration+EPSILON,'fade out'),
    ease:validateEase(row.ease??'smooth')};
}

function validateAudio(audio) {
  object(audio,'audio');
  const name=str(audio.name,255,'audio name');
  if (!name || /[\\/]/.test(name)) fail('local audio filename');
  const result={name,offset:bounded(audio.offset??0,-30,30,'audio offset'),
    duration:bounded(audio.duration,0,86400,'audio duration')};
  if (audio.sha256!=null) {
    if (typeof audio.sha256!=='string'||!/^[0-9a-f]{64}$/i.test(audio.sha256)) fail('audio checksum');
    result.sha256=audio.sha256.toLowerCase();
  }
  return result;
}

// Assign stable IDs only to newly authored records. Existing IDs survive sort,
// time shifts and round trips. Invalid documents fail before replacing a take.
export function normalizeTimeline(input, expectedDuration){
  object(input,'document');
  if(input.version!==1) fail('timeline version');
  const duration=bounded(input.duration,1,30,'duration');
  if(expectedDuration!==undefined && duration!==expectedDuration) fail('duration mismatch; use resizeTimeline');
  const fps=bounded(input.fps,1,120,'fps');
  if (!Number.isInteger(fps)) fail('fps');
  const tracks=object(input.tracks,'tracks');
  for(const name of Object.keys(tracks)) member(name,LANES,'lane');
  const seen=new Set();
  const rows=[...LANES.map(id=>tracks[id]),input.clips];
  if(rows.some(x=>!Array.isArray(x))||rows.at(-1).length>128||
      rows.reduce((n,x)=>n+x.length,0)>10000) fail('track size');
  for(const rowsInLane of rows) for (const row of rowsInLane){
    const {id}=object(row,'item');
    if(id===undefined) continue;
    if(typeof id!=='string'||!/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,63}$/.test(id)||seen.has(id)) fail('item id');
    seen.add(id);
  }
  let count=0;
  const identifier=(row,lane)=>{
    if(row.id!==undefined) return row.id;
    let id; do{id=lane+'-'+(++count)}while(seen.has(id));
    seen.add(id);return id;
  };
  const timeline={version:1,duration,fps,tracks:{},clips:[]};
  for (const lane of LANES){
    let last=-1;
    timeline.tracks[lane]=tracks[lane].map(row=>{
      const time=bounded(row.time,0,duration,'key time');
      if(time-last<EPSILON) fail('overlapping or unsorted keys on '+lane);
      last=time;
      return {id:identifier(row,lane),time,value:normalizeValue(lane,row.value),ease:validateEase(row.ease??'smooth')};
    });
  }
  timeline.clips=input.clips.map(row=>clip(row,identifier(row,'clip'),duration)).sort((a,b)=>a.start-b.start);
  if(input.audio!=null) timeline.audio=validateAudio(input.audio);
  if(input.speechText!==undefined) timeline.speechText=str(input.speechText,256,'speechText');
  if(input.speechTiming!==undefined) timeline.speechTiming=member(input.speechTiming,
    ['text-estimate','audio-duration-estimate','manual'],'speech timing');
  return timeline;
}

export function createTimeline({duration=4,fps=30,...options}={}){
  return normalizeTimeline({version:1,duration,fps,
    tracks:Object.fromEntries(LANES.map(lane=>[lane,[]])),clips:[],...options});
}
