// Convert authored captions into global narration time; explicit text track takes precedence.
import {mergeCueKeys} from './facial-rig.mjs';
import {sample} from './scene-ir.mjs';
const round=t=>Math.round(t*10000)/10000;
export function narrationCues(clips){
 const explicit=clips.filter(c=>c.track===4&&c.kind==='text').map(c=>({start:c.start,end:c.start+c.duration,text:c.text}));
 if(explicit.length)return explicit.sort((a,b)=>a.start-b.start);
 return clips.filter(c=>c.track===7&&c.ir?.presenter).flatMap(c=>(c.ir.captions??[]).map(k=>({start:Math.max(c.start,c.start+k.start-(c.offset??0)),end:Math.min(c.start+c.duration,c.start+k.end-(c.offset??0)),text:k.text})).filter(k=>k.end>k.start)).sort((a,b)=>a.start-b.start);
}
// Map a cue into every overlapping visible presenter clip, accounting for trimmed offsets.
export function applyNarrationCue(clips,cue,speech,visemes){
 for(const c of clips){
  if(c.track!==7||!c.ir?.presenter?.face)continue;
  const start=Math.max(c.start,cue.start),end=Math.min(c.start+c.duration,cue.end);
  if(end<=start)continue;
  const offset=start-c.start+(c.offset??0),length=Math.min(end-start,c.ir.duration-offset);
  if(length<=0||offset<0)continue;
  const from=start-cue.start,to=from+length;
  const slice=(keys,neutral)=>{
   if(!keys.length)return [{time:0,value:neutral},{time:round(length),value:neutral}];
   const out=[{time:0,value:sample(keys,from)},...keys.filter(k=>k.time>from&&k.time<to).map(k=>({time:round(k.time-from),value:k.value})),{time:round(length),value:sample(keys,to)}];
   return out.filter((k,i)=>!i||k.time>out[i-1].time);
  };
  const face=c.ir.presenter.face;
  face.speech=mergeCueKeys(face.speech,slice(speech,0),offset,c.ir.duration,0);
  if(face.mouthSpeech?.length)face.mouthSpeech=mergeCueKeys(face.mouthSpeech,slice(speech,0),offset,c.ir.duration,0);
  face.visemes=mergeCueKeys(face.visemes,slice(visemes,[0,0,0,0,0,0]),offset,c.ir.duration,[0,0,0,0,0,0]);
 }
}
