import {authorMotion,initialMotion,sampleTake,validateTake} from './motion-controller.mjs';
import {sample,validateScene,bezierEase} from './scene-ir.mjs';
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),round=v=>Math.round(v*1000)/1000;
export function planNarration(text,objects=[],limit=60){
 const parts=String(text).trim().match(/[^。！？；\n]+[。！？；]?/g)??[];
 if(!parts.length)throw Error('请输入科普文案，或使用已有字幕');
 limit=clamp(limit,1,60);let at=0;const shots=[];
 for(const part of parts.slice(0,12)){const caption=part.trim().slice(0,180);if(!caption)continue;const duration=round(Math.min(limit-at,clamp(caption.length/4.5,1.5,10)));if(duration<1)break;
  const target=objects.filter(o=>o&&!o.parent&&o.opacity>0&&!/floor|pointTarget|alanIK/i.test(o.id)).sort((a,b)=>b.name.length-a.name.length).find(o=>caption.includes(o.name)||caption.toLowerCase().includes(o.id.toLowerCase()));
  const motion=/捏取|捏住|夹取|夹住/.test(caption)?'pinch':/抓握|握住/.test(caption)?'grip':/托举|托住|双手托/.test(caption)?'lift':target?'point':/为什么|如何|问题|思考|？/.test(caption)?'think':/总结|最后|结论|展示|看看/.test(caption)?'show':/你好|大家好|我是/.test(caption)?'wave':'explain';
  shots.push({start:at,duration,caption,motion,target:target?{id:target.id,name:target.name,position:target.position.slice()}:null,orbit:motion==='point'?[.12,0,.82]:motion==='think'?[-.12,.04,.9]:[0,0,1]});at=round(at+duration)
 }
 if(!shots.length)throw Error('场景剩余时间不足');return {shots,duration:at,truncated:shots.length<parts.length};
}
export function directorTake(raw,shot,position=initialMotion().position){
 const ir=structuredClone(raw),duration=shot.duration;ir.duration=duration;ir.title='大A导演 · '+shot.motion;ir.tracks=[];ir.captions=[];ir.labels=[];ir.signals=[];ir.presenter.position=position.slice();ir.presenter.take=authorMotion(shot.motion,{duration:Math.max(1,Math.min(10,Math.round(duration*10)/10)),start:{...initialMotion(),position:position.slice()}}).filter(f=>f.time<=duration);ir.presenter.cameraOrbit=[{time:0,value:[0,0,1]},{time:round(Math.min(.7,duration)),value:shot.orbit}];ir.presenter.blendDuration=.3;ir.presenter.footLock=.8;
 const target=ir.objects.find(o=>o.id===ir.presenter.target);target.opacity=0;if(shot.target)target.position=shot.target.position.map(v=>clamp(v,-30,30));return validateScene(ir);
}
export function weightAt(n={},elapsed,duration,base=false){
 if(base)return 1;const edge=Math.min(1,(n.blendIn??.3)>0?elapsed/(n.blendIn??.3):1,(n.blendOut??.3)>0?(duration-elapsed)/(n.blendOut??.3):1);const curve=clamp(edge,0,1);return clamp((n.weight??1)*(n.weightKeys?.length?sample(n.weightKeys,elapsed):1)*(n.transition?bezierEase(curve,n.transition):curve),0,1)
}
export function extractTake(raw,from,to,channels='all'){
 const ir=structuredClone(raw);from=clamp(from,0,raw.duration);to=clamp(to,from,raw.duration);const len=round(to-from);if(len<1)throw Error('片段至少1秒');
 const trim=keys=>{if(!keys?.length)return undefined;return [{time:0,value:sample(keys,from)},...keys.filter(k=>k.time>from&&k.time<to).map(k=>({...k,time:round(k.time-from)})),{time:len,value:sample(keys,to)}].filter((k,i,a)=>!i||k.time>a[i-1].time)};
 const p=ir.presenter;ir.duration=len;ir.title='提取 · '+raw.title;ir.captions=[];ir.labels=[];ir.signals=[];ir.operators=[];ir.tracks=ir.tracks.map(tr=>({...tr,keys:trim(tr.keys)}));
 if(p.take){const f=sampleTake(p.take,from),last=sampleTake(p.take,to);p.take=[{...f,time:0},...p.take.filter(k=>k.time>from&&k.time<to).map(k=>({...k,time:round(k.time-from)})),{...last,time:len}].map(k=>({...k,yaw:Math.atan2(Math.sin(k.yaw),Math.cos(k.yaw))}));p.take=validateTake(p.take,len)}
 if(p.boneTracks)p.boneTracks=p.boneTracks.map(tr=>({...tr,keys:trim(tr.keys).map(k=>({...k,value:k.value.map(v=>clamp(v,-Math.PI,Math.PI))}))}));
 // A curve spanning all 120 authored points need not grow two extra
 // constant end keys: sample() already holds the first and last values.
 const trimExpression=keys=>{
  const out=trim(keys);
  if(out.length>120&&keys[0].time>from)out.shift();
  if(out.length>120&&keys.at(-1).time<to)out.pop();
  return out;
 };
 for(const curves of [p.face?.controls,p.face?.oralAccents]){
  if(curves)for(const id of Object.keys(curves))curves[id]=trimExpression(curves[id]);
 }
 if(p.face?.arkitTrack)p.face.arkitTrack.keys=trim(p.face.arkitTrack.keys);
 if(p.face?.clips)p.face.clips=p.face.clips.flatMap(x=>{
  const a=Math.max(from,x.start),b=Math.min(to,x.start+x.duration),duration=round(b-a);
  if(duration<1/60)return [];
  const entry=Math.max(0,x.entry-(a-x.start)),exit=Math.max(0,x.exit-(x.start+x.duration-b));
  const proportional=entry+exit>duration?duration/(entry+exit):1;
  return [{...x,start:round(a-from),duration,entry:entry*proportional,exit:exit*proportional}];
 });

 if(p.handTracks)for(const side of Object.keys(p.handTracks))p.handTracks[side]=trim(p.handTracks[side]).map(k=>({...k,value:k.value.map(v=>clamp(v,0,1))}));if(p.grasps)p.grasps=p.grasps.filter(g=>g.start>=from&&g.end<=to).map(g=>({...g,start:round(g.start-from),end:round(g.end-from)}));if(p.cameraOrbit)p.cameraOrbit=trim(p.cameraOrbit);if(p.face?.expressionKeys?.length)p.face.expressionKeys=trimExpression(p.face.expressionKeys).map(k=>({...k,value:k.value.map(v=>clamp(v,0,1))}));if(ir.cinema?.section)ir.cinema.section.keys=trim(ir.cinema.section.keys);if(p.face?.speech?.length)p.face.speech=trim(p.face.speech).map(k=>({...k,value:clamp(k.value,0,1)}));if(p.face?.visemes?.length)p.face.visemes=trim(p.face.visemes).map(k=>({...k,value:k.value.map(v=>clamp(v,0,1))}));
 if(channels==='camera'){delete p.grasps;delete p.handTracks;delete p.handPose;delete p.boneTracks;delete p.targets;p.take=[{...initialMotion(),position:p.position.slice()}];ir.tracks=ir.tracks.filter(t=>t.object==='@camera')}
 if(channels==='pose'){delete p.cameraOrbit;p.take=[{...initialMotion(),position:p.position.slice()}]}
 return validateScene(ir)
}
