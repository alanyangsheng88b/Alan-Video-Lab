import {localTime} from './core.ts';
import {weightAt} from './animation-director.mjs';

// Return the exact authored IR or gesture draft reference. The renderer caches
// scene setup by identity; a clone would alter its behavior and its cost.
export function sceneFrameIR(clip, previewDraft=null) {
 return previewDraft?.clip===clip&&previewDraft.draft?previewDraft.draft:clip.ir;
}

function sampleNlaLayers(actors,time,previewDraft) {
 const ordered=[...actors].sort((a,b)=>(a.nla?.layer??0)-(b.nla?.layer??0)
  ||(a.nla?.mode==='add'?1:0)-(b.nla?.mode==='add'?1:0)||a.start-b.start);
 return ordered.map((c,i)=>{
  const nla=c.nla??{},weight=weightAt(nla,time-c.start,c.duration,i===0);
  return {
   ir:sceneFrameIR(c,previewDraft),
   time:localTime(c,time),
   weight,
   mode:nla.mode??'replace',
   mask:nla.mask??'all',
   boneWeights:nla.boneWeights
  };
 });
}

// Consume the already sampled timeline plan (including mute and half-open clip
// boundaries). Inline presenters are rendered by their own IR, not re-added as
// a layer. The caller supplies transient gesture drafts only for local preview.
export function sampleGeneratedActorLayer(clip,{actor,actors,base},time,previewDraft=null) {
 if(!actor||!(clip===base||(!base&&clip===actor)))return null;
 return {
  ir:sceneFrameIR(actor,previewDraft),
  time:localTime(actor,time),
  layers:sampleNlaLayers(actors,time,previewDraft)
 };
}
