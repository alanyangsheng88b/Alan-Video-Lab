// Existing video clips without an affirmative opt-in remain silent.
export const sourceAudioEnabled=c=>c?.kind==='video'&&c.sourceAudio===true;
// An old silent project did not constrain video gain. Opt-in must create valid state.
export const normalizedVideoSourceGain=gain=>Number.isFinite(gain)?Math.min(1,Math.max(0,gain)):1;
export function sourceGain(c){
 if(c?.kind!=='audio'&&!sourceAudioEnabled(c))return 0;
 const gain=c.gain??1;
 if(!Number.isFinite(gain)||gain<0||gain>1)throw Error('音频片段音量无效');
 return gain;
}
// Integer sample coordinates in the source track; destination begins at the
// chosen clip's trim point, not at the first decoded packet.
export function packetCopySpan(packetStart,packetLength,trimStart,trimLength){
 const start=Math.max(packetStart,trimStart),end=Math.min(packetStart+packetLength,trimStart+trimLength);
 return end>start?{from:start-packetStart,to:start-trimStart,length:end-start}:null;
}
export function mergeSourceRanges(ranges){
 const merged=[];
 for(const [start,end] of ranges.slice().sort((a,b)=>a[0]-b[0])){
  const last=merged.at(-1);
  if(last&&start<=last[1])last[1]=Math.max(last[1],end);else merged.push([start,end]);
 }
 return merged;
}
