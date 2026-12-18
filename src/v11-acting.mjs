// Authored acting studies for the original 65-joint Alan rig. These templates
// compile into existing SceneIR curves (no new transport or opaque clip type).
import {authorAlanWalk} from './v11-gait.mjs';
import {motionLibraryIR} from './motion-library-take.mjs';
import {validateScene,sample} from './scene-ir.mjs';
import {handChannel} from './natural-motion.mjs';

// [id, label, underlying FK/IK pose, hold time, head XYZ°, thorax XYZ°,
//  left and right finger profile, expression]. Null = keep that solver,
//  particularly the articulated thumb/index opposition on pinch and OK.
// Coordinates are anatomical, not mirrored screen coordinates.
const studies={
 '讲解':[
 ['present','自然讲解','explain',.94,[1,-4,1],[-1,4,0],null,'relax','smile'],
 ['welcome','欢迎入场','wave',.48,[-3,-5,4],[1,2,-1],'open',null,'happy'],
 ['intro','开场致意','show',.69,[4,0,0],[3,0,0],'open','open','smile'],
 ['listen','侧耳倾听','idle',1.1,[3,13,8],[1,5,-2],null,null,'curious'],
 ['emphasize','强调重点','number1',.8,[-3,-8,-3],[-2,6,1],null,'grip','smug'],
 ['consider','托腮思考','think',1.8,[-5,8,-5],[0,-5,1],null,null,'curious'],
 ['conclude','总结收势','explain',2.4,[4,3,-2],[3,-5,1],'relax','relax','smile'],
 ['invite','邀请提问','show',2.1,[-2,11,5],[0,7,-2],'open','relax','curious'],
 ['attention','准备开讲','idle',0,[0,0,0],[0,0,0],'relax','relax','neutral'],
 ['bow','微鞠躬','idle',.64,[8,0,0],[8,0,0],'open','open','smile']],
 '器件':[
 ['locate','指向器件','point',.52,[2,12,-1],[0,5,0],null,'relax','neutral'],
 ['probe','探针示意','pinch',1.4,[10,11,2],[5,9,0],null,'grip','curious'],
 ['readout','读表','idle',.8,[8,-14,2],[4,-7,-2],null,null,'neutral'],
 ['board','双手托板','lift',1.3,[9,1,0],[1,0,0],null,null,'neutral'],
 ['detail','观察焊点','pinch',1.7,[12,15,-4],[7,3,2],null,'relax','curious'],
 ['scale','尺寸对比','show',1.21,[6,8,1],[2,7,-1],'pinch','open','smile'],
 ['notch','辨认缺口','point',1.24,[7,16,-5],[3,10,0],null,'pinch','curious'],
 ['turnover','翻面说明','flip',.44,[6,7,-3],[2,4,1],null,'open','smile'],
 ['firm','握持仪器','grip',.67,[3,6,0],[-2,4,-1],null,'grip','neutral'],
 ['verify','完成核对','ok',1.4,[-3,-4,5],[-1,-4,-2],null,'relax','smile']],
 '展示':[
 ['offer','向前托举','lift',.72,[0,-5,1],[3,0,0],'open','open','happy'],
 ['left','转看左侧','show',.2,[0,20,3],[1,11,-1],'open','relax','neutral'],
 ['right','转看右侧','show',2.3,[0,-20,-3],[1,-11,1],'relax','open','neutral'],
 ['above','仰看图表','point',1.45,[-13,10,-2],[-3,4,-1],null,'relax','surprised'],
 ['below','俯视台面','show',2.65,[13,0,0],[5,0,0],'open','open','neutral'],
 ['compare','双掌比较','show',1.91,[2,-9,-3],[1,-6,2],null,null,'curious'],
 ['small','小器件示意','pinch',.52,[3,9,4],[0,3,1],null,'open','smile'],
 ['large','展开双臂','show',.86,[-4,0,0],[-3,0,0],'open','open','excited'],
 ['back','背面示意','flip',1.71,[4,13,3],[1,9,-2],null,'grip','neutral'],
 ['focus','目视镜头','explain',1.6,[0,0,0],[-2,-4,0],'open','grip','neutral']],
 '手势':[
 ['count1','单指提示','number1',.54,[0,7,3],[1,4,-2],null,null,'smile'],
 ['count2','两点说明','number2',.9,[-1,3,-2],[1,2,0],null,'relax','smile'],
 ['count3','三项要点','number3',1.1,[3,9,1],[0,4,2],null,'grip','neutral'],
 ['count4','四步流程','number4',1.2,[-2,6,-4],[1,-4,0],null,'relax','happy'],
 ['count5','五指展开','number5',.6,[-3,0,4],[-2,3,-1],null,'open','happy'],
 ['agree','肯定手势','ok',1,[3,1,0],[2,0,0],null,'grip','smug'],
 ['stop','停一下','wave',.41,[1,1,-3],[-4,-2,1],'open','relax','neutral'],
 ['caution','提醒注意','point',.92,[1,0,-6],[3,2,1],null,'fist','angry'],
 ['promise','握拳鼓励','grip',.74,[-5,-3,2],[-1,5,-1],'fist','fist','excited'],
 ['bye','告别停姿','wave',1.23,[-3,5,8],[1,4,-3],'open','open','wink']],
 '情绪':[
 ['cheer','惊喜','show',.96,[-7,0,2],[-4,0,0],'open','open','excited'],
 ['amused','忍俊不禁','think',1.03,[6,-6,-5],[2,-4,2],null,null,'smile'],
 ['joy','开怀大笑','explain',1.78,[-9,0,4],[-3,-1,0],'relax','open','laugh'],
 ['proud','自信得意','idle',1.61,[-7,-8,2],[-4,-3,-1],'grip','relax','smug'],
 ['puzzle','困惑歪头','show',.7,[1,9,10],[1,4,-3],'open','open','curious'],
 ['sigh','失落垂首','idle',1.82,[14,0,-3],[6,0,0],'relax','relax','sad'],
 ['stern','严肃提醒','number1',1.1,[3,0,0],[3,2,0],null,'fist','angry'],
 ['challenge','挑衅侧望','explain',2.25,[-3,11,-7],[-2,-6,3],'point','grip','taunt'],
 ['wink','俏皮眨眼','ok',.9,[-1,-4,8],[0,5,-3],null,null,'wink'],
 ['startle','惊讶后仰','idle',.4,[-7,2,1],[-6,0,0],'open','open','surprised']],
 '课堂':[
 ['question','举手提问','wave',.77,[-4,7,1],[-1,3,0],'number1','grip','curious'],
 ['review','回顾上节','explain',2.74,[3,-13,3],[2,-7,-1],'relax','point','neutral'],
 ['underline','指出重点','point',1.93,[0,3,2],[-2,5,1],null,'grip','smile'],
 ['example','举例说明','explain',.48,[4,11,-3],[3,6,1],'number2','open','smile'],
 ['wonder','设想结果','think',2.2,[-11,-10,6],[-3,-2,-2],null,null,'curious'],
 ['mistake','示范错例','flip',2.4,[2,-8,-6],[1,0,2],null,'relax','sad'],
 ['answer','揭晓答案','show',.35,[-2,4,-1],[-1,1,0],'ok','open','happy'],
 ['drill','动手练习','grip',1.26,[9,7,1],[5,4,-1],null,'pinch','neutral'],
 ['feedback','鼓励反馈','ok',1.28,[5,0,-4],[3,1,0],null,'open','happy'],
 ['thanks','致谢','idle',.72,[6,-6,2],[5,-3,-1],'relax','open','smile']]
};

