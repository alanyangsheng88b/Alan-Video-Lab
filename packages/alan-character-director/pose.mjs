import {Euler,Quaternion,Vector3} from 'three';
import {DEFAULT_POSITIONS,handPose,stagesFor} from '../alan-character-interaction/index.mjs';

const round=n=>Number(n.toFixed(6));
const mix=(a,b,t)=>a.map((x,i)=>round(x*(1-t)+b[i]*t));
const add=(a,b)=>a.map((x,i)=>round(x+b[i]));
const distance=(a,b)=>Math.hypot(...a.map((x,i)=>x-b[i]));
const title=side=>side==='left'?'Left':'Right';
const wrist=side=>title(side)+'Hand';
const both=side=>side==='both'?['right','left']:[side];
const label=side=>side==='both'?'双手':side==='left'?'左手':'右手';
const names={pcb:'PCB',chip:'芯片',probe:'探头'};
const armLock=(locks,side)=>locks?.bones?.some(id=>id.startsWith(title(side))&&/(?:Hand|Arm|Shoulder)/.test(id));
// G4 measured in actor metres. Used only without an evaluated rig snapshot.
const rest={LeftHand:[.16129,.33447,-.01842],RightHand:[-.15830,.32917,-.02801],
  LeftFoot:[.06836,.08008,-.06055],RightFoot:[-.06445,.08008,-.06055]};
const getJoint=(ctx,name)=>ctx.rig?.joints?.find(j=>j.name===name)?.position;
const where=(ctx,name)=>ctx.frame.targets[name]??getJoint(ctx,name)??rest[name];
const actorPoint=(ctx,item)=>{
  if(item?.space!=='world')return item;
  const root=new Quaternion().setFromEuler(new Euler(...ctx.frame.rotation,'XYZ')).invert();
  const position=new Vector3(...item.position).sub(new Vector3(...ctx.frame.position)).applyQuaternion(root).toArray();
  const rotation=new Euler().setFromQuaternion(root.multiply(
    new Quaternion().setFromEuler(new Euler(...(item.rotation??[0,0,0]),'XYZ'))
  )).toArray().slice(0,3);
  return {...item,position,rotation,space:'actor'};
};
export const restricted=ctx=>!!(ctx.scope?.tracks||ctx.scope?.objects||ctx.scope?.bones||ctx.scope?.channels||ctx.scope?.range);
export const hasLimbScope=ctx=>!!(ctx.scope?.bones||ctx.scope?.tracks||ctx.locks?.bones?.length||
  ctx.locks?.tracks?.some(t=>['body','gaze','hands'].includes(t)));
