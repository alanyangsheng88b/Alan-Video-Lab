import {active} from './core.ts';

// Frame policy only: return the original clip references, never new clips or a
// second project. The compositor still owns time sampling, NLA weights and pixels.
export function planFrameLayers(source, time, muted) {
 const activeClips=source.filter(clip=>active(clip,time)&&!muted.has(clip.track));
 const actors=activeClips
  .filter(clip=>clip.track===7&&clip.ir?.presenter&&!clip.nla?.disabled)
  .sort((a,b)=>a.start-b.start);
 const actor=actors.at(-1);
 const base=activeClips.filter(clip=>clip.track===1&&clip.scene==='generated').at(-1);
 // With a generated base, actors composite inside that scene. Without one,
 // the selected track-7 actor occupies the scene depth, below native motion.
 const actorDepth=!base&&actor&&activeClips.some(clip=>clip.ir?.motion)?1.5:1;
 const depth=clip=>clip.track===7?actorDepth:clip.track;
 const drawOrder=activeClips.filter(clip=>(clip.track!==7||(!base&&clip===actor))
  &&(!base||clip.track!==1||clip===base)).sort((a,b)=>depth(a)-depth(b));
 return {activeClips,actors,actor,base,drawOrder};
}
