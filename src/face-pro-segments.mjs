// Closed and bounded clip data shared by native timeline, audition and review.
export const FACE_SEGMENT_PRESETS=Object.freeze(['neutral','smile','happy','laugh','excited','smug','surprised','curious','sad','angry','taunt','wink']);
export const FACE_SEGMENT_GROUPS=Object.freeze(['all','eyes','brows','mouth']);
export const FACE_SEGMENT_MAX=64,EPS=1e-7;
const exact=(x,keys)=>x&&Object.getPrototypeOf(x)===Object.prototype&&Reflect.ownKeys(x).length===keys.length&&keys.every(k=>{
 const d=Object.getOwnPropertyDescriptor(x,k);return d?.enumerable&&Object.hasOwn(d,'value')
});
const num=(v,min,max)=>Number.isFinite(v)&&v>=min-EPS&&v<=max+EPS;
const ensure=(valid,message)=>{if(!valid)throw Error(message)};
export function validateFaceSegments(raw,sourceDuration){
 ensure(Array.isArray(raw)&&raw.length<=FACE_SEGMENT_MAX&&Reflect.ownKeys(raw).length===raw.length+1,'表情片段最多 64 个');
 const ids=new Set();
 return Array.from({length:raw.length},(_,i)=>{
  const item=Object.getOwnPropertyDescriptor(raw,String(i))?.value;
  ensure(exact(item,['id','preset','start','duration','intensity','entry','exit','group']),'表情片段字段无效');
  const {id,preset,start,duration,intensity,entry,exit,group}=item;
  ensure(typeof id==='string'&&/^[a-zA-Z0-9_-]{1,100}$/.test(id)&&!ids.has(id),'表情片段标识无效或重复');
  ensure(FACE_SEGMENT_PRESETS.includes(preset)&&FACE_SEGMENT_GROUPS.includes(group),'表情或五官范围无效');
  ensure(num(start,0,sourceDuration)&&num(duration,1/60,30)&&start+duration<=sourceDuration+EPS&&num(intensity,0,1)&&
   num(entry,0,5)&&num(exit,0,5)&&entry+exit<=duration+EPS,'表情时长、过渡或强度无效');
  ids.add(id);return {id,preset,start,duration,intensity,entry,exit,group};
 });
}
export function fitsFaceGroup(id,group){
 if(group==='all')return true;
 if(group==='eyes')return /^(?:eye|iris|blink)/i.test(id);
 if(group==='brows')return /^brow/i.test(id);
 if(group==='mouth')return /^(?:mouth|jaw|viseme|tongue)/i.test(id);
 return false;
}
const smooth=x=>{const v=Math.min(1,Math.max(0,x));return v*v*(3-2*v)};
export function faceSegmentWeight(item,t){
 const x=t-item.start;
 if(x< -EPS||x>=item.duration-EPS)return 0;
 return item.intensity*Math.min(item.entry?smooth(x/item.entry):1,item.exit?smooth((item.duration-x)/item.exit):1);
}
export function faceSegmentArgs(raw,{duration}){
 ensure(exact(raw,['preset','intensity','duration','entry','exit']),'表情设置字段不匹配');
 const a=raw;
 ensure(FACE_SEGMENT_PRESETS.includes(a.preset)&&num(a.intensity,0,1)&&num(a.duration,.1,30)&&num(a.entry,0,5)&&num(a.exit,0,5),'表情设置超出范围');
 const span=Math.min(a.duration,duration);
 ensure(span>=1/60-EPS,'当前片段末尾空间不足，请将播放头移到片段内');
 const lambda=a.entry+a.exit>span?span/(a.entry+a.exit):1;
 return {preset:a.preset,intensity:a.intensity,duration:span,entry:a.entry*lambda,exit:a.exit*lambda};
}
export function placeFaceSegment(settings,{id,start,available,group='all'}){
 return {id,start,group,...faceSegmentArgs(settings,{duration:available})};
}