export function allow(ctx,lane){
  const {locks={},scope={}}=ctx;
  if(locks.tracks?.includes(lane)||scope.tracks&&!scope.tracks.includes(lane))return false;
  if(!scope.tracks&&scope.bones&&!['hands','body','gaze'].includes(lane))return false;
  if(!scope.tracks&&scope.channels&&lane!=='face')return false;
  if(!scope.tracks&&scope.objects)return false;
  if(lane==='gaze'&&(locks.bones?.some(b=>/^(?:Head|Neck)/.test(b))||scope.bones&&!scope.bones.includes('Head')||
      locks.channels?.some(c=>c.startsWith('eyeLook'))||scope.channels))return false;
  return true;
}
const allowedHand=(ctx,side)=>!armLock(ctx.locks,side)&&(!ctx.scope?.bones||ctx.scope.bones.includes(wrist(side)));
function activeEvent(ctx,id,t){
  return [...(ctx.scene.events??[])].filter(e=>e.id===id&&e.time<=t).sort((a,b)=>b.time-a.time)[0];
}
function component(ctx,id,t,required=false){
  const event=activeEvent(ctx,id,t);
  let item=ctx.scene.objects[id];
  if(!item){
    const {scope={},locks={}}=ctx;
    const canPlace=!locks.objects?.includes(id)&&(!restricted(ctx)||scope.objects?.includes(id)&&!scope.range);
    if(required&&!canPlace)throw Error('当前选区不能放入'+names[id]+'，请先手动添加器件或允许编辑场景。');
    item={id,space:'actor',position:[...DEFAULT_POSITIONS[id]]};
    if(canPlace){
      ctx.scene.objects[id]=item;
      ctx.commands.push({op:'scene.add',...item});
    }else if(!ctx.warnedTarget){
      ctx.warnedTarget=true;ctx.warnings.push('当前选区不能放入物体，本次仅按器件参考位置调整，不会添加器件。');
    }
  }
  const source={...actorPoint(ctx,item)};
  if(event?.op==='scene.release'&&event.position)
    source.position=actorPoint(ctx,{space:'world',position:event.position}).position;
  let stages=stagesFor(source);
  if(event?.op==='scene.grasp'){
    const side=event.side==='both'?'right':event.side;
    const hand=where(ctx,wrist(side));
    const position=add(stages.table.center,hand.map((n,i)=>n-stages.table[side+'Grip'][i]));
    stages=stagesFor({...source,position});
    // A follow-up adjustment operates on the held object, not its table pose.
    stages.hold=stages.table;
  }
  return {stages,event};
}
function preflight(ctx,side,point){
  const [arm,elbow,hand]=['Arm','ForeArm','Hand'].map(j=>getJoint(ctx,title(side)+j));
  if(!arm||!elbow||!hand)return;
  const miss=distance(arm,point)-distance(arm,elbow)-distance(elbow,hand);
  // The shoulder itself shifts under a small thorax lean, so this is only a
  // gross preflight bound. Final residuals must come from the evaluated rig.
  if(miss>.065)throw RangeError(label(side)+'目标预计超出臂长 '+Math.round(miss*1000)+' mm。请把器件移到胸前，或切换至距离更近的手。');
  if(miss>.008)ctx.warnings.push(label(side)+'接近伸展极限，预估余量不足 '+Math.round(miss*1000)+' mm；请检查实测 IK 残差。');
}

function localAdjust(ctx,goal,start,end,part,stage){
  // Insert at the existing manual hand key, not two new keys on a shared
  // Bézier segment. Even copying a locked wrist at intermediate times would
  // otherwise change that wrist's velocity and position on adjacent frames.
  const time=ctx.scope?.range?Math.max(start,Math.min(end,ctx.state.time)):ctx.state.time;
  const at=ctx.state.timeline?.tracks.hands??[];
  const keys=at.filter(k=>k.time>=start&&k.time<=end);
  const nearest=keys.reduce((best,k)=>!best||Math.abs(k.time-time)<Math.abs(best.time-time)?k:best,null);
  const handTime=nearest?.time??time;
  const side=part.hand,hand=wrist(side),p=where(ctx,hand);
  const elevated=add(p,[0,part.kind==='raise'?.09:-.06,.015]);
  const offset=part.kind==='near'?stage[side+'Point']:elevated;
  const attached=activeEvent(ctx,part.target,handTime);
  const follows=attached?.op==='scene.grasp'&&attached.point===side;
  const target=follows?offset:mix(p,offset,part.kind==='near'?.79:.85);
  preflight(ctx,side,target);
  const patch={targets:{[hand]:target}};
  if(part.kind==='near'&&!at.length)patch.bones=handPose(side,'open',.15);
  ctx.key('hands',handTime,patch);
  if(Math.abs(handTime-time)>.00001)ctx.warnings.push('为保留手部曲线，在已有的 '+handTime.toFixed(2)+' 秒手部关键帧上微调。');
  ctx.previewTime=handTime;
  ctx.step(handTime,handTime,label(side)+(part.kind==='near'?'靠近'+names[part.target]:part.kind==='raise'?'抬起':'放低'));
}
function body(ctx,goal,start,end,hasTake,local) {
  if(!(goal.lean||goal.turn||hasTake||goal.pose))return;
  if(!allow(ctx,'body')){ctx.warnings.push('保留已限定的身体轨。');return}
  const protectedSide=['right','left'].filter(side=>armLock(ctx.locks,side)||goal.protectedHands.includes(side));
  const canTwist=protectedSide.every(side=>ctx.frame.targets[wrist(side)]&&
    !ctx.locks?.bones?.some(k=>k.startsWith(title(side))&&k!==wrist(side)));
  const atReachLimit=protectedSide.some(side=>{
    const pin=ctx.rig?.constraints?.[wrist(side)];
    if(pin?.limited)return true;
    const [a,b,c]=['Arm','ForeArm','Hand'].map(j=>getJoint(ctx,title(side)+j));
    return a&&b&&c&&distance(a,b)+distance(b,c)-distance(a,c)<.014;
  });
  if(!canTwist||atReachLimit||ctx.locks?.bones?.some(n=>/^(Head|Neck|Spine)/.test(n))){
    ctx.warnings.push('躯干转动可能带动锁定关节，已保留身体姿态。可先用 IK 固定手腕位置再试。');return;
  }
  const hip=goal.lean?.103:hasTake?.064:goal.turn?.014:0;
  const angle=goal.turn?-.057:goal.lean?-.026:.012;
  const make=(pitch,yaw)=>{
    const bones={Spine:[round(pitch*.62),round(yaw*.35),0],Spine1:[round(pitch*.38),round(yaw*.65),0]};
    if(ctx.scope?.bones)for(const k of Object.keys(bones))if(!ctx.scope.bones.includes(k))delete bones[k];
    return bones;
  };
  const final=make(hip,angle);
  if(!Object.keys(final).length)return;
  if(local){
    ctx.key('body',ctx.previewTime,{bones:final});
    ctx.step(ctx.previewTime,ctx.previewTime,'胸廓轻转，保留双脚位置');return;
  }
  const base=hasLimbScope(ctx)?{}:hasTake||goal.pose?{pose:goal.pose??'attention',motion:null}:{};
  const feet=hasTake&&!hasLimbScope(ctx)?{targets:{LeftFoot:where(ctx,'LeftFoot'),RightFoot:where(ctx,'RightFoot')}}:{};
  ctx.key('body',start,{...base,...feet,bones:make(0,0)});
  if(hasTake)ctx.key('body',start+(end-start)*.34,{...feet,bones:make(.124,angle*1.3)});
  ctx.key('body',start+(end-start)*.82,{...feet,bones:final});
  ctx.step(start,end,goal.pose?'稳定站姿':goal.turn?'上身转向镜头':'躯干前倾，脚底保持支撑');
}

