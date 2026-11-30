// Authored fixed-step controller; inspired by Alan 3D Lab's procedural gait
// (65816d3). No imported clips or private source copied.
export const MOTION_STEP=.1, MAX_TAKE=60;
const modes=['idle','walk','run','wave','jump'];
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
 return {time:+(prev.time+dt).toFixed(3),position,yaw,phase:prev.phase+distance/.65,mode:action??(distance>1e-5?(input.run?'run':'walk'):'idle'),actionTime:continuing?+(prev.actionTime+dt).toFixed(3):0};
}
export function validateTake(raw,duration){
 const fail=()=>{throw Error('Scene IR: invalid presenter motion take')};
 if(!Array.isArray(raw)||!raw.length||raw.length>601)fail();
 let last=-1,phase=-1;
 const finite=(x,a,b)=>typeof x==='number'&&Number.isFinite(x)&&x>=a&&x<=b;
 return raw.map((f,i)=>{
 if(!f||typeof f!=='object'||Array.isArray(f)||Object.keys(f).some(k=>!['time','position','yaw','phase','mode','actionTime'].includes(k)))fail();
 if(!finite(f.time,0,duration)||f.time<=last||(i===0&&f.time!==0)||!Array.isArray(f.position)||f.position.length!==3||!f.position.every(x=>finite(x,-30,30))||!finite(f.yaw,-Math.PI,Math.PI)||!finite(f.phase,0,200)||f.phase<phase||!modes.includes(f.mode)||!finite(f.actionTime,0,2))fail();
 last=f.time;phase=f.phase;
 return {time:f.time,position:[...f.position],yaw:f.yaw,phase:f.phase,mode:f.mode,actionTime:f.actionTime};
 });
}
export function sampleTake(frames,t){
 if(t<=frames[0].time)return frames[0];
 if(t>=frames.at(-1).time)return frames.at(-1);
 let lo=0,hi=frames.length-1;while(hi-lo>1){const m=(lo+hi)>>1;if(frames[m].time<=t)lo=m;else hi=m;}
 const a=frames[lo],b=frames[hi],u=(t-a.time)/(b.time-a.time);
 return {time:t,position:a.position.map((x,i)=>mix(x,b.position[i],u)),yaw:a.yaw+angle(a.yaw,b.yaw)*u,phase:mix(a.phase,b.phase,u),mode:a.mode,actionTime:a.mode===b.mode?mix(a.actionTime,b.actionTime,u):a.actionTime};
}
