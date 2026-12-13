// Presentation only: the Timeline and Scene IR remain the selection source.
const names=['素材','场景','动画','标注','字幕','旁白','配乐','人物'];
const end=c=>c.start+c.duration;
const pad=n=>String(n).padStart(2,'0');
export function frameLabel(seconds,fps){
 const n=Math.max(0,Math.round(seconds*fps)),s=Math.floor(n/fps);
 return [Math.floor(s/60),s%60,n%fps].map(pad).join(':');
}
export function objectPath(ir,id){
 if(id==='@camera'&&ir?.camera)return [{id,name:'镜头'}];
 if(id==='@presenter'&&ir?.presenter)return [{id,name:'Alan'}];
 const objects=new Map(ir?.objects?.map(o=>[o.id,o]));
 const path=[];
 for(let o=objects.get(id);o&&path.length<16;o=objects.get(o.parent))
  path.unshift({id:o.id,name:o.name});
 return path;
}
export function describeSelection({clip,clips,fps,objectId},scope){
 if(!clip)return {scope:'empty',clipId:'',objectId:'',path:[]};
 const path=scope==='object'?objectPath(clip.ir,objectId):[];
 const shots=clips.filter(c=>c.track===1&&c.kind==='scene').sort((a,b)=>a.start-b.start);
 // Overlapping shots, or narration covering many shots, do not identify a
 // unique parent. Never infer a shot from a possibly unrelated playhead.
 const matches=shots.filter(c=>clip.start<end(c)&&end(clip)>c.start);
 const parent=shots.includes(clip)?clip:matches.length===1&&matches[0].start<=clip.start&&
  end(matches[0])+1e-7>=end(clip)?matches[0]:null;
 return {scope:path.length?'object':'clip',clipId:clip.id,objectId:path.at(-1)?.id??'',
  name:clip.name||names[clip.track],track:names[clip.track],path,
  shot:parent?shots.indexOf(parent)+1:null,
  range:frameLabel(clip.start,fps)+' – '+frameLabel(end(clip),fps)};
}
export function matchingCues(clip,clips){
 return clip?.track===5?clips.filter(c=>c.kind==='text'&&c.track===4&&
  c.start<end(clip)&&end(c)>clip.start).sort((a,b)=>a.start-b.start):[];
}
