// Candidate-only, fail-closed offline input plan. No paths, file handles,
// providers, decoding, queue dispatch, renderer or existing CLI changes.
import {PROJECT_SCHEMA,prepareEditableProject} from './project-document.mjs';
import {mixSpan,sampleRate} from './browser-export-plan.mjs';
import {captureRenderSnapshot,portableMediaPinReadiness} from './render-snapshot.mjs';

const MAX_BYTES=64*1024*1024;
const mimeByKind={
 audio:new Map([['audio/wav','wav'],['audio/x-wav','wav'],['audio/mpeg','mp3']]),
 video:new Map([['video/webm','webm']])
};
const bad=message=>{throw Error('Offline portable plan: '+message)};
function audibleMotion(c){
 return c.ir?.motion?.layers?.some(l=>!l.hidden&&l.volume>0&&['type','ui','science','cinema'].includes(l.kind));
}
export function planPortableLocalMedia(raw){
 if(raw?.projectSchema!==PROJECT_SCHEMA||Object.hasOwn(raw,'assets'))bad('portable v2 project only; references, never embedded media');
 // Existing scene validation; this first slice excludes legacy scene names.
 const p=prepareEditableProject(raw,{});
 if(p.clips.length<1||p.clips.length>100)bad('expected 1–100 clips');
 const tracks=p.muted??[];
 if(!Array.isArray(tracks)||new Set(tracks).size!==tracks.length||tracks.some(t=>!Number.isInteger(t)||t<0||t>7))bad('invalid muted tracks');
 const ids=new Set();
 for(const c of p.clips){
  if(typeof c.id!=='string'||ids.has(c.id)||c.start<0||c.offset<0)bad('invalid clip identity or time');
  ids.add(c.id);
 }
 const fps=p.fps??30,duration=Math.max(1/30,...p.clips.map(c=>c.start+c.duration));
 if(!Number.isFinite(duration)||duration>60)bad('timeline must be at most 60 seconds');
 const snapshot=captureRenderSnapshot({duration,fps,ratio:p.ratio,clips:p.clips,muted:tracks});
 const totalSamples=snapshot.totalSamples;
 const refs=new Map(p.mediaRefs.map(r=>[r.key,r])),required=new Map(),audio=[],picture=[];
 for(const c of snapshot.enabledClips){
  if(audibleMotion(c))bad('audible motion is not implemented in this offline media plan');
  if(c.kind==='scene'||c.kind==='text'){picture.push(c.id);continue}
  if(c.kind!=='audio'&&c.kind!=='video')bad('unsupported media kind '+c.kind);
  if(c.kind==='video'&&(c.gain??1)!==0)bad('only explicitly silent video clips in this slice');
  const ref=refs.get(c.asset),decoder=ref&&mimeByKind[c.kind].get(ref.type.toLowerCase());
  const pin=portableMediaPinReadiness(ref);
  if(pin.status==='HOLD')bad('missing, unsupported or unpinned media: '+c.id+' ('+pin.reason+')');
  if(!decoder||ref.bytes>MAX_BYTES)bad('missing, unsupported or unpinned media: '+c.id);
  const media={key:ref.key,bytes:ref.bytes,sha256:ref.sha256,kind:c.kind,decoder};
  const prior=required.get(ref.key);
  if(prior&&prior.kind!==media.kind)bad('conflicting media kind');
  required.set(ref.key,media);
  if(c.kind==='audio'){
   const gain=c.gain??1;
   if(!Number.isFinite(gain)||gain<0||gain>1)bad('invalid audio gain '+c.id);
   audio.push({id:c.id,key:ref.key,track:c.track,start:c.start,offset:c.offset,duration:c.duration,gain});
  }else picture.push(c.id);
 }
 const media=[...required.values()];
 if(media.length>8||media.reduce((n,r)=>n+r.bytes,0)>MAX_BYTES)bad('bounded first slice: at most 8 files / 64 MiB total');
 return {fps,duration,frames:snapshot.frames,totalSamples,pictureClipIds:picture,audio,media};
}

// Source lengths must come from a real supported decoder at the shared 48k
// clock. A sample-count plan isn't a decoder or proof of actual audio output.
export function localAudioSpans(plan,decoded){
 if(!(decoded instanceof Map))bad('explicit decoded source metadata required');
 return plan.audio.map(c=>{
  const source=decoded.get(c.key);
  if(!source||source.sampleRate!==sampleRate||![1,2].includes(source.channels)||
      !Number.isSafeInteger(source.samples)||source.samples<1||source.samples>60*sampleRate)bad('missing or invalid decoded source '+c.key);
  return {id:c.id,key:c.key,track:c.track,...mixSpan(c,source.samples,plan.totalSamples)};
 });
}
