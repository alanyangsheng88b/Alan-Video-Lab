import {validateScene,sample} from './scene-ir.mjs';
export const CAMERA_AXES={xz:[0,2],xy:[0,1],zy:[2,1]};
export function cameraAt(raw,t){const result={position:raw.camera.position.slice(),target:raw.camera.target.slice()};for(const tr of raw.tracks)if(tr.object==='@camera')result[tr.property]=sample(tr.keys,t).slice();return result}
export function editCameraKey(raw,property,operation,{time,value,newTime,ease}={}){
 const s=validateScene(raw);if(!['position','target'].includes(property)||!['set','move','delete'].includes(operation)||!Number.isFinite(time)||time<0||time>s.duration)throw Error('无效镜头关键帧参数');
 let tr=s.tracks.find(v=>v.object==='@camera'&&v.property===property);const current=cameraAt(s,time)[property];
 if(!tr){if(operation!=='set')throw Error('没有可编辑的关键帧');tr={object:'@camera',property,keys:[]};s.tracks.push(tr);if(time>0)tr.keys.push({time:0,value:s.camera[property].slice(),ease:'smooth'})}
 const i=tr.keys.findIndex(k=>Math.abs(k.time-time)<1e-7);
 if(operation==='delete'){if(i<0)throw Error('关键帧不存在');tr.keys.splice(i,1);if(!tr.keys.length){s.camera[property]=current;s.tracks=s.tracks.filter(v=>v!==tr)}}
 else if(operation==='move'){if(i<0||!Number.isFinite(newTime)||newTime<0||newTime>s.duration||tr.keys.some((k,j)=>j!==i&&Math.abs(k.time-newTime)<1e-7))throw Error('关键帧时间无效或重叠');tr.keys[i].time=newTime}
 else{const k={...(i>=0?tr.keys[i]:{}),time,value:(value??current).slice()};if(ease!==undefined){k.ease=ease;if(ease!=='bezier')delete k.bezier}if(i>=0)tr.keys[i]=k;else tr.keys.push(k)}
 tr.keys.sort((a,b)=>a.time-b.time);return validateScene(s);
}
export function cameraMapBounds(raw,plane='xz'){
 const axes=CAMERA_AXES[plane];if(!axes)throw Error('未知投影平面');const values=[raw.camera.position,raw.camera.target,...raw.tracks.filter(t=>t.object==='@camera').flatMap(t=>t.keys.map(k=>k.value)),...raw.objects.filter(o=>!o.parent).map(o=>o.position)];const lo=axes.map(k=>Math.min(...values.map(p=>p[k]))),hi=axes.map(k=>Math.max(...values.map(p=>p[k])));const span=Math.max(2,hi[0]-lo[0],hi[1]-lo[1])*1.35;return {axes,center:hi.map((v,k)=>(v+lo[k])/2),span};
}
