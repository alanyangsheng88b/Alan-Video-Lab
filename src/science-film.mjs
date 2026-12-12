import {electronicsScene,classifyTopic} from './electronics-library.mjs';
import {presenterScene} from './presenter-scene.mjs';
import {directorTake,planNarration} from './animation-director.mjs';
import {validateScene} from './scene-ir.mjs';
import {visemeTimeline} from './facial-rig.mjs';
import {attachGanElectrical} from './electrical-state.mjs';
const GAN_SHOTS=[
 [0,6,'wave',null,'大家好，我是大A。为什么氮化镓功率器件能让电源开关得更快？'],
 [6,13,'point','barrier','先看结构。铝镓氮与氮化镓构成异质结，上方是源极、漏极和栅极。'],
 [13,21,'point','channelLeft','界面极化效应可形成高密度二维电子气。这里的亮点只是载流子示意。'],
 [21,29,'point','pgan','以 p 型氮化镓增强型器件为例，零栅压时，栅下通道被耗尽，器件关断。'],
 [29,37,'point','channel','施加合适的正栅压后，栅下通道可以导通。漏源电压驱动电流流动。'],
 [37,45,'explain','gate','较低栅电荷和没有硅体二极管的反向恢复过程，有利于高频开关。'],
 [45,53,'think',null,'但高频不等于没有损耗。驱动、寄生电感、电磁干扰和散热仍需优化。'],
 [53,60,'show',null,'记住：材料和器件结构带来优势，真正的系统效率还取决于电路设计。']
];
// Shorter readings follow the same electrical beats: gate control begins at 29/60.
// Each pair references an original shot, retaining its target, gesture and framing.
const GAN_READINGS=[
 GAN_SHOTS.map((shot,i)=>[i,shot[4]]),
 [
  [0,'氮化镓功率管为什么能快速开关？'],
  [1,'先看铝镓氮和氮化镓形成的异质结。'],
  [2,'界面处可以形成二维电子气。亮点代表载流子。'],
  [3,'以这种增强型器件为例，零栅压时通道关断。'],
  [4,'给栅极合适的正电压，栅下通道就能导通。'],
  [5,'栅电荷较小，有利于快速切换。'],
  [6,'开关快不等于没有损耗，还得做好散热。'],
  [7,'这是结构示意，实际设计要查数据手册。']
 ],
 [
  [0,'氮化镓功率管靠什么控制电流？'],
  [2,'异质结界面可以形成二维电子气。'],
  [4,'给增强型器件合适的正栅压，通道就能导通。'],
  [6,'开关快也有损耗，设计时别忘了散热。']
 ],
 [
  [0,'看这个增强型氮化镓管。栅压为零时，通道关断。'],
  [4,'加合适的正栅压，通道就能导通。']
 ],
 [[0,'氮化镓管靠栅极控制电流。'],[4,'栅压合适时，通道导通。']]
];
// Half seconds are exact at both 30 and 60 fps. Derive both sides of a cut from
// the same boundary, so the presenter, exported captions and voice cues agree.
function fitReading(readings,duration){
 for(const {shots,duration:source} of readings){
  const boundary=t=>Math.round(t/source*duration*2)/2;
  const timed=shots.map((s,i)=>{
   const start=boundary(s.start),end=boundary(shots[i+1]?.start??source);
   return {...s,start,duration:end-start};
  });
  if(timed.every(s=>s.duration>=1&&s.caption.length<=s.duration*6))return timed;
 }
 throw Error('当前时长不足以完整显示科普字幕，请增加时长');
}
const camera=(scene,id,keys)=>{scene.tracks=scene.tracks.filter(t=>!(t.object===id&&t.property==='position'));scene.tracks.push({object:id,property:'position',keys:keys.map(([time,value])=>({time,value,ease:'smooth'}))})};
// Reserve the left column for the presenter, below the callouts and above the
// charts. Keep horizontal coverage constant across all editor aspect presets.
function frameGan(scene,duration,ratio){
 const [w,h]=({ '4:3':[4,3], '1:1':[1,1], '9:16':[9,16] })[ratio]??[16,9];
 const halfAngle=Math.tan(Math.PI/9)*(16/9)*h/w;
 scene.camera.fov=Math.min(80,2*Math.atan(halfAngle)*180/Math.PI);
 const distance=Math.max(1,halfAngle/Math.tan(40*Math.PI/180));
 const target=scene.camera.target=[-.7,-1.86,0];
 const path=[[0,[8,2.8,15]],[6,[7.8,2.8,14.8]],[13,[7.6,2.7,14.5]],
             [29,[7.5,2.6,14]],[45,[7.8,2.8,14.8]],[60,[8,2.8,15]]];
 const keys=path.map(([t,pos])=>[t/60*duration,pos.map((v,i)=>target[i]+(v-target[i])*distance)]);
 scene.camera.position=keys[0][1];
 camera(scene,'@camera',keys);
}
const track=(object,property,keys)=>({object,property,keys:keys.map(([time,value])=>({time,value,ease:'smooth'}))});
export function speechEnvelope(text,duration){
 const units=Array.from(text).filter(x=>!/[\s，。！？、；：,.!?]/.test(x));const n=Math.max(1,units.length),step=(duration-.35)/n,keys=[{time:0,value:0}];
 for(let i=0;i<n;i++){const t=.12+i*step;keys.push({time:+(t+step*.25).toFixed(4),value:.65+(i%3)*.12},{time:+(t+step*.85).toFixed(4),value:0})}
 keys.push({time:duration,value:0});return keys.filter((k,i,a)=>k.time<=duration&&(!i||k.time>a[i-1].time)).slice(0,601);
}
export function createScienceFilm(prompt,options={}){
 const kind=classifyTopic(prompt);if(!kind)throw Error('尚未覆盖该科学主题，请选择 GaN、SiC、MOSFET、ADC、运放或 PCB');
 const duration=Math.max(6,Math.min(60,Math.round(Number(options.duration)||60))),base=electronicsScene(kind,{duration,section:kind==='gan'?.72:1,explode:0});
 base.cinema={exposure:1.05,shadow:true,focus:11,aperture:.12,vignette:.12};const source=base.captions.map(c=>c.text).join('');base.captions=[];
 let shots;
 if(kind==='gan'){
  const scale=duration/60;const gate=base.objects.find(o=>o.id==='gate');gate.position[1]=.45;
  base.objects.push({...gate,id:'pgan',name:'p-GaN 栅层',position:[0,.10,0],scale:[.8,.16,gate.scale[2]],color:'#d681bb'});
  base.labels=base.labels.filter(l=>l.object!=='buffer').slice(0,6);base.labels.push({object:'pgan',text:'p-GaN 栅层（示意）'});
  base.tracks=base.tracks.filter(t=>!(t.object==='channel'&&t.property==='opacity'));
  base.tracks.push(track('channel','opacity',[[0,.15],[29*scale,.15],[30*scale,.85],[37*scale,.85],[38*scale,.15],[39*scale,.85],[40*scale,.15],[41*scale,.85],[42*scale,.15],[43*scale,.85],[44*scale,.15],[45*scale,.85],[53*scale,.55],[duration,.55]]));
  attachGanElectrical(base,[0,29,30,37,38,39,40,41,42,43,44,45,60].map((t,i)=>({time:t/60*duration,value:[0,0,1,1,0,1,0,1,0,1,0,1,1][i]})));
  frameGan(base,duration,options.ratio);
  // Label slots alternate right/left. Match the actual projected sides.
  const order=['drain','source','gate','channelLeft','pgan','barrier','channel'];
  base.labels.sort((a,b)=>order.indexOf(a.object)-order.indexOf(b.object));
  const readings=GAN_READINGS.map(lines=>({duration:60,shots:lines.map(([index,caption])=>{
   const [start,,motion,targetId]=GAN_SHOTS[index];
   const target=targetId?base.objects.find(o=>o.id===targetId):null;
   return {start,caption,motion,target,orbit:motion==='point'?[.08,0,.92]:[0,0,1]};
  })}));
  shots=fitReading(readings,duration);
 }else{
  // Plan complete sentences before fitting. A short time limit here would drop
  // the conclusion or squeeze it into the final second without warning.
  const scripts=[
   '大家好，我是大A。'+source+'最后记住，结构是定性示意，实际设计需要参考数据手册。',
   source+'这是定性示意，设计时请查数据手册。',
   source
  ];
  shots=fitReading(scripts.map(text=>planNarration(text,base.objects)),duration);
 }
 base.review.push('讲解员、结构与归一化波形为教学示意；旁白使用离线合成时不代表真实大A音色。');
 const validated=validateScene(base),clips=[{id:'science-base',track:1,kind:'scene',scene:'generated',name:validated.title,start:0,duration,offset:0,ir:validated}];
 const actor=presenterScene('walk'),mark=kind==='gan'?[-7.3,-3.08,2.6]:[-4.4,-1.38,1.1];
 for(const shot of shots){
 const d=shot.duration,raw=directorTake(actor,shot,mark);
 if(kind==='gan'){
  raw.presenter.yaw=.93;
  for(const frame of raw.presenter.take)frame.yaw=raw.presenter.yaw;
 }
 raw.presenter.height=2.8;raw.presenter.face={blink:true,gaze:1,expression:shot.motion==='think'?'curious':shot.motion==='wave'?'happy':'neutral',speech:speechEnvelope(shot.caption,d),visemes:visemeTimeline(shot.caption,d)};
 if(shot.target){const target=raw.objects.find(o=>o.id===raw.presenter.target);target.position=shot.target.position.slice();raw.presenter.targets={...raw.presenter.targets,Head:raw.presenter.target}}
 raw.review.push('中文拼音 Viseme 与语音包络为估算；原始融合唇面仅做表面变形，不是音素强制对齐。');
 const i=clips.length;clips.push({id:'actor-'+i,track:7,kind:'scene',scene:'generated',name:'大A · '+shot.motion,start:shot.start,duration:d,offset:0,ir:validateScene(raw),nla:{layer:0}});
 clips.push({id:'caption-'+i,track:4,kind:'text',name:'科普字幕',text:shot.caption,start:shot.start,duration:d,offset:0})
 }
 return {ratio:options.ratio??'16:9',fps:options.fps??30,clips,narration:shots.map(s=>({start:s.start,end:s.start+s.duration,text:s.caption})),title:validated.title,kind,duration};
}
