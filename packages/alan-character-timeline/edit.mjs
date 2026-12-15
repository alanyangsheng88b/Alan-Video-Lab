import {LANES, EPSILON, bounded, clamp, member, normalizeTimeline, fail, validateEase} from './schema.mjs';

const order=(a,b)=>a.time-b.time;
const stamp=x=>x.time??x.start;
const end=x=>stamp(x)+(x.duration??0);
const validateTime=t=>bounded(t,-1e6,1e6,'time');
const selected=ids=>new Set(ids);
const all=tl=>[...LANES.flatMap(l=>tl.tracks[l]),...tl.clips];
const seen=(tl,ids)=>{
  const wanted=selected(ids);
  const found=all(tl).filter(k=>wanted.has(k.id));
  if (!found.length||found.length!==wanted.size) fail('stale selection');
  return found;
};

export function snap(tl,time){
  return clamp(Math.round(validateTime(time)*tl.fps)/tl.fps,0,tl.duration);
}

export function replaceLane(tl,lane,keys){
  member(lane,LANES,'lane');
  return normalizeTimeline({...tl,tracks:{...tl.tracks,[lane]:keys}});
}

export function insertKey(tl,lane,time,value,ease){
  member(lane,LANES,'lane');
  const keys=tl.tracks[lane];
  const old=keys.find(x=>Math.abs(x.time-time)<EPSILON);
  const item={id:old?.id,time,value,ease:ease??old?.ease??'smooth'};
  return replaceLane(tl,lane,[...keys.filter(k=>k!==old),item].sort(order));
}

export function selectRange(tl,lanes,from,to){
  const min=Math.min(validateTime(from),validateTime(to))-EPSILON;
  const max=Math.max(from,to)+EPSILON;
  const names=new Set(lanes);
  const items=[...Array.from(names,l=>tl.tracks[member(l,LANES,'lane')]).flat(),
    ...(names.has('body')?tl.clips:[])];
  return items.filter(x=>end(x)>=min&&stamp(x)<=max).map(x=>x.id);
}

function editSelected(tl,ids,fn){
  const wanted=new Set(seen(tl,ids).map(x=>x.id));
  const edit=rows=>rows.map(x=>wanted.has(x.id)?fn(x):x).filter(Boolean);
  const tracks=Object.fromEntries(LANES.map(l=>[l,edit(tl.tracks[l]).sort(order)]));
  return normalizeTimeline({...tl,tracks,clips:edit(tl.clips)});
}

export const deleteItems=(tl,ids)=>editSelected(tl,ids,()=>null);
export const setEase=(tl,ids,ease)=>editSelected(tl,ids,x=>({...x,ease:validateEase(ease)}));

export function moveItems(tl,ids,deltaSeconds){
  const items=seen(tl,ids);
  const delta=clamp(validateTime(deltaSeconds),-Math.min(...items.map(stamp)),tl.duration-Math.max(...items.map(end)));
  return editSelected(tl,items.map(x=>x.id),x=>x.time!==undefined?
    {...x,time:clamp(x.time+delta,0,tl.duration)}:{...x,start:clamp(x.start+delta,0,tl.duration-x.duration)});
}

export function copyItems(tl,ids){
  const items=seen(tl,ids);
  const origin=Math.min(...items.map(stamp));
  const wanted=new Set(items.map(x=>x.id));
  const select=rows=>rows.filter(x=>wanted.has(x.id));
  return structuredClone({version:1,origin,tracks:Object.fromEntries(LANES.map(l=>[l,select(tl.tracks[l])])),
    clips:select(tl.clips)});
}

export function pasteItems(tl,clipboard,atTime){
  if(clipboard?.version!==1) fail('clipboard');
  const delta=validateTime(atTime)-validateTime(clipboard.origin);
  // Do not silently overwrite another key or truncate the copied group.
  const tracks=Object.fromEntries(LANES.map(l=>[l,[...tl.tracks[l],
    ...clipboard.tracks[l].map(x=>({...x,id:undefined,time:x.time+delta}))].sort(order)]));
  const clips=[...tl.clips,...clipboard.clips.map(c=>({...c,id:undefined,start:c.start+delta}))];
  return normalizeTimeline({...tl,tracks,clips});
}

export function addClip(tl,spec){
  return normalizeTimeline({...tl,clips:[...tl.clips,spec]});
}

export function updateClip(tl,id,patch){
  if(!tl.clips.some(x=>x.id===id)) fail('clip id');
  const clips=tl.clips.map(x=>x.id===id?{...x,...patch,id}:x);
  return normalizeTimeline({...tl,clips});
}

function trimmed(clip,start,stop){
  const duration=stop-start;
  // Left trimming consumes local *source* time, not project time. Never stretch
  // the recipe, nor relocate the foot strike that was visible before the trim.
  let offset=clip.offset+(start-clip.start)*clip.speed;
  if(offset<0 && clip.loop) offset=((offset%clip.sourceDuration)+clip.sourceDuration)%clip.sourceDuration;
  if(offset<0) fail('no source before clip');
  return {...clip,start,duration,offset,fadeIn:Math.min(clip.fadeIn,duration),fadeOut:Math.min(clip.fadeOut,duration)};
}

export function trimClip(tl,id,start,stop){
  const c=tl.clips.find(x=>x.id===id);
  if(!c) fail('clip id');
  return updateClip(tl,id,trimmed(c,validateTime(start),validateTime(stop)));
}

export function resizeTimeline(tl,duration){
  bounded(duration,1,30,'duration');
  const tracks=Object.fromEntries(LANES.map(l=>[l,tl.tracks[l].filter(x=>x.time<=duration)]));
  const clips=tl.clips.filter(c=>c.start+1/120<=duration).map(c=>end(c)>duration?trimmed(c,c.start,duration):c);
  return normalizeTimeline({...tl,duration,tracks,clips});
}

// Optional standalone history. The Studio keeps complete character snapshots
// in its shared project history so one undo covers a gesture across lanes.
export function createHistory(initial,limit=60){
  if(!Number.isInteger(limit)||limit<1||limit>256) fail('history size');
  let value=normalizeTimeline(initial);
  const back=[],next=[];
  const snapshot=()=>structuredClone(value);
  const step=(from,to)=>{
    if(from.length){to.push(value);value=from.pop()}
    return snapshot();
  };
  return {
    get canUndo(){return back.length>0},
    get canRedo(){return next.length>0},
    snapshot,
    commit(timeline){
      const checked=normalizeTimeline(timeline);
      back.push(value);if(back.length>limit)back.shift();
      next.length=0;value=checked;
      return snapshot();
    },
    undo:()=>step(back,next),
    redo:()=>step(next,back)
  };
}
