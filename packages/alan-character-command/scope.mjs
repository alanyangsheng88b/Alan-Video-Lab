// Permissions are evaluated over semantic write sets, not just command names.
// For example, changing an elbow pole or a body clip can move a locked hand.
import {JOINTS,TARGETS,CHANNELS,sampleState} from '../alan-character-core/index.mjs';
import {boneLane} from '../alan-character-timeline/index.mjs';
import {check,own,normalizeLocks} from './schema.mjs';

const categories=['bones','tracks','channels','objects'];
const starts=(value,prefix)=>value?.startsWith(prefix);
const sideOf=id=>/^(Left|Right)/.exec(id)?.[1];
const hands=side=>side==='both'?['LeftHand','RightHand']:[side==='left'?'LeftHand':'RightHand'];
const eyes=CHANNELS.filter(id=>starts(id,'eyeLook'));
const talk=CHANNELS.filter(id=>/^(jaw|mouth|tongueOut)/.test(id));
const everywhere=[...new Set([...JOINTS,...TARGETS])];
const body=['body','hands','gaze'];
const handChain=name=>/^(Left|Right)(Hand|Arm|ForeArm|Shoulder)/.test(name);
const footChain=name=>/^(Left|Right)(UpLeg|Leg|Foot|Toe)/.test(name);
const trunk=name=>/^Spine/.test(name);
function related(lock,name,frame) {
  if(name===lock||name==='Hips')return true;
  if(trunk(name)){
    if(handChain(lock))return !(lock.endsWith('Hand')&&frame.targets[lock]);
    if(trunk(lock))return name.length<=lock.length;
    return /^(Head|Neck)/.test(lock);
  }
  if(/^Head|^Neck/.test(lock))return /^Head|^Neck/.test(name);
  if(!sideOf(lock)||sideOf(lock)!==sideOf(name))return false;
  if(handChain(lock)&&handChain(name)){
    if(lock.includes('Hand')&&name.includes('Hand')&&lock.length>9&&name.length>9)
      return lock.slice(0,-1)===name.slice(0,-1);
    return true;
  }
  return footChain(lock)&&footChain(name);
}
const supports=(id,selected)=>selected.includes(id)||
  selected.some(x=>x.endsWith('Hand')&&(starts(id,x)||id===sideOf(x)+'ArmPole')||
    x.endsWith('Foot')&&id===sideOf(x)+'LegPole');

export function emptyAffected(){
  return {tracks:[],bones:[],channels:[],objects:[],range:null};
}
export function combine(a,b){
  for(const k of categories)a[k]=[...new Set([...a[k],...b[k]])].sort();
  if(b.range)a.range=a.range?[Math.min(a.range[0],b.range[0]),Math.max(a.range[1],b.range[1])]:[...b.range];
  return a;
}
export function laneImpact(lane,patch={},whole=false) {
  const a=emptyAffected();a.tracks=[lane];
  a.bones=[...Object.keys(patch.bones??{}),...Object.keys(patch.targets??{})];
  a.channels=Object.keys(patch.faceControls??{});
  if(lane==='body'&&(whole||['pose','motion','rotation','position','stride'].some(k=>own(patch,k)))){
    a.tracks=[...body];a.bones=[...everywhere];
  }else if(whole&&body.includes(lane))a.bones=everywhere.filter(id=>boneLane(id)===lane);
  if(lane==='gaze'&&(whole||own(patch,'gaze')||own(patch.targets??{},'Head')))a.channels=[...eyes];
  if(lane==='face'&&(whole||['expression','intensity','expressionBlend'].some(k=>own(patch,k))))a.channels=[...CHANNELS];
  // Viseme articulation blends against all oral surfaces, including the smile corners.
  if(lane==='speech')a.channels=[...talk];
  return a;
}
export function sceneImpact(id,events=[]){
  const a=emptyAffected();
  a.objects=[id];
  for(const event of events) {
    if(event.side)a.bones.push(...hands(event.side));
    if(event.point)a.bones.push(...hands(event.point));
  }
  if(a.bones.length)a.tracks=['hands'];
  return a;
}
export function guardWrite(affected,locks,scope,frame,range=null) {
  const {bones,channels,tracks,objects}=affected;
  if(range)affected.range=[...range];
  for(const k of categories){
    const denied=affected[k].find(x=>locks[k].includes(x));
    check(!denied,'已锁定：'+denied,'LOCKED');
    if(own(scope,k)){
      const outside=affected[k].find(x=>k==='bones'?!supports(x,scope[k]):!scope[k].includes(x));
      check(!outside,'超出选区：'+outside,'SCOPE');
    }
  }
  for(const id of locks.bones)check(!bones.some(name=>related(id,name,frame)),'会影响锁定关节：'+id,'LOCKED');
  if(own(scope,'bones')&&!scope.tracks)check(bones.length&&tracks.every(k=>body.includes(k))&&!objects.length,'仅允许编辑选中的关节','SCOPE');
  if(own(scope,'channels')&&!scope.tracks)check(channels.length&&!objects.length&&!bones.length,'仅允许编辑选中的表情通道','SCOPE');
  if(own(scope,'objects')&&!scope.tracks)check(objects.length,'仅允许编辑选中的物体','SCOPE');
  if(own(scope,'tracks')&&objects.length&&!own(scope,'objects'))check(false,'轨道选区不能修改场景物体','SCOPE');
  if(scope.range){
    check(range&&range[0]>=scope.range[0]-1e-8&&range[1]<=scope.range[1]+1e-8,'超出所选时间段','SCOPE');
  }
  return affected;
}

