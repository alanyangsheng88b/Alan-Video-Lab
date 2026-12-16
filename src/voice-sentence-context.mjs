// A route changes tools, not project/caption state. Prefer the chosen native
// caption; a direct entry can fall back to the cue under the same playhead.
export function preferredSentence(cues,selected,at){
 return cues.find(c=>c.id===selected)?.id??
  cues.find(c=>Number.isFinite(at)&&c.start<=at&&at<c.end)?.id??cues[0]?.id??'';
}