// [id, label, modes in performance order, beat(s), emotion, head gesture].
// Beats are normalized time, not frame counts. A single clip can be scrubbed,
// exported or re-opened without a ticking controller or any in-memory presets.
const scores={
 '讲解':[
 ['explain','站立讲解',['explain'],[.22,.64],'smile','nod'],
 ['greet','挥手开场',['wave','explain'],[.16,.62],'happy','welcome'],
 ['present','双手展示',['show'],[.24,.68],'happy','open'],
 ['introduce','引出主题',['show','point'],[.17,.57],'smile','direct'],
 ['reason','推理思考',['think','explain'],[.17,.59],'curious','think'],
 ['affirm','点头肯定',['idle'],[.27,.57],'smile','nod'],
 ['deny','摇头否定',['idle'],[.16,.46,.76],'neutral','no'],
 ['ask','提问互动',['show','think'],[.21,.74],'curious','ask'],
 ['summarize','总结收束',['number1','explain','idle'],[.14,.49,.85],'smile','nod'],
 ['farewell','挥手告别',['explain','wave'],[.24,.7],'wink','welcome']],
 '器件':[
 ['point','指向器件',['point'],[.21,.61],'neutral','direct'],
 ['inspect','观察电路板',['lift','think'],[.23,.58],'curious','down'],
 ['chip','捏取示意',['pinch','lift'],[.22,.67],'smile','down'],
 ['scope','示波器读数示意',['grip','point'],[.18,.64],'neutral','read'],
 ['detail','局部讲解',['point','pinch','explain'],[.16,.5,.79],'curious','direct'],
 ['test','探测核对示意',['grip','pinch','ok'],[.16,.45,.84],'smile','read'],
 ['twoSides','正反面示意',['lift','flip','show'],[.12,.52,.78],'happy','open'],
 ['compare','左右对比',['show'],[.21,.68],'curious','compare'],
 ['sequence','三步操作',['number1','number2','number3'],[.17,.5,.83],'smile','nod'],
 ['success','验证成功',['think','ok'],[.18,.64],'happy','welcome']],
 '移动与情绪':[
 ['walk','行走',['walk'],[],null,'none'],
 ['run','小跑',['run'],[],null,'none'],
 ['pivot','踏步转身',['turn'],[],null,'none'],
 ['approach','走近讲解',['walk','explain'],[.68],'smile','nod'],
 ['pause','走停观察',['walk','think'],[.75],'curious','think'],
 ['surprise','意外发现',['think','show'],[.55],'surprised','start'],
 ['laugh','开怀回应',['explain','show'],[.26,.43,.61],'laugh','laugh'],
 ['concern','犹豫思量',['idle','think'],[.21,.64],'sad','down'],
 ['remind','严肃提醒',['number1','point'],[.25,.57],'angry','direct'],
 ['finish','鞠躬谢幕',['idle'],[.47],'smile','bow']]
};
function catalog(data){
 const items=new Map();
 for(const [group,rows] of Object.entries(data))for(const row of rows){
  const [id,label,...params]=row;
  if(items.has(id))throw Error('重复角色预设：'+id);
  items.set(id,{entry:Object.freeze({id,label,group}),params});
 }
 return {entries:Object.freeze([...items.values()].map(x=>x.entry)),items};
}
const stills=catalog(studies),motions=catalog(scores);
export const v11Poses=stills.entries,v11Actions=motions.entries;
// Serialized JSON never preserves signed zero. Quantization on either side
// of a stage crossing can otherwise dirty an untouched, freshly opened clip.
const positiveZero=v=>Object.is(v,-0)?0:v;
function normalizeKeys(p){
 for(const k of p.take)k.position=k.position.map(positiveZero);
 for(const tr of p.boneTracks)for(const k of tr.keys)k.value=k.value.map(positiveZero);
}
const rad=a=>a.map(v=>v*Math.PI/180);
const key=(time,value)=>({time,value,ease:'smooth'});
const unit=x=>Math.min(1,Math.max(0,x));
const smooth=x=>unit(x)**2*(3-2*unit(x));
const pulse=(x,c,w)=>smooth(1-Math.abs((x-c)/w));
const forms={
 none:[0,0,0],nod:[7,0,0],welcome:[-3,-6,4],open:[-4,5,1],direct:[3,13,-1],
 think:[-6,7,-5],no:[0,14,1],ask:[-2,6,9],down:[12,5,1],read:[9,-10,1],
 compare:[2,18,-2],start:[-10,0,2],laugh:[-7,1,3],bow:[9,0,0]
};
function gesture(profile,beats,x,torso=false){
 const sign=profile==='no'||profile==='compare';
 const w=profile==='bow'?.37:profile==='laugh'?.11:profile==='nod'?.12:.215;
 const amplitude=beats.reduce((v,c,i)=>v+(sign&&i%2?-1:1)*pulse(x,c+(torso?.028:0),w),0);
 const gain=torso?(profile==='bow'?.94:.28):1;
 return rad(forms[profile].map(v=>v*amplitude*gain));
}
function createPose(ir,params){
 const [mode,t,head,body,left,right,emotion]=params,p=ir.presenter;
 const frame={mode,time:0,position:[0,0,0],yaw:0,phase:0,actionTime:mode==='wave'?t:0,motionTime:t};
 p.take=[frame,{...frame,time:ir.duration}];
 p.boneTracks=[{bone:'Head',keys:[key(0,rad(head))]},{bone:'Spine2',keys:[key(0,rad(body))]}];
 const tracks={};
 if(left)tracks.Left=[key(0,handChannel(left))];
 if(right)tracks.Right=[key(0,handChannel(right))];
 if(left||right)p.handTracks=tracks;
 p.face={blink:true,gaze:mode==='point'?.34:0,clips:[{
  id:'v11-held',preset:emotion,start:0,duration:ir.duration,intensity:1,entry:0,exit:0,group:'all'
 }]};
}
// Fit complete planted turns to a loop. A short/slow clip looks around
// and comes back rather than teleporting from a partial turn on replay.
// Leave the final half-stride for the trailing shoe to catch up; both feet
// then have an actual zero-heading phaseAnchor at the cut.
function loopPivot(p){
 const frames=p.take,n=frames.length-1;
 let angleTravel=0;
 for(let i=1;i<=n;i++){
  const step=frames[i].yaw-frames[i-1].yaw;
  angleTravel+=Math.abs(Math.atan2(Math.sin(step),Math.cos(step)));
 }
 const turns=angleTravel/(2*Math.PI);
 const full=Math.floor(turns+.16);
 const cycles=full?6*full:Math.max(1,Math.round(turns*6));
 const stop=n-Math.max(1,Math.round(n*.5/cycles));
 const ramp=Math.min(.18,Math.max(.06,.1+.2*(turns-full)));
 const progress=x=>(x<ramp?x*x/(2*ramp):x>1-ramp?1-ramp-(1-x)**2/(2*ramp):x-ramp/2)/(1-ramp);
 for(let i=0;i<=n;i++){
  const f=frames[i],x=Math.min(1,i/stop);
  const angle=full?full*progress(x)*2*Math.PI:
   turns*Math.PI*(1-Math.cos(2*Math.PI*x))*.5;
  f.mode='walk';
  f.yaw=i>=stop?0:Math.atan2(Math.sin(angle),Math.cos(angle));
  f.phase=i<stop?(cycles-.5)*x:cycles-.5+.5*(i-stop)/(n-stop);
 }
 for(const track of p.boneTracks)track.keys.at(-1).value=track.keys[0].value.slice();
}
function createAction(ir,params,loop){
 const [sequence,beats,emotion,profile]=params,p=ir.presenter,d=ir.duration;
 if(sequence[0]==='turn'&&loop)loopPivot(p);
 else if(sequence[0]==='turn'){
  // The stock turn spins on two planted shoes. Give each foot a swing
  // interval so the existing per-stance world-space anchors can pivot.
  let phase=0,previous=0;
  for(const frame of p.take){
   const dy=frame.yaw-previous;
   phase+=Math.abs(Math.atan2(Math.sin(dy),Math.cos(dy)))*3/Math.PI;
   previous=frame.yaw;
   frame.phase=phase;frame.mode='walk';
  }
 }
 if(beats.length){
  // Include gesture peaks in addition to the regular breathing samples.
  const n=Math.min(34,Math.max(12,Math.ceil(d*4)));
  const ts=[...new Set([...Array.from({length:n+1},(_,i)=>d*i/n),...beats.flatMap(c=>[c-.11,c,c+.028,c+.11].map(x=>unit(x)*d))].map(t=>+t.toFixed(5)))].sort((a,b)=>a-b);
  for(const tr of p.boneTracks){
   const torso=tr.bone==='Spine2',old=tr.keys;
   tr.keys=ts.map(time=>{
    const offset=gesture(profile,beats,time/d,torso);
    return key(time,sample(old,time).map((v,i)=>v+offset[i]));
   });
  }
 }
 // No synthetic speech or constantly open jaw in a silent movement.
 p.face={blink:true,gaze:profile==='direct'?.35:.12,performanceSeed:1107};
 if(sequence.length===1&&sequence[0]==='walk'){
  // Meet the viewer mid-stride; selecting a different card still replaces
  // this ordinary editable expression, not the gait or explicit speech.
  p.face.gaze=0;
  p.face.clips=[{id:'v11-acting',preset:'smile',start:.24*d,duration:.63*d,
   intensity:.70,entry:Math.min(.62,.21*d),exit:Math.min(.69,.23*d),group:'all'}];
  for(const tr of p.boneTracks)tr.keys.at(-1).value=tr.keys[0].value.slice();
 }
 if(emotion){
  const start=profile==='start'?.4*d:0,end=profile==='start'?.92*d:d;
  p.face.clips=[{id:'v11-acting',preset:emotion,start,duration:end-start,intensity:profile==='laugh'?.92:.78,
   entry:Math.min(.41,(end-start)*.21),exit:Math.min(.44,(end-start)*.22),group:'all'}];
 }
}

