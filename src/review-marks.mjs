import {canGradeLights} from './cinematic-grades.mjs';

// Project time is zero-based. Both endpoints are included; clip ends are exclusive.
export const lastFrame=(duration,fps)=>Math.max(0,Math.ceil(duration*fps-1e-8)-1);
export const frameAt=({time,duration,fps})=>Math.max(0,Math.min(lastFrame(duration,fps),Math.floor(time*fps+1e-8)));
export const limits=(clip,fps)=>[Math.max(0,Math.ceil(clip.start*fps-1e-8)),lastFrame(clip.start+clip.duration,fps)];
export function timecode(frame,fps){
 const seconds=Math.floor(frame/fps);
 return [Math.floor(seconds/3600),Math.floor(seconds/60)%60,seconds%60,frame%fps].map(n=>String(n).padStart(2,'0')).join(':');
}
export function objects(clip){
 if(clip?.kind!=='scene')return [];
 const ir=clip.scene==='generated'?clip.ir:null;
 return [
  ...(ir?.presenter?[{id:'@presenter',name:'Alan · 人物'}]:[]),
  {id:'@camera',name:'摄影机'},
  ...(canGradeLights(clip)?[{id:'@lighting',name:'灯光与调色（整段）'}]:[]),
  ...(ir?.objects??[]).map(o=>({id:o.id,name:o.name}))
 ];
}
export function inScope(note,{clips,fps}){
 if(!note||note.fps!==fps)return false;
 const candidates=clips.filter(c=>c.id===note.clipId),clip=candidates[0];
 if(candidates.length!==1||clip.track!==note.track)return false;
 const [lo,hi]=limits(clip,fps);
 return note.startFrame>=lo&&note.endFrame<=hi&&
  (!note.objectId||objects(clip).some(o=>o.id===note.objectId));
}
const finiteFrame=f=>Number.isSafeInteger(f)&&f>=0&&f<=5184000;
const validId=id=>typeof id==='string'&&id.length>0&&id.length<=256;
const normalized=n=>Number.isFinite(n)&&n>=0&&n<=1;
export function validateMarks(raw=[]){
 if(!Array.isArray(raw)||raw.length>200)throw Error('每个工程最多保存 200 条画面批注');
 const seen=new Set();
 return raw.map(item=>{
  const {id,tool,x1,y1,x2,y2,text,frame,startFrame,endFrame,fps,track,clipId,objectId}=item??{};
  if(!validId(id)||seen.has(id)||!validId(clipId)||!(objectId===null||validId(objectId))||
   !['circle','box','arrow','text'].includes(tool)||![x1,y1,x2,y2].every(normalized)||
   ![frame,startFrame,endFrame].every(finiteFrame)||startFrame>frame||frame>endFrame||
   ![30,60].includes(fps)||!Number.isInteger(track)||track<0||track>7||
   typeof text!=='string'||!text.trim()||text.length>500)throw Error('画面批注格式无效');
  seen.add(id);
  return {id,tool,x1,y1,x2,y2,text:text.trim(),frame,startFrame,endFrame,fps,track,clipId,objectId,
   time:frame/fps,timecode:timecode(frame,fps)};
 });
}
