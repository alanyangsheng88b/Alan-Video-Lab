// Authored fixed-step controller; inspired by Alan 3D Lab's procedural gait
// (src/alan-motion.js). Deterministic phase rather than frame-rate-dependent integration.
import {HAND_ACTIONS} from './natural-motion.mjs';
export const MOTION_STEP=.1, MAX_TAKE=60;
const modes=['idle','walk','run','wave','jump','point','explain','think','show',...HAND_ACTIONS];
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const mix=(a,b,u)=>a+(b-a)*u;
const angle=(a,b)=>Math.atan2(Math.sin(b-a),Math.cos(b-a));
export const initialMotion=()=>({time:0,position:[-1.35,0,0],yaw:0,phase:0,mode:'idle',actionTime:0});
export function advanceMotion(prev,input={}){
 const continuing=(prev.mode==='wave'&&prev.actionTime<1.9)||(prev.mode==='jump'&&prev.actionTime<.9);
 const action=continuing?prev.mode:input.action==='wave'||input.action==='jump'?input.action:null;
 const axis=v=>Number.isFinite(v)?clamp(v,-1,1):0;
 const x=action?0:clamp(Number(!!input.right)-Number(!!input.left)+axis(input.x),-1,1),z=action?0:clamp(Number(!!input.down)-Number(!!input.up)+axis(input.z),-1,1),n=Math.hypot(x,z);
 const speed=input.run?1.8:.85,position=[...prev.position],dt=MOTION_STEP;
 let yaw=prev.yaw;
 if(n){position[0]=clamp(position[0]+x/Math.max(1,n)*speed*dt,-2.55,-.6);position[2]=clamp(position[2]+z/Math.max(1,n)*speed*dt,-1.05,1.05);yaw+=clamp(angle(yaw,Math.atan2(x,z)),-dt*9,dt*9);yaw=Math.atan2(Math.sin(yaw),Math.cos(yaw));}
 const distance=Math.hypot(position[0]-prev.position[0],position[2]-prev.position[2]);
 return {time:+(prev.time+dt).toFixed(3),position,yaw,phase:prev.phase+distance/(input.run?1.25:.85),mode:action??(distance>1e-5?(input.run?'run':'walk'):'idle'),actionTime:continuing?+(prev.actionTime+dt).toFixed(3):0};
}
export function validateTake(raw,duration){
 const fail=()=>{throw Error('Scene IR: invalid presenter motion take')};
 if(!Array.isArray(raw)||!raw.length||raw.length>601)fail();
 let last=-1,phase=-1;
 const finite=(x,a,b)=>typeof x==='number'&&Number.isFinite(x)&&x>=a&&x<=b;
 return raw.map((f,i)=>{
 if(!f||typeof f!=='object'||Array.isArray(f)||Object.keys(f).some(k=>!['time','position','yaw','phase','mode','actionTime','motionTime','gait'].includes(k)))fail();
 if(!finite(f.time,0,duration)||f.time<=last||(i===0&&f.time!==0)||!Array.isArray(f.position)||f.position.length!==3||!f.position.every(x=>finite(x,-30,30))||!finite(f.yaw,-Math.PI,Math.PI)||!finite(f.phase,0,200)||f.phase<phase||!modes.includes(f.mode)||!finite(f.actionTime,0,2))fail();
 if(f.gait!==undefined&&(f.gait!=='alan-v113'||f.mode!=='walk'))fail();
 if(f.motionTime!==undefined&&!finite(f.motionTime,0,120))fail();
 last=f.time;phase=f.phase;
 return {time:f.time,position:[...f.position],yaw:f.yaw,phase:f.phase,mode:f.mode,actionTime:f.actionTime,...(f.gait?{gait:f.gait}:{}),...(f.motionTime!==undefined?{motionTime:f.motionTime}:{})};
 });
}
function sampleActionTime(a,b,u){
 if(a.mode!==b.mode||u===0)return a.actionTime;
 // Only unwrap a large reset in a cyclic action. Preserve other authored
 // values, including small backwards adjustments and held end keys.
 const period=a.mode==='wave'?1.9:a.mode==='jump'?.9:0;
 if(period&&a.actionTime-b.actionTime>period/2){
  const elapsed=mix(a.actionTime,b.actionTime+period,u);
  return elapsed>=period?elapsed-period:elapsed;
 }
 return mix(a.actionTime,b.actionTime,u);
}
export function sampleTake(frames,t){
 if(t<=frames[0].time)return frames[0];
 if(t>=frames.at(-1).time)return frames.at(-1);
 let lo=0,hi=frames.length-1;while(hi-lo>1){const m=(lo+hi)>>1;if(frames[m].time<=t)lo=m;else hi=m;}
 const a=frames[lo],b=frames[hi],u=(t-a.time)/(b.time-a.time);
 return {time:t,position:a.position.map((x,i)=>mix(x,b.position[i],u)),yaw:a.yaw+angle(a.yaw,b.yaw)*u,phase:mix(a.phase,b.phase,u),mode:a.mode,actionTime:sampleActionTime(a,b,u),
  ...(a.gait?{gait:a.gait}:{}),...(a.motionTime!==undefined?{motionTime:a.mode===b.mode&&b.motionTime!==undefined?mix(a.motionTime,b.motionTime,u):a.motionTime}:{})};
}