export function v11ActingScene({pose,action,duration=4,speed=1,loop=true,stride=1}={}){
 if((pose===undefined)===(action===undefined))throw Error('请单独选择一个姿势或动作');
 const still=pose!==undefined;
 const row=(still?stills:motions).items.get(still?pose:action);
 if(!row)throw Error('未识别的角色表演');
 const sequence=still?[]:row.params[0];
 const ir=motionLibraryIR({action:sequence[0]??'idle',sequence,duration,speed,loop});
 if(sequence[0]==='walk')authorAlanWalk(ir,{speed,stride,loop});
 ir.title='Alan · '+row.entry.label;
 if(still)createPose(ir,row.params);else createAction(ir,row.params,loop);
 ir.review=['真实骨骼与可编辑曲线。器件动作是手势示意，未自动添加器件或创建接触约束。'];
 normalizeKeys(ir.presenter);
 return validateScene(ir);
}

// Recompile against the existing scene, not a replacement scene. Respect the
// original actor placement, heading, camera, IK targets, speech, authored
// expressions, other bone channels, clip duration and all non-actor data.
export function mergeV11Acting(scene,settings={}){
 const out=validateScene(scene),p=out.presenter;
 if(!p)throw Error('请先选择含有 Alan 的片段');
 const d=out.duration,src=v11ActingScene({...settings,duration:Math.min(30,d)}),q=src.presenter;
 const origin=q.take[0].position,anchor=p.take?.[0]?.position??p.position;
 const yaw=p.take?.[0]?.yaw??p.yaw,cs=Math.cos(yaw),sn=Math.sin(yaw);
 // Long scenes retain the native duration: play once then hold. An ending
 // partial tick is trimmed to length without emitting duplicate key times.
 const scale=Math.min(1,d/src.duration),align=t=>Math.min(d,t*scale);
 const retime=keys=>keys.map(k=>({...k,time:align(k.time)}));
 p.take=retime(q.take).map(k=>{
  const x=k.position[0]-origin[0],z=k.position[2]-origin[2];
  return {...k,position:[anchor[0]+x*cs+z*sn,anchor[1]+k.position[1]-origin[1],anchor[2]+z*cs-x*sn],
   yaw:Math.atan2(Math.sin(yaw+k.yaw),Math.cos(yaw+k.yaw))};
 });
 delete p.motion;
 p.boneTracks=[...(p.boneTracks??[]).filter(tr=>tr.bone!=='Head'&&tr.bone!=='Spine2'),
  ...q.boneTracks.map(tr=>({...tr,keys:retime(tr.keys)}))];
 // Do not erase custom digit animation or interfere with explicit IK.
 // A V11-held pose can be replaced, but only its own static digit keys.
 const owned=p.face?.clips?.some(c=>c.id==='v11-held');
 for(const side of ['Left','Right']){
  if(p.targets?.[side+'Hand']||p.handPose?.[side]||p.grasps?.some(g=>g.side===side))continue;
  const track=p.handTracks?.[side];
  if(track&&(!owned||track.length!==1||track[0].time!==0))continue;
  if(q.handTracks?.[side]){
   p.handTracks??={};p.handTracks[side]=retime(q.handTracks[side]);
  }else if(track)delete p.handTracks[side];
 }
 if(p.handTracks&&!Object.keys(p.handTracks).length)delete p.handTracks;
 p.blendDuration=q.blendDuration;
 p.footLock??=q.footLock;
 p.balanceStrength??=q.balanceStrength;
 const face=p.face??=q.face;
 const prior=(face.clips??[]).filter(c=>c.id!=='v11-held'&&c.id!=='v11-acting');
 if(prior.length)face.clips=prior;
 else if(q.face.clips&&!face.arkitTrack&&!face.expressionKeys&&!face.controls&&
         !(settings.action==='walk'&&(face.speech||face.visemes))){
  face.clips=q.face.clips.map(item=>({...item,start:item.start*scale,duration:item.duration*scale,
   entry:item.entry*scale,exit:item.exit*scale}));
 }else delete face.clips;
 normalizeKeys(p);
 return validateScene(out);
}
