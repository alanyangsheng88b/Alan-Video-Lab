export const tracks = ['实拍视频','Three.js 三维动画','HyperFrames 动画','科普标注','字幕与文字','解说音轨','背景音乐'] as const;
export type SceneKind = 'mosfet'|'capacitor'|'inductor'|'buck';
export type Clip = {id:string;track:number;name:string;kind:'scene'|'video'|'image'|'text'|'audio';start:number;duration:number;offset:number;asset?:string;scene?:SceneKind;text?:string;voltage?:number;speed?:number;opacity?:number;gain?:number};
export const clamp=(n:number,min:number,max:number)=>Math.max(min,Math.min(max,n));
export const active=(c:Clip,t:number)=>t>=c.start && t<c.start+c.duration;
export const localTime=(c:Clip,t:number)=>clamp(t-c.start,0,c.duration)+c.offset;
export const endTime=(clips:Clip[])=>Math.max(10,...clips.map(c=>c.start+c.duration));
export function split(c:Clip,t:number):[Clip,Clip] {
 if(!active(c,t)||t-c.start<0.05||c.start+c.duration-t<0.05)throw Error('分割点必须位于片段内部');
 const d=t-c.start;
 return [{...c,duration:d},{...c,id:crypto.randomUUID(),start:t,duration:c.duration-d,offset:c.offset+d}];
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