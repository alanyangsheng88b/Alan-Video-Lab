export const tracks = ['实拍视频','Three.js 三维动画','原生动效 / HyperFrames','科普标注','字幕与文字','解说音轨','背景音乐','ALAN 角色动画'] as const;
export type SceneKind = 'mosfet'|'capacitor'|'inductor'|'buck';
export type Clip = {id:string;track:number;name:string;kind:'scene'|'video'|'image'|'text'|'audio';start:number;duration:number;offset:number;asset?:string;scene?:SceneKind;text?:string;voltage?:number;speed?:number;opacity?:number;gain?:number;sourceAudio?:boolean;resistance?:number;capacitance?:number;inductance?:number;current?:number;duty?:number;threshold?:number;drainVoltage?:number;cameraZoom?:number;fadeIn?:number;fadeOut?:number;style?:'blue'|'white'|'metal'};
export const clamp=(n:number,min:number,max:number)=>Math.max(min,Math.min(max,n));
export const active=(c:Clip,t:number)=>t>=c.start && t<c.start+c.duration;
export const localTime=(c:Clip,t:number)=>clamp(t-c.start,0,c.duration)+c.offset;
export const endTime=(clips:Clip[])=>clips.length?Math.max(1/30,...clips.map(c=>c.start+c.duration)):10;
export const canSplit=(c:Clip,t:number)=>active(c,t)&&t-c.start>=.05-1e-8&&c.start+c.duration-t>=.05-1e-8;
export function split(c:Clip,t:number):[Clip,Clip] {
 if(!canSplit(c,t))throw Error('分割点必须位于片段内部');
 const d=t-c.start;
 const left={...c,duration:d},right={...structuredClone(c),id:crypto.randomUUID(),start:t,duration:c.duration-d,offset:c.offset+d};
 // Preserve only the external fades. A cut must not introduce a new envelope.
 if(c.fadeIn!==undefined){left.fadeIn=Math.min(c.fadeIn,d);right.fadeIn=0;}
 if(c.fadeOut!==undefined){left.fadeOut=0;right.fadeOut=Math.min(c.fadeOut,right.duration);}
 return [left,right];
}
export const rcCharge=(t:number,r:number,c:number,v:number)=>v*(1-Math.exp(-Math.max(0,t)/(Math.max(1e-12,r*c))));
export function template(prompt:string):SceneKind {
 if(/buck|降压|占空比/i.test(prompt))return 'buck';
 if(/电容|充放电|\bRC\b/i.test(prompt))return 'capacitor';
 if(/电感|线圈|磁场/i.test(prompt))return 'inductor';
 return 'mosfet';
}
export function recipe(raw:unknown):{scene:SceneKind;duration:number;voltage:number;speed:number;opacity:number;text:string}{
 if(!raw||typeof raw!=='object')throw Error('无效场景');
 const r=raw as Record<string,unknown>;
 if(!['mosfet','capacitor','inductor','buck'].includes(String(r.scene)))throw Error('不支持的场景');
 const num=(v:unknown,d:number,min:number,max:number)=>typeof v==='number'&&Number.isFinite(v)?clamp(v,min,max):d;
 return {scene:r.scene as SceneKind,duration:num(r.duration,10,1,60),voltage:num(r.voltage,5,0,20),speed:num(r.speed,1,0.1,4),opacity:num(r.opacity,1,0.1,1),text:typeof r.text==='string'?r.text.slice(0,200):''};
}
export const rcCycle=(t:number,r:number,c:number,v:number)=>{
 const tau=Math.max(.000001,r*c), span=5*tau, phase=((t%(2*span))+2*span)%(2*span), charging=phase<span;
 const peak=v*(1-Math.exp(-5));
 return {tau,span,phase,charging,voltage:charging?rcCharge(phase,r,c,v):peak*Math.exp(-(phase-span)/tau),current:charging?v/r*Math.exp(-phase/tau):-peak/r*Math.exp(-(phase-span)/tau)};
};
export const mosState=(t:number,amplitude:number,threshold:number,drainVoltage:number)=>{
 const vgs=amplitude*(.5-.5*Math.cos(t*1.2)),overdrive=Math.max(0,vgs-threshold);
 const vds=Math.max(0,drainVoltage),k=.08;
 const ids=vds<overdrive?k*(overdrive*vds-.5*vds*vds):.5*k*overdrive**2;
 return {vgs,ids,on:overdrive>0};
};
export const buckState=(t:number,vin:number,duty:number)=>{
 const d=clamp(duty,.05,.95),phase=((t%2)+2)%2/2;
 return {on:phase<d,vout:vin*d,phase,duty:d};
};
export function snapTime(t:number,edges:number[],tolerance:number,fps=30){
 let result=Math.max(0,Math.round(t*fps)/fps),distance=tolerance;
 for(const e of edges){const d=Math.abs(e-t);if(d<distance){result=e;distance=d}}
 return result;
}
export function fadeAt(t:number,duration:number,fadeIn=0,fadeOut=0){
 return clamp(Math.min(fadeIn>0?t/fadeIn:1,fadeOut>0?(duration-t)/fadeOut:1),0,1);
}