// Additional V1.1 invariant: adding a key can change its neighbours' smooth
// interpolation even if the new key copies a locked field byte for byte.
function equal(a,b){
  if(a===b)return true;
  if(Number.isFinite(a)&&Number.isFinite(b))return Math.abs(a-b)<1e-7;
  if(!a||!b||typeof a!=='object'||typeof b!=='object')return false;
  return Object.keys({...a,...b}).every(k=>equal(a[k],b[k]));
}
// A partial patch also owns the interpolation of every sibling on its row.
// Re-derive semantic writes from the sampled curves, including implicit layers
// and parent bones on a different lane. Compare authored face controls before
// speech, so a permitted lip edit is not attributed to the expression track.
function curveChanges(a,b){
  const delta=emptyAffected();
  const changed=keys=>keys.some(k=>!equal(a[k],b[k]));
  if(changed(['pose','motion','stride','position','rotation','motionLayers','bodySource']))
    combine(delta,laneImpact('body',{},true));
  for(const field of ['bones','targets']){
    for(const id of Object.keys({...a[field],...b[field]}))
      if(!equal(a[field][id],b[field][id]))
        combine(delta,laneImpact(boneLane(id),{[field]:{[id]:null}}));
  }
  if(changed(['gaze']))combine(delta,laneImpact('gaze',{gaze:b.gaze}));
  if(changed(['expression','expressionBlend','expressionLayers','intensity']))
    combine(delta,laneImpact('face',{},true));
  else {
    const x=a.expressionControls??a.faceControls,y=b.expressionControls??b.faceControls;
    const ids=Object.keys({...x,...y}).filter(k=>!equal(x[k],y[k]));
    if(ids.length)combine(delta,laneImpact('face',{faceControls:Object.fromEntries(ids.map(k=>[k,0]))}));
  }
  if(changed(['speech']))combine(delta,laneImpact('speech'));
  if(changed(['wardrobe','material']))combine(delta,laneImpact('wardrobe'));
  return delta;
}
function probeTimes(before,after){
  const fps=after.timeline?.fps??before.timeline?.fps??30;
  const end=Math.max(before.duration,after.duration);
  const times=new Set([0,end]);
  // Imported keys are not required to align to project frames. Also inspect
  // short intervals where the entire easing curve falls between two frames.
  for(const state of [before,after]){
    for(const rows of [state.keyframes,...Object.values(state.timeline?.tracks??{})])
      for(const row of rows)times.add(row.time);
    for(const c of state.timeline?.clips??[]){times.add(c.start);times.add(c.start+c.duration)}
  }
  let start=0;
  for(const t of [...times].sort((a,b)=>a-b)){
    // A 10 µs synthetic guard band bridges scoped edits (see apply.mjs).
    // Test all authored timestamps and all frames, not inside that bridge.
    if(t-start>1.01e-5&&t-start<3/fps)
      for(const u of [.25,.5,.75])times.add(start+(t-start)*u);
    start=t;
  }
  for(let f=1;f<end*fps;f++)times.add(f/fps);
  return times;
}
export function verifyCurveScope(before,after,affected,locks,scope){
  if(!affected.tracks.length)return;
  if(!before.timeline&&!after.timeline&&!before.keyframes.length&&!after.keyframes.length)return;
  if(!scope.range&&!scope.tracks&&!scope.bones&&!scope.channels&&
      !locks.bones.length&&!locks.channels.length&&!locks.tracks.length)return;
  for(const t of probeTimes(before,after)){
    const a=sampleState(before,t),b=sampleState(after,t);
    const delta=curveChanges(a,b);
    if(!delta.tracks.length)continue;
    guardWrite(delta,locks,scope,a,[t,t]);
  }
}

// Check the *rendered* rig positions, not just the authored IK target. Hosts
// should sample the same frame and call this before accepting a constrained edit.
export function compareRigPins(before,after,locks,tolerance=.002){
  check(Number.isFinite(tolerance)&&tolerance>=0&&tolerance<1,'位置容差无效');
  const find=(rig,id)=>rig?.joints?.find(j=>j.name===id)?.position;
  const pins=normalizeLocks(locks).bones.map(id=>{
    const name=id.replace(/ArmPole$/,'ForeArm').replace(/LegPole$/,'Leg');
    const from=find(before,name),to=find(after,name);
    check([from,to].every(v=>Array.isArray(v)&&v.length===3&&v.every(Number.isFinite)),'缺少实测关节：'+name,'NOT_FOUND');
    const distance=Math.hypot(...from.map((v,i)=>v-to[i]));
    return {name,from:[...from],to:[...to],distance,ok:distance<=tolerance};
  });
  return {ok:pins.every(p=>p.ok),tolerance,pins};
}
