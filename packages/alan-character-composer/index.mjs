// A retimeable score, not a video or a hidden second timeline. The output is
// unprivileged and MUST go through the same scope/locks as any human proposal.
import {normalizeState,sampleState} from '../alan-character-core/index.mjs';
import {LANES} from '../alan-character-timeline/index.mjs';
import {generateMandarin} from '../alan-character-viseme/index.mjs';
import {revelationKeys} from '../alan-character-acting/index.mjs';
import {STAGES,handPose} from '../alan-character-interaction/index.mjs';
export {validatePerformanceAsync} from './quality.mjs';

const labels=['站立观察电路板','右手取板','左手指向芯片','从疑惑到领悟','面向镜头展示'];
function score(beats,duration){
  if(!Number.isFinite(duration)||duration<1||duration>30)throw RangeError('片段时长应在 1–30 秒之间');
  const rows=beats??labels.map((label,i)=>({start:duration*i/5,end:duration*(i+1)/5,label}));
  if(!Array.isArray(rows)||rows.length!==5)throw TypeError('请提供五个动作时段');
  return Array.from(rows,({start,end,label},i)=>{
    if(!Number.isFinite(start)||!Number.isFinite(end)||end-start<.2||
       Math.abs(start-(rows[i-1]?.end??0))>1e-6||end>duration||
       (i===4&&Math.abs(end-duration)>1e-6))throw RangeError('五个时段应连续，每段至少 0.2 秒');
    return {start,end,label:typeof label==='string'&&label.trim()?label.slice(0,96):labels[i]};
  });
}

export function composeDemonstration({state={},fps=30,duration=10,scene,beats}={}){
  const steps=score(beats,duration);
  const at=(beat,fraction)=>{
    const {start,end}=steps[beat];
    return fraction===1?end:start+(end-start)*fraction;
  };
  if(!Number.isInteger(fps)||fps<1||fps>120)throw RangeError('无效的时间轴帧率');
  const s=sampleState(normalizeState(state));
  // This is a new whole take. Replace only its articulated tracks and the
  // PCB fixture after the user reviews the diff; never synthesize unlocks.
  const commands=LANES.filter(lane=>s.timeline?.tracks[lane].length||
    (lane==='body'&&s.timeline?.clips.length)).map(lane=>({op:'motion.clear',lane}));
  if(scene?.objects?.pcb)commands.push({op:'scene.clear',id:'pcb'});
  const {table,hold,lens}=STAGES, grab=at(1,.4);
  commands.push({op:'motion.configure',duration,fps,speed:1,loop:false,playing:false,
      speechText:'芯片在这里。大家看。',speechTiming:'text-estimate'},
    {op:'scene.add',id:'pcb',position:[...table.center],space:'actor'},
    {op:'scene.grasp',id:'pcb',side:'right',time:grab,point:'left',
      pointStart:at(2,.42),pointEnd:at(3,.48)});
  const key=(lane,time,value,ease='smooth')=>commands.push({op:'motion.key',lane,time,value,ease,replace:true});

  // Keep the same V11 planted stance across beats: interpolating the actor
  // root instead would slide both feet while the torso turns. Hand and eye
  // targets use canonical actor metres (not the 2.8-unit render stage).
  const body=(time,pitch,yaw,roll=0)=>key('body',time,{
    pose:'attention',motion:null,position:s.position,rotation:s.rotation,stride:s.stride,
    bones:{Spine:[pitch*.55,yaw*.35,roll],Spine1:[pitch*.45,yaw*.65,0]}
  });
  body(0,.038,-.024);
  body(at(0,.66),.071,-.058,-.011);
  body(grab,.117,-.086,-.018);
  body(at(1,1),.065,-.05);
  body(at(2,.42),.08,-.066,.012);
  body(at(3,.3),.052,-.045,.014);
  body(at(3,.86),.018,-.019);
  body(at(4,.72),.009,0);

  // Explicit approach, contact dwell, lift and hold. An absent arm target
  // switches ownership discretely in legacy takes; here both targets are
  // present from t=0 for continuous IK throughout the entire sequence.
  const restR=[-.164,.365,.014], restL=[.168,.364,.019];
  const grasp=handPose('right','grip'), point=handPose('left','point');
  const hands=(time,right,left,bones={})=>key('hands',time,{
    targets:{RightHand:[...right],LeftHand:[...left]},bones
  });
  hands(0,restR,restL);
  hands(at(1,0),[-.155,.37,.03],restL);
  hands(at(1,.24),table.right,restL);
  hands(grab,table.right,restL,grasp);
  hands(at(1,.92),hold.right,[.166,.38,.04],grasp);
  // A direct lift rolls the left palm through the forearm's +Z singularity.
  // The outward arc keeps pronation continuous on approach and withdrawal.
  const arc=[.202,.46,.10];
  hands(at(2,.13),hold.right,arc,grasp);
  hands(at(2,.42),hold.right,hold.left,{...grasp,...point});
  hands(at(3,.48),hold.right,hold.left,{...grasp,...point});
  hands(at(3,.76),hold.right,arc,grasp);
  hands(at(3,.98),hold.right,[.166,.385,.052],grasp);
  hands(at(4,.66),lens.right,restL,grasp);

  const look=(t,target,gaze,roll=0)=>key('gaze',t,{
    gaze,targets:{Head:[...target]},bones:{Head:[0,0,roll]}
  });
  look(0,table.chip,[.1,-.34]);
  look(at(0,.68),table.chip,[.17,-.46],-.025);
  look(grab,table.chip,[.2,-.42]);
  look(at(1,.91),hold.chip,[.11,-.26]);
  look(at(2,.55),hold.chip,[.13,-.31],.032);
  look(at(3,.27),hold.chip,[.17,-.33],.092);
  look(at(3,.71),hold.chip,[.085,-.15],-.015);
  look(at(4,.37),[0,.658,1.8],[0,.025]);
  look(at(4,.92),[0,.658,1.8],[0,0]);

  key('face',0,{expression:'neutral',intensity:.72});
  key('face',at(1,.84),{expression:'smile',intensity:.32});
  key('face',at(2,.88),{expression:'neutral',intensity:.64});
  for(const k of revelationKeys({start:at(3,0),end:at(3,1),includeGaze:false}))
    key(k.lane,k.time,k.value,k.ease);
  key('face',at(4,.82),{expression:'happy',intensity:.68});
  for(const [i,line] of [[2,'芯片在这里。'],[4,'大家看。']]){
    const offset=at(i,.09);
    for(const row of generateMandarin(line,{duration:at(i,.94)-offset,offset,intensity:.82}))
      key('speech',row.time,row.value,row.ease);
  }
  key('wardrobe',0,{wardrobe:s.wardrobe,material:s.material});
  const previewTime=at(2,.58);
  commands.push({op:'motion.seek',time:previewTime});
  return {commands,steps,previewTime,warnings:[
    '将重排六条轨道和 PCB；请先对比，接受后仍可撤销。',
    '「芯片在这里。大家看。」为规则估时口型，不含录音或声学对齐。'
  ]};
}
