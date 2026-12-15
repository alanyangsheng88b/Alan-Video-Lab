import {applyFramePatch,sampleState,normalizeState,RELEASE,JOINTS,CHANNELS,POSES,MOTIONS,EXPRESSIONS,SLOTS} from '../alan-character-core/index.mjs';
import {createTimeline,insertKey,deleteItems,moveItems,setEase,addClip,updateClip,
  resizeTimeline,boneLane,keyValue,LANES} from '../alan-character-timeline/index.mjs';
import {rotationLimits,poleFor} from '../alan-character-rig/index.mjs';
import {gripPose} from '../alan-character-interaction/grip.mjs';
import {atIndex,check,fail,own,only,number,normalizeScene,normalizeSelection,normalizedState,
  sceneObject,member,jsonData,LIMBS,COMMAND_SCHEMA_VERSION} from './schema.mjs';
import {combine,emptyAffected,guardWrite,laneImpact,sceneImpact,verifyCurveScope} from './scope.mjs';

function parentOf(n){
  if(n==='Hips')return null;
  if(n==='Spine')return 'Hips';
  if(n==='Spine1')return 'Spine';
  if(n==='Spine2')return 'Spine1';
  if(n==='Neck')return 'Spine2';
  if(n==='Head')return 'Neck';
  if(n==='HeadTop_End')return 'Head';
  const [,side,part]=/^(Left|Right)(.+)$/.exec(n);
  if(part==='UpLeg')return 'Hips';
  if(part==='Shoulder')return 'Spine2';
  if(part.startsWith('Hand')&&part!=='Hand')
    return part.endsWith('1')?side+'Hand':n.slice(0,-1)+(Number(n.at(-1))-1);
  return side+({Arm:'Shoulder',ForeArm:'Arm',Hand:'ForeArm',Leg:'UpLeg',Foot:'Leg',ToeBase:'Foot',Toe_End:'ToeBase'})[part];
}
export function queryCharacter(input,query,{scene={},selection={},locks={},version=0}={}){
  const state=normalizedState(input);
  jsonData(query);only(query,query?.op==='motion.sample'?['op','time']:['op'],['op']);
  switch(query.op){
    case 'character.info':return structuredClone({...RELEASE,commandSchemaVersion:COMMAND_SCHEMA_VERSION,
      coordinates:'right-handed +Y up, actor-local m, Euler XYZ rad, timeline s',
      channels:CHANNELS,slots:SLOTS,poses:POSES,motions:MOTIONS,expressions:EXPRESSIONS,tracks:LANES});
    case 'character.rig':return {joints:JOINTS.map(name=>({name,parent:parentOf(name),limits:rotationLimits(name)}))};
    case 'character.state':return state;
    case 'character.selection':return normalizeSelection(selection);
    case 'character.time':return state.time;
    case 'motion.sample':return sampleState(state,number(query.time,0,state.duration,'秒'));
    case 'scene.state':return normalizeScene(scene,state.duration);
    case 'project.validate':normalizeScene(scene,state.duration);return {ok:true,version,checks:['schema','character','timeline','scene']};
    case 'project.snapshot':return structuredClone({state,scene:normalizeScene(scene,state.duration),locks,selection,version});
    default:fail('OP','不允许的角色查询');
  }
}

function merge(base,patch){
  const next={...base,...patch};
  for(const k of ['bones','targets','faceControls','wardrobe','material']){
    if(!own(patch,k))continue;
    next[k]={...base[k]};
    for(const [field,x] of Object.entries(patch[k])) {
      if(x===null)delete next[k][field];
      else next[k][field]=x;
    }
  }
  return next;
}
const keysFor=(tl,id)=>{
  for(const lane of LANES){
    const row=tl.tracks[lane].find(x=>x.id===id);
    if(row)return {lane,row};
  }
  const row=tl.clips.find(x=>x.id===id);
  if(row)return {lane:'body',row};
  fail('NOT_FOUND','没有该关键帧或片段：'+id);
};
const EPSILON=1e-7;
const dimensions=['duration','fps','speed','loop'];
function cleanLane(tl,lane){
  const value={...tl,tracks:{...tl.tracks,[lane]:[]}};
  if(lane==='body')value.clips=[];
  if(lane==='speech'){
    delete value.speechText;delete value.speechTiming;
    // Audio is a separately owned local reference. Retain it for the user.
  }
  return value;
}