// Authored motion clips are deterministic sampled controller data, not video assets.
export const MOTION_LIBRARY=[{id:'idle',label:'待机'},{id:'walk',label:'行走'},{id:'run',label:'奔跑'},{id:'jump',label:'跳跃'},{id:'wave',label:'挥手'},{id:'turn',label:'转身'},{id:'point',label:'指向'},{id:'explain',label:'讲解'},{id:'think',label:'思考'},{id:'show',label:'展示'}];
export function authorMotion(id,{duration=2,speed=1,start=initialMotion()}={}){
 if(!MOTION_LIBRARY.some(x=>x.id===id)&&!HAND_ACTIONS.includes(id))throw Error('未知动作');
 duration=Math.round(clamp(duration,1,10)*10)/10;speed=clamp(speed,.25,2);
 const frames=[],n=Math.round(duration/MOTION_STEP),base=start.position.slice();
 for(let i=0;i<=n;i++){
  const time=+(i*MOTION_STEP).toFixed(3),t=time*speed,mode=id==='turn'?'idle':id;
  const stride=id==='walk'?.55:id==='run'?1.15:0,dist=Math.min(8,stride*t);
  const position=[clamp(base[0]+Math.sin(start.yaw)*dist,-30,30),base[1],clamp(base[2]+Math.cos(start.yaw)*dist,-30,30)];
  const yaw=id==='turn'?Math.atan2(Math.sin(start.yaw+Math.PI*Math.min(1,t/duration)),Math.cos(start.yaw+Math.PI*Math.min(1,t/duration))):start.yaw;
  const phase=start.phase+(id==='walk'||id==='run'?t*(id==='run'?8.6/(2*Math.PI):1):0);
  frames.push({time,position,yaw,phase,mode,actionTime:id==='wave'?t%1.9:id==='jump'?Math.min(.9,t%.9):0});
 }
 return validateTake(frames,duration);
}
export function concatenateMotion(a,b,transition=.3){
 if(!a.length||!b.length)throw Error('动作为空');
 const end=a.at(-1),first=b[0],blend=Math.round(clamp(transition,.1,1)*10)/10;
 const out=a.map(f=>({...f,position:f.position.slice()}));
 // Keep the outgoing root continuous; the incoming clip starts from its endpoint.
 const offset=end.position.map((x,i)=>x-first.position[i]),phaseOffset=end.phase-first.phase,yawOffset=angle(first.yaw,end.yaw);
 for(const f of b){const u=Math.min(1,f.time/blend),s=u*u*(3-2*u);
  const time=+(end.time+MOTION_STEP+f.time).toFixed(3);if(time>MAX_TAKE)throw Error('动作混合最长60秒');
  out.push({...f,time,position:f.position.map((x,i)=>mix(end.position[i],x+offset[i],s)),yaw:Math.atan2(Math.sin(f.yaw+yawOffset),Math.cos(f.yaw+yawOffset)),phase:f.phase+phaseOffset});
 }
 return validateTake(out,out.at(-1).time);
}
export function motionBlend(frames,t,transition=.3){
 if(!frames||frames.length<2)return null;
 let i=frames.findIndex(f=>f.time>t);if(i<0)i=frames.length;
 const current=frames[Math.max(0,i-1)];let j=i-1;while(j>0&&frames[j-1].mode===current.mode)j--;
 if(j<=0)return null;const u=clamp((t-frames[j].time)/clamp(transition,.1,1),0,1);if(u>=1)return null;
 // Sample the left limit of the cut on the original take, so the outgoing
 // gesture envelope, gait anchors and interpolated root are all available.
 const cut=frames[j].time;
 const outgoingTime=Math.max(frames[j-1].time,cut-Number.EPSILON*Math.max(1,cut));
 return {from:frames[j-1],outgoingTime,weight:u*u*(3-2*u)};
}

// Sample the beginning of the current stance in authored/recorded motion time.
export function phaseAnchor(frames,t,phaseOffset=0,next=false){
 if(!frames?.length)return null;const current=sampleTake(frames,t),p=current.phase+phaseOffset;if(!['walk','run'].includes(current.mode))return null;
 const target=Math.floor(p)-phaseOffset+(next?1:0);
 // Do not search before the current contiguous walking/run sequence.
 let i=frames.findIndex(f=>f.time>t);if(i<0)i=frames.length;let start=Math.max(0,i-1),end=start;while(start>0&&['walk','run'].includes(frames[start-1].mode))start--;while(end+1<frames.length&&['walk','run'].includes(frames[end+1].mode))end++;
 if(target<=frames[start].phase)return frames[start];if(target>=frames[end].phase)return frames[end];
 let lo=start,hi=end;while(hi-lo>1){const m=(lo+hi)>>1;if(frames[m].phase<target)lo=m;else hi=m}const a=frames[lo],b=frames[hi],u=clamp((target-a.phase)/Math.max(1e-9,b.phase-a.phase),0,1);return sampleTake(frames,mix(a.time,b.time,u));
}
export function stanceAnchor(frames,t,phaseOffset=0){
 if(!frames?.length)return null;const p=sampleTake(frames,t).phase+phaseOffset;if(p-Math.floor(p)>=(sampleTake(frames,t).mode==='run'?.42:.55))return null;return phaseAnchor(frames,t,phaseOffset);
}

 // One continuous, seekable take. All boundaries preserve root and gait phase.
 export function naturalPerformanceTake(){
  const actions=['idle','walk','run','wave','number1','number3','point','pinch','lift','explain'];
  const frames=[];let start={...initialMotion(),position:[-1.35,0,-1.05]};
  for(const [i,mode] of actions.entries()){
   const part=authorMotion(mode,{duration:3,start,speed:mode==='run'?.45:mode==='walk'?.45:1});
   for(const f of part.slice(0,i===actions.length-1?undefined:-1))frames.push({...f,time:+(i*3+f.time).toFixed(3)});
   start=part.at(-1);
  }
  return validateTake(frames,30);
 }
