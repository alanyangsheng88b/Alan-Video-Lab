// Deterministic, normalized teaching model, not a field solver or transistor SPICE model.
// gate is an abstract channel-control state [0,1], drain an abstract normalized bias.
// One state drives channel, carrier movement, blocking-field arrows and displayed signals.
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export function electricalAt(e,t){
 const keys=e.gate;const time=clamp(t,0,keys.at(-1).time);let gate=keys[0].value,integral=gate*Math.min(time,keys[0].time);
 for(let i=1;i<keys.length;i++){const a=keys[i-1],b=keys[i];if(time<=a.time)break;const d=Math.min(time,b.time)-a.time,span=b.time-a.time;gate=a.value+(b.value-a.value)*d/span;integral+=(a.value+gate)*.5*d;if(time<=b.time)break}
 if(time>=keys.at(-1).time)gate=keys.at(-1).value;
 const current=clamp(gate*e.drain,0,1),blockingField=clamp((1-gate)*e.drain,0,1);return {gate,current,blockingField,travel:integral*e.drain*e.speed}
}
export function applyElectrical(ir,t,poses){
 const e=ir.electrical;if(!e)return null;const s=electricalAt(e,t),channel=poses.get(e.channel);channel.opacity=.10+.82*s.gate;
 e.carriers.forEach((id,i)=>{const p=poses.get(id),o=ir.objects.find(v=>v.id===id),width=e.range[1]-e.range[0],x=e.range[0]+(((o.position[0]-e.range[0]+s.travel)%width)+width)%width;p.position[0]=x;p.opacity=Math.abs(x)<.55?.10+.80*s.gate:.55});
 for(const id of e.field){const p=poses.get(id);p.opacity=.04+.84*s.blockingField;p.scale[1]*=.35+.65*s.blockingField}
 for(const id of e.path){const p=poses.get(id);p.opacity=.03+.92*s.current}
 return s
}
export function electricalSignals(e){
 const names=[['栅控状态（归一化）','#f3c166','gate'],['导通电流（归一化）','#80faff','current'],['阻断场指示（归一化）','#d681bb','blockingField']];
 return names.map(([name,color,key])=>({name,color,samples:e.gate.map(k=>({time:k.time,value:electricalAt(e,k.time)[key]}))}))
}
export function attachGanElectrical(scene,gate){
 const add=(id,name,position,scale,color,rotation)=>{scene.objects.push({id,name,shape:'arrow',position,scale,color,rotation,opacity:0,metalness:.1,roughness:.5});return id};
 const field=Array.from({length:5},(_,i)=>add('blockField'+i,'阻断场方向（示意）',[.8+i*.43,.65,.45],[.35,.72,.35],'#d681bb',[0,0,Math.PI]));
 const path=Array.from({length:5},(_,i)=>add('currentArrow'+i,'常规电流 D → S',[2.6-i*1.25,-.25,1.5],[.24,.55,.24],'#ffbd60',[0,0,Math.PI/2]));
 const carriers=scene.objects.filter(o=>/^electron\d+$/.test(o.id)).map(o=>o.id);scene.tracks=scene.tracks.filter(t=>!carriers.includes(t.object)&&!(t.object==='channel'&&t.property==='opacity'));
 scene.electrical={gate,drain:.85,speed:1.4,range:[-3.3,3.3],channel:'channel',carriers,field,path};scene.signals=electricalSignals(scene.electrical);scene.review.push('统一归一化模型：栅控状态决定导通指示、象征性载流子位移与阻断场箭头。并非实际场强、电流密度、漂移速度或器件参数。');return scene
}
