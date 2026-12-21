// Trim one edge to the active frame; do not move other clips, retime media,
// change attached notes, reveal source handles or alter the native minimum.
import {trimDelta} from './timeline-interaction.mjs';
import {inScope} from './review-marks.mjs';

export function planPrecisionTrim({clip,playhead,fps,edge,notes=[]}){
 if(!clip||!['in','out'].includes(edge)||![30,60].includes(fps)||!Number.isFinite(playhead)||
   ![clip.start,clip.duration,clip.offset].every(Number.isFinite)||clip.start<0||clip.duration<=0||clip.offset<0)
  throw Error('请选择可裁剪的片段。');
 const at=Math.floor(playhead*fps+1e-8)/fps,end=clip.start+clip.duration;
 if(at<=clip.start+1e-8||at>=end-1e-8)throw Error('请把播放头移到片段内部。');
 const left=edge==='in',delta=at-(left?clip.start:end);
 // Pointer trim snaps a relative delta; this command has already snapped the
 // absolute playhead, including when the original edge was off-grid.
 const shift=trimDelta(clip,left,delta,fps,Infinity,{snap:false});
 if(Math.abs(shift-delta)>1e-8)throw Error('裁剪后片段过短。');
 const timing=left?{start:at,duration:end-at,offset:clip.offset+shift}:{start:clip.start,duration:at-clip.start,offset:clip.offset};
 const next={...clip,...timing};
 if(notes.some(n=>n.clipId===clip.id&&inScope(n,{clips:[clip],fps})&&!inScope(n,{clips:[next],fps})))
  throw Error('裁剪会移除画面批注，请先调整批注范围。');
 return timing;
}