function offsetTarget(ctx,goal,start,end){
  const {bone,object,offset}=goal.offset;
  const time=Math.max(start,Math.min(ctx.state.time,end));
  if(object){
    const item=ctx.scene.objects[object];
    if(!item)throw Error('没有找到'+names[object]+'，请先加入场景。');
    if(activeEvent(ctx,object,time)?.op==='scene.grasp')throw Error('道具正由手部驱动。请移动抓握的手，或先释放道具。');
    const position=add(item.position,offset);
    ctx.commands.push({op:'scene.transform',id:object,position});
    ctx.step(time,time,'调整'+names[object]+'位置');ctx.previewTime=time;
    return;
  }
  const p=where(ctx,bone),next=add(p,offset);
  const hand=bone.endsWith('Hand');
  if(hand)preflight(ctx,bone.startsWith('Left')?'left':'right',next);
  if(!hand&&next[1]<(ctx.rig?.constraints?.[bone]?.floor??0))throw RangeError('脚部目标低于地面。');
  ctx.key(hand?'hands':'body',time,{targets:{[bone]:next}});
  ctx.step(time,time,'调整'+bone+' · '+Math.round(Math.hypot(...offset)*1000)+' mm');
  ctx.previewTime=time;
}
export function planPose(ctx,goal,start,end) {
  if(goal.offset){offsetTarget(ctx,goal,start,end);return true}
  const items=goal.hands,at=u=>round(start+(end-start)*u);
  const take=items.find(x=>x.kind==='take'),point=items.find(x=>x.kind==='point');
  const release=items.find(x=>x.kind==='release');
  const local=goal.protectedHands.length>0||!!ctx.locks?.bones?.length||
    items.some(x=>x.kind==='near')&&!take&&!point;
  const anchor=take?.target??point?.target??items[0]?.target??goal.look;
  const subject=anchor==='chip'&&ctx.scene.objects.pcb&&!ctx.scene.objects.chip&&!take?'pcb':anchor;
  const involved=items.some(x=>['take','near','point','release'].includes(x.kind));
  if(take&&take.hand!=='both'&&['chip','probe'].includes(subject)&&!ctx.scene.objects[subject]&&!restricted(ctx)){
    // Place a NEW loose IC/probe within the requested arm's reach. Existing
    // user-positioned parts are never moved to make the solver look good.
    if(ctx.locks.objects?.includes(subject))throw Error('器件已锁定。');
    const [x,y,z]=DEFAULT_POSITIONS[subject];
    const item={id:subject,position:[Math.abs(x)*(take.hand==='right'?-1:1),y,z],space:'actor'};
    ctx.commands.push({op:'scene.add',...item});ctx.scene.objects[subject]=item;
  }
  const {stages,event}=involved?component(ctx,subject,local?ctx.state.time:start,!!take):{};
  const view=stages?.table;
  if(items.length){
    if(!allow(ctx,'hands'))throw Error('手部轨道已锁定或未选中。');
    for(const item of items)for(const side of both(item.hand)){
      if(!allowedHand(ctx,side))throw Error(label(side)+'已锁定或不在选区。请改用另一只手。');
    }
  }
  if(take||point){
    if(take&&point&&take.target!==point.target&&!(take.target==='pcb'&&point.target==='chip'))
      throw Error('本机规则支持指向手持器件或板上芯片，独立器件请拆为两个动作。');
    const gripHands=take?both(take.hand):[];
    const fingers=point?[point.hand]:[];
    const reach=[...gripHands,...fingers];
    const holding=event?.op==='scene.grasp';
    const onset=at(ctx.score?.grasp??.34),lift=at(.61),aim=at(.86);
    if(take&&holding&&event.side!==take.hand)throw Error('这个物体还在另一只手上，请先安排释放。');
    const current=holding?stages.table:take?stages.hold:stages.table;
    const hold=goal.show?stages.lens:current;
    const restAt=Object.fromEntries(reach.map(side=>[side,where(ctx,wrist(side))]));
    for(const side of gripHands){
      preflight(ctx,side,view[side+'Grip']);preflight(ctx,side,hold[side+'Grip']);
    }
    if(point)preflight(ctx,point.hand,hold[point.hand+'Point']);
    function key(t,progress,stage,pointFraction){
      const bones={},targets={};
      for(const side of gripHands){
        targets[wrist(side)]=stage?stage[side+'Grip']:restAt[side];
        Object.assign(bones,handPose(side,'grip',progress));
      }
      if(point){
        const side=point.hand;
        targets[wrist(side)]=mix(restAt[side],hold[side+'Point'],pointFraction);
        Object.assign(bones,handPose(side,'point',pointFraction));
      }
      ctx.key('hands',t,{targets,bones});
    }
    key(start,holding?1:0,holding?view:null,0);
    if(take){
      if(!holding){
        key(at(.26),.19,view,0);
        key(onset,1,view,0);
        const grasp={op:'scene.grasp',id:subject,side:take.hand,time:onset};
        if(point)Object.assign(grasp,{point:point.hand,pointStart:at(.86),pointEnd:end});
        ctx.commands.push(grasp);
        ctx.scene.events.push(grasp);
      }
      key(lift,1,current,point ? .1 : 0);
      ctx.step(start,onset,label(take.hand)+'接近并握住'+names[subject]);
      ctx.step(onset,lift,'手指保持接触，抬起'+names[subject]);
    }
    if(!release){key(aim,1,hold,1);key(end,1,hold,1)}
    if(point)ctx.step(take?lift:start,end,label(point.hand)+'食指指向'+names[point.target]);
    ctx.previewTime=at(.94);
  }
  if(release){
    if(!ctx.scene.objects[subject]||!ctx.scene.events.some(e=>e.op==='scene.grasp'&&e.id===subject))
      throw Error('暂无拿取事件，请先抓握器件。');
    const side=event?.side??take?.hand??release.hand;
    if(release.hand!==side&&release.hand!=='both')throw Error('释放的手与抓握手不一致。');
    const put=take?at(.91):at(.67);
    // A release stores absolute host metres. Otherwise the prop teleports
    // to actor-local coordinates when the actor's root is not at the origin.
    const source=ctx.scene.objects[subject];
    const position=source.space==='world'?[...source.position]:new Vector3(...source.position)
      .applyEuler(new Euler(...ctx.frame.rotation,'XYZ')).add(new Vector3(...ctx.frame.position)).toArray();
    const cmd={op:'scene.release',id:subject,time:put,position};
    ctx.commands.push(cmd);ctx.scene.events.push(cmd);
    for(const hand of both(side)){
      const target=wrist(hand),resting=stagesFor(actorPoint(ctx,ctx.scene.objects[subject])).table;
      ctx.key('hands',take?at(.68):start,{targets:{[target]:take?stages.hold[hand+'Grip']:where(ctx,target)},bones:handPose(hand,'grip')});
      ctx.key('hands',put,{targets:{[target]:resting[hand+'Grip']},bones:handPose(hand,'grip')});
      ctx.key('hands',end,{targets:{[target]:add(resting[hand+'Grip'],[hand==='right'?-.03:.03,0,-.02])},bones:handPose(hand,'open')});
    }
    ctx.step(take?at(.68):start,end,'放回并松开'+names[subject]);
  }
  for(const item of items){
    if(!['near','raise','lower','open','fist'].includes(item.kind))continue;
    for(const side of both(item.hand)){
      const target=wrist(side);
      if(local&&['near','raise','lower'].includes(item.kind)){
        localAdjust(ctx,goal,start,end,{...item,hand:side},view);continue;
      }
      if(['fist','open'].includes(item.kind)){
        const closed=item.kind==='fist',form=handPose(side,closed?'grip':'open',goal.gain);
        ctx.key('hands',start,{bones:Object.fromEntries(Object.keys(form).map(k=>[k,ctx.frame.bones[k]??[0,0,0]]))});
        ctx.key('hands',at(.65),{bones:form});ctx.step(start,end,label(side)+(closed?'握拳':'张开'));continue;
      }
      const p=where(ctx,target);
      ctx.key('hands',start,{targets:{[target]:p}});
      ctx.key('hands',at(.78),{targets:{[target]:add(p,[0,item.kind==='raise'?.09:-.06,.015])}});
      ctx.step(start,end,label(side)+(item.kind==='raise'?'抬起':'放低'));
    }
  }
  body(ctx,goal,start,end,!!take,local);
  if((goal.look||goal.headDown||goal.turn&&!local)&&!goal.reveal&&allow(ctx,'gaze')){
    const atLens=goal.look==='lens'||goal.turn&&!goal.look;
    const board=goal.look==='chip'&&ctx.scene.objects.pcb&&!ctx.scene.objects.chip;
    const stagesAt=stages??(!atLens&&goal.look?component(ctx,board?'pcb':goal.look,start).stages:null);
    const target=atLens?[0,.658,1.8]:stagesAt?.[take?'hold':'table']?.[goal.look==='pcb'?'center':'chip']??[0,.485,.54];
    const aim=goal.headDown&&stagesAt?mix([0,.605,.72],target,.74):target;
    const gaze=atLens?[0,0]:[round(Math.max(-.45,Math.min(.45,target[0]*2))),goal.headDown?-.33:-.25];
    const first=ctx.frame.targets.Head??[0,.658,1.8];
    ctx.key('gaze',start,{gaze:ctx.frame.gaze,targets:{Head:first}});
    if(take)ctx.key('gaze',at(.24),{gaze:[gaze[0],-.36],targets:{Head:mix(first,stages.table.chip,.87)}});
    ctx.key('gaze',at(take?.64:.53),{gaze,targets:{Head:aim}});
    ctx.key('gaze',end,{gaze:[gaze[0],round(gaze[1]*.95)],targets:{Head:aim}});
    ctx.step(start,end,atLens?'视线回到镜头':'视线先行，头部跟随');
  }
  return local;
}
export function eyeTarget(ctx,goal,start){
  if(!goal.look||goal.look==='lens'||!allow(ctx,'gaze'))return null;
  const id=goal.look==='chip'&&ctx.scene.objects.pcb&&!ctx.scene.objects.chip?'pcb':goal.look;
  const point=component(ctx,id,start).stages.table.chip;
  return {from:[round(Math.max(-.4,Math.min(.4,point[0]*1.8))),-.32],target:point};
}
