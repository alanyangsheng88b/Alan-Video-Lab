// Compare authored clip spans, not pixels or z-order; meeting at a cut is not overlapping.
export function overlappingTimelineClips(clips,target){
 if(!target)return [];
 return clips.filter(c=>c.id!==target.id&&c.track===target.track&&
  c.start<target.start+target.duration&&target.start<c.start+c.duration)
  .sort((a,b)=>a.start-b.start);
}
export function overlapClipLabel(clip,index,count){
 const time=t=>t.toFixed(2).replace(/\.?0+$/,'');
 return '选择重叠片段 '+(index+1)+'/'+count+'：'+clip.name+'（'+time(clip.start)+'–'+time(clip.start+clip.duration)+' 秒）';
}