export function applyCommands(base,commands,locks,scope){
  let state=base.state,scene=base.scene,selection=base.selection;
  const poses={...base.poses},affected=emptyAffected(),results=[];
  const duration=()=>state.duration;
  const guardTime=t=>check(t>=0&&t<=duration()+1e-8,'命令时间超出工程时长','TIME');
  const write=(impact,range=null,time=state.time)=>{
    if(range){guardTime(range[0]);guardTime(range[1])}
    const accepted=guardWrite(impact,locks,scope,sampleState(state,time),range);
    combine(affected,accepted);return accepted;
  };
  const timeline=()=>state.timeline??createTimeline({duration:state.duration});
  const setTimeline=tl=>{state={...state,timeline:tl}};
  const guards=new Set();
  const key=(lane,time,value,ease,replace=false)=>{
    const impact=write(laneImpact(lane,value,replace),[time,time],time);
    let tl=timeline();
    const existing=tl.tracks[lane].find(k=>Math.abs(k.time-time)<EPSILON);
    // Copy the authored key directly when editing an existing timestamp.
    // Sampling would fold speech into facial controls or discard a zero-weight blend.
    const prior=existing?.value??keyValue(lane,sampleState(state,time));
    const next=replace?value:merge(prior,value);
    if(scope.range&&!guards.has(lane)){
      const [a,b]=scope.range;
      // The lane holds its endpoint by default. Anchor it immediately outside
      // the edit window; verify the sampled original again before returning.
      for(const t of [a>0?Math.max(0,a-1e-5):null,b<state.duration?Math.min(state.duration,b+1e-5):null]){
        if(t===null||tl.tracks[lane].some(k=>Math.abs(k.time-t)<EPSILON))continue;
        // A hold would flatten a linear capture curve on an unselected
        // sibling, and change the selected joint after the right boundary.
        // Preserve linear segments exactly. Nonlinear curves still go through
        // verifyCurveScope, which rejects collateral changes conservatively.
        const prior=base.state.timeline?.tracks[lane]?.findLast(k=>k.time<=t);
        const ease=prior?.ease==='linear'?'linear':'hold';
        tl=insertKey(tl,lane,t,keyValue(lane,sampleState(base.state,t)),ease);
      }
      guards.add(lane);
    }
    setTimeline(insertKey(tl,lane,time,next,ease));
    return impact;
  };
  const apply=(lane,patch)=>{
    if(scope.range||state.timeline?.tracks[lane]?.length){
      return key(lane,state.time,patch);
    }
    const impact=write(laneImpact(lane,patch));
    state=applyFramePatch(state,frame=>{
      const values=merge(frame,patch);
      return Object.fromEntries(Object.keys(patch).map(field=>[field,values[field]]));
    });
    return impact;
  };
  function command(c){
    const {op,...body}=c;
    switch(op){
      case 'character.select':
        if(c.object)check(own(scene.objects,c.object),'未导入所选物体','NOT_FOUND');
        if(c.range)guardTime(c.range[1]);
        selection=normalizeSelection({...selection,...body});
        return emptyAffected();
      case 'pose.save':{
        check(!Object.keys(scope).length,'局部选区不能保存整个姿势','SCOPE');
        check(Object.keys(poses).length<64||own(poses,c.name),'命名姿势已满','LIMIT');
        const {pose,bones,targets}=sampleState(state);
        poses[c.name]=structuredClone({pose,bones,targets});
        return emptyAffected();
      }
      case 'pose.restore':
      case 'pose.reset':{
        check(op==='pose.reset'||own(poses,c.name),'没有该姿势','NOT_FOUND');
        const impact=write(laneImpact('body',{},true));
        const patch=op==='pose.reset'?{pose:'present',bones:{},targets:{}}:poses[c.name];
        state=applyFramePatch(state,{...patch,motion:null,playing:false});
        return impact;
      }
      case 'pose.preset':return apply('body',{pose:c.id,motion:null});
      case 'pose.rotate':return apply(boneLane(c.bone),{bones:{[c.bone]:c.rotation}});
      case 'pose.pole':
      case 'pose.target':{
        const name=op==='pose.pole'?poleFor(c.limb):c.target;
        const targets={[name]:c.position};
        if(name.endsWith('Pole')&&c.position!==null){
          const limb=LIMBS.find(id=>poleFor(id)===name);
          check(sampleState(state).targets[limb],'请先设置手腕或脚踝目标','PRECONDITION');
        }
        if(c.position===null&&LIMBS.includes(name))targets[poleFor(name)]=null;
        return apply(boneLane(name),{targets});
      }
      case 'pose.grip':return apply('hands',{bones:gripPose(c.side,c.value,c.digit)});
      case 'face.expression':return apply('face',{expression:c.id,intensity:c.intensity??1,expressionBlend:c.blend??null});
      case 'face.controls':return apply('face',{faceControls:c.controls});
      case 'face.gaze':return apply('gaze',{gaze:c.gaze});
      case 'wardrobe.set':return apply('wardrobe',{wardrobe:c.wardrobe});
      case 'motion.seek':
        guardTime(c.time);
        if(scope.range)check(c.time>=scope.range[0]&&c.time<=scope.range[1],'播放头超出选区','SCOPE');
        state={...state,time:c.time};return emptyAffected();
      case 'motion.track':
        // Tracks are canonical: switching one on materialises all six lanes.
        selection={...selection,lane:c.lane};
        setTimeline(timeline());return emptyAffected();
      case 'motion.configure':{
        const {duration=state.duration,fps=state.timeline?.fps??30,speechText,speechTiming,...rest}=body;
        const tl=timeline();
        const impact=emptyAffected();
        if(dimensions.some(k=>own(c,k)&&c[k]!== (k==='fps'?tl.fps:state[k]))){
          impact.tracks=[...LANES];impact.bones=[...laneImpact('body',{},true).bones];
          impact.channels=[...CHANNELS];impact.objects=Object.keys(scene.objects);
        }
        if(speechText!==undefined||speechTiming!==undefined)impact.tracks.push('speech');
        if(impact.tracks.length)write(impact);
        check(!LANES.some(l=>tl.tracks[l].some(x=>x.time>duration))&&!tl.clips.some(x=>x.start+x.duration>duration+EPSILON)
          && !state.keyframes.some(x=>x.time>duration)&&!scene.events.some(x=>x.time>duration),
          '缩短时长会丢失已有动画或物体事件，请先裁剪','TIME');
        const next=duration===state.duration?{...tl}:resizeTimeline(tl,duration);
        if(speechText!==undefined)next.speechText=speechText;
        if(speechTiming!==undefined)next.speechTiming=speechTiming;
        if(speechTiming==='audio-duration-estimate')check(next.audio,'没有关联音频','PRECONDITION');
        state={...state,...rest,duration,time:Math.min(state.time,duration),timeline:{...next,fps}};
        return impact;
      }
      case 'motion.key':return key(c.lane,c.time,c.value,c.ease,c.replace);
      case 'motion.clear':{
        const impact=write(laneImpact(c.lane,{},true));
        setTimeline(cleanLane(timeline(),c.lane));return impact;
      }
      case 'motion.clip':{
        const impact=write(laneImpact('body',{},true),[c.start,c.start+c.duration]);
        setTimeline(addClip(timeline(),body));return impact;
      }
      case 'motion.delete':case 'motion.move':case 'motion.ease':case 'motion.updateClip':{
        const tl=timeline(),{lane,row}=keysFor(tl,c.id);
        const start=row.time??row.start,stop=start+(row.duration??0);
        const dst=c.time??c.patch?.start??start;
        const range=[Math.min(start,dst),Math.max(stop,dst+(c.patch?.duration??row.duration??0))];
        const impact=write(laneImpact(lane,{},true),range);
        if(op==='motion.delete')setTimeline(deleteItems(tl,[c.id]));
        if(op==='motion.move')setTimeline(moveItems(tl,[c.id],c.time-start));
        if(op==='motion.ease')setTimeline(setEase(tl,[c.id],c.ease));
        if(op==='motion.updateClip')setTimeline(updateClip(tl,c.id,c.patch));
        return impact;
      }
      case 'scene.add':case 'scene.transform':case 'scene.clear':{
        const exists=own(scene.objects,c.id);
        check(op!=='scene.add'||!exists,'场景物体已存在：'+c.id,'CONFLICT');
        check(op!=='scene.transform'||exists,'场景物体不存在：'+c.id,'NOT_FOUND');
        const impact=write(sceneImpact(c.id,scene.events.filter(x=>x.id===c.id)));
        const objects={...scene.objects};
        if(op==='scene.clear'){
          delete objects[c.id];scene={objects,events:scene.events.filter(x=>x.id!==c.id)};
          if(selection.object===c.id)selection={...selection,object:null};
        }else {
          objects[c.id]=sceneObject({...objects[c.id],...body});scene={...scene,objects};
        }
        return impact;
      }
      case 'scene.grasp':case 'scene.release':{
        check(own(scene.objects,c.id),'场景物体不存在：'+c.id,'NOT_FOUND');
        const previous=scene.events.filter(x=>x.id===c.id&&x.time<=c.time).at(-1);
        const following=scene.events.find(x=>x.id===c.id&&x.time>c.time);
        const impacted=previous?.op==='scene.grasp'?[previous,c]:[c];
        const impact=write(sceneImpact(c.id,impacted),[c.time,following?.time??duration()]);
        check(!previous||Math.abs(previous.time-c.time)>EPSILON,'同一时刻已有交互事件','CONFLICT');
        if(op==='scene.release')check(previous?.op==='scene.grasp','当前物体尚未抓握','PRECONDITION');
        scene={...scene,events:[...scene.events,c].sort((a,b)=>a.time-b.time)};
        return impact;
      }
      default:fail('OP','不允许的角色命令');
    }
  }
  commands.forEach((c,index)=>atIndex(index,()=>{
    const impact=command(c);
    results.push({index,op:c.op,ok:true,affected:impact});
  }));
  state=normalizedState(state);
  scene=normalizeScene(scene,state.duration);
  verifyCurveScope(base.state,state,affected,locks,scope);
  return {state,scene,selection,poses,affected,results};
}
