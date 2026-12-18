// One deterministic authoring path for library cards, audition and project data.
// Everything below is ordinary, editable SceneIR. No timers or model URLs.
import {MOTION_LIBRARY, sampleTake} from './motion-controller.mjs';
import {HAND_ACTIONS,HAND_LABELS} from './natural-motion.mjs';
import {validateScene} from './scene-ir.mjs';

export const motionLibraryActions=Object.freeze([
 ...MOTION_LIBRARY,...HAND_ACTIONS.map(id=>({id,label:HAND_LABELS[id]}))
].map(({id,label})=>Object.freeze({id,label})));
const labels=new Map(motionLibraryActions.map(({id,label})=>[id,label]));
const poses=['idle','explain','show','point','think'];
const periods={walk:1.1,run:.73,wave:1.9,jump:.9,turn:3.2,explain:3.7,point:3,think:4,show:3.5};
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const round=x=>Math.round(x*10000)/10000;
const smooth=x=>{x=clamp(x,0,1);return x*x*(3-2*x)};
const bounded=(x,a,b)=>Number.isFinite(x)&&x>=a&&x<=b;
const vector=(...values)=>values.map(round);
const heading=v=>Math.atan2(Math.sin(v),Math.cos(v));

export function motionLibraryIR({action='explain',sequence=[],duration=4,speed=1,loop=true,
 startPose='idle',endPose='hold'}={}){
 if(!labels.has(action)||!Array.isArray(sequence)||sequence.length>5||
   !Array.from(sequence).every(id=>labels.has(id)))throw Error('请选择 1 至 5 个有效的动作');
 if(!bounded(duration,1,30)||!bounded(speed,.25,2)||typeof loop!=='boolean')throw Error('动作时长、速度或循环设置无效');
 if(!poses.includes(startPose)||endPose!=='hold'&&!poses.includes(endPose))throw Error('请选择有效的起始和结束姿势');
 const actions=sequence.length?[...sequence]:[action];
 // Fixed timeline duration, not a growing concatenation of nested repeated takes.
 // Keep an explicit first key for the start pose and reserve the blend-out only
 // when requested. Fractions are sampled at 10 Hz and seek interpolates them.
 duration=Math.round(duration*10)/10;
 const n=Math.round(duration*10),blend=clamp(Math.floor((n-1)/(actions.length+1)),1,4);
 const end=endPose==='hold'?n+1:n-blend;
 const steps=[];
 let phase=0,travel=0,yaw=0,lastIndex=null;
 for(let i=0;i<=n;i++){
  const time=i/10,index=Math.floor((i-1)*actions.length/(end-1));
  const id=i===0?startPose:i>=end?endPose:actions[index];
  const mode=id==='turn'?'idle':id;
  const period=periods[id]??3.25;
  const seconds=i===0||i>=end?0:(i-1-Math.ceil(index*(end-1)/actions.length))*.1;
  const clock=Math.max(0,seconds*speed),motionTime=loop?clock:Math.min(clock,period);
  const actionTime=id==='jump'||id==='wave'?loop?motionTime%period:motionTime:0;
  const dt=index===lastIndex?Math.max(0,motionTime-steps.at(-1).motionTime):0;
  if(id==='walk'||id==='run'){
   // Accumulate stage travel before fitting the complete movement to the floor.
   phase+=dt/period;travel+=dt*(id==='run'?1.12:.58);
  }
  if(id==='turn')yaw+=Math.PI*2*dt/period;
  const sway=id==='run'?-.53:id==='walk'?.37:0;
  const previous=steps.at(-1)?.sway??0;
  steps.push({time,mode,phase,travel,yaw:heading(yaw),actionTime,motionTime,
   sway:previous+(sway-previous)*.38});
  lastIndex=index;
 }
 const distance=Math.min(travel,.92);
 const take=steps.map(({time,mode,phase,travel:x,yaw,actionTime,motionTime,sway})=>{
  const z=travel?(x/travel-.5)*distance:0;
  return {time,mode,phase,yaw:heading(yaw+sway),actionTime,motionTime,position:vector(0,0,z)};
 });
 const {bones,face}=performanceTracks(take,duration);
 const object=(id,name,position,scale,color,opacity)=>({
  id,name,shape:'box',position,scale,color,opacity,rotation:[0,0,0],metalness:.14,roughness:.52
 });
 return validateScene({
  version:2,title:'大A · '+actions.map(id=>labels.get(id)).join(' + '),duration,background:'#0c1e37',
  camera:{position:[0,1.55,5.95],target:[0,1.47,0],fov:33,autoFocus:'@presenter'},
  objects:[object('lessonStage','讲解台',[0,-.08,0],[6.25,.16,2.82],'#203751',1),
   object('pointTarget','视线与指向目标',[1.15,1.95,.32],[.08,.08,.08],'#54ddeb',0)],
  tracks:[],captions:[],signals:[],labels:[],
  presenter:{asset:'alan-original',height:2.8,position:take[0].position.slice(),yaw:0,target:'pointTarget',
   take,blendDuration:blend/10,footLock:1,balanceStrength:.55,collisionStrength:.42,boneTracks:bones,face},
  cinema:{studio:true,shadow:true,environment:.35,exposure:1.11,rimGain:1.18,fillGain:1.1,
   focus:5.9,vignette:.09,fxaa:true,batch:true},
  review:['基于 Alan 真实蒙皮的程序化动作，移动距离按讲解台范围适配。非动作捕捉，不包含配音。']
 });
}

// Independent, low-amplitude chest/head offsets and facial curves: a speaker
// breathes between phrases; the head leads the hand, not the whole body.
function performanceTracks(take,duration){
 const spine=[],head=[],expressionKeys=[],wide=[],jaw=[],vowel=[],cheek=[];
 const n=Math.min(48,Math.max(4,Math.ceil(duration*3)));
 for(let i=0;i<=n;i++){
  const time=round(duration*i/n),f=sampleTake(take,time),mode=f.mode,t=f.motionTime??time;
  const explain=['explain','show','point','wave'].includes(mode),think=mode==='think';
  const breath=Math.sin(1.66*time-.75),lead=explain?Math.sin(2.11*t-.25):0;
  const roll=think?-.05:explain?.026*Math.sin(1.8*t-.64):.009*Math.sin(1.39*time);
  const ease='smooth';
  spine.push({time,ease,value:vector(.008*breath,.033*lead,.013*Math.sin(time*1.34-.75))});
  head.push({time,ease,value:vector((think?-.045:0)+.016*Math.sin(1.6*t)-.016*lead,
    (think?-.05:0)+.027*Math.sin(1.15*t+.9),roll)});
  const smile=think?.06:mode==='wave'?.78:explain?.67:.37;
  const open=think?0:explain?.28+.105*lead:0;
  wide.push({time,value:round((think?.31:explain?.78:.55)+.08*Math.sin(1.72*time))});
  cheek.push({time,value:round(explain?.23:think?0:.09)});
  jaw.push({time,value:round(open)});
  vowel.push({time,value:round(open*.69)});
  expressionKeys.push({time,value:vector(smile+.04*smooth(.5+.5*breath),think?.57:explain?.44:.2,0,0)});
 }
 return {bones:[{bone:'Spine2',keys:spine},{bone:'Head',keys:head}],
  face:{blink:true,gaze:.17,expressionKeys,controls:{eyeWideLeft:wide,eyeWideRight:wide,
   cheekSquintLeft:cheek,cheekSquintRight:cheek,jawOpen:jaw},oralAccents:{viseme_aa:vowel}}};
}
