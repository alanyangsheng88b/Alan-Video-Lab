// Pure command compiler. The caller must stage commands via the existing
// V1.2 session/engine with the *original* hash and revision, then commit or
// reject. No writes to a runtime, project, camera or network occur here.
import {clampRotation} from '../alan-character-rig/index.mjs';
import {normalizeState} from '../alan-character-core/index.mjs';
import {LANES} from '../alan-character-timeline/index.mjs';
import {MAX_COMMANDS,validateCommands} from '../alan-character-command/index.mjs';
import {cleanCapture} from './cleanup.mjs';
import {retargetFaces,calibrateFace} from './face.mjs';
import {solveHands} from './hands.mjs';
import {solveBody,compensateGaze} from './retarget-body.mjs';
import {selectedParts} from './pose.mjs';

const clamp=(x,min,max)=>Math.min(max,Math.max(min,x));
const count=x=>Object.keys(x??{}).length;
const partKeys=['all','body','leftHand','rightHand','hands','gaze','face','speech'];
const sides=['left','right'];
const evidence=()=>Object.fromEntries(sides.map(s=>[s,{observed:0,interpolated:0,inferred:0,missing:0}]));
const fingers=['Thumb','Index','Middle','Ring','Pinky'];
// Wrist IK comes from Pose; articulated fingers come from Hand Landmarker.
// A measured palm does not imply five observed fingers. Preserve both
// denominators and classify each recovered digit only once.
function fingerSource(data,digit){
  if(!data.bends?.[digit])return 'missing';
  if(data.interpolatedDigits?.includes(digit))return 'interpolated';
  return data.source;
}
const round=x=>Math.round(x*1e6)/1e6||0;
const digits=xs=>Object.fromEntries(Object.entries(xs??{}).map(([name,v])=>[name,clampRotation(name,v.map(round))]));
const nonempty=value=>count(value?.targets)||count(value?.bones);
const check=(ok,s)=>{if(!ok)throw new RangeError(s)};
function partial(value,side){
  const select=map=>Object.fromEntries(Object.entries(map??{}).filter(([k])=>k.startsWith(side)));
  return {targets:select(value.targets),bones:select(value.bones)};
}

// Find the worst error in the *original timestamp domain*, not a nominal
// uniform fps. Rank keys across lanes, retaining blink/finger peaks as well as
// footplant boundaries, within the immutable V1.2 256-op transaction cap.
function vector(value,dict,prefix=''){
  for(const [k,v] of Object.entries(value)){
    const name=prefix+'.'+k;
    if(typeof v==='number'){
      const multiplier=name.includes('.targets.')||name.includes('.position.')?425:
        name.includes('eyeBlink')||name.includes('jawOpen')?120:
        name.includes('.bones.')||name.includes('.rotation.')?50:34;
      dict[name]=v*multiplier;
    }else if(v&&typeof v==='object')vector(v,dict,name);
  }
  return dict;
}
// During a regional re-solve, an existing user key between two capture PTS
// would otherwise pull the selected wrist back to its old location. Resample
// only common, observed values across a short gap; do not fill lost digits.
function interpolate(a,b,u){
  if(typeof a==='number'&&typeof b==='number')return a+(b-a)*u;
  if(Array.isArray(a)&&Array.isArray(b))return a.map((v,i)=>interpolate(v,b[i],u));
  if(a&&b&&typeof a==='object'&&typeof b==='object'){
    return Object.fromEntries(Object.keys(a).filter(k=>Object.hasOwn(b,k)).map(k=>[k,interpolate(a[k],b[k],u)]));
  }
  return u<.5?a:b;
}
function rekey(rows,prior){
  const extra=[];
  for(const {time} of prior??[]){
    if(time<rows[0].time-1e-7||time>rows.at(-1).time+1e-7)continue;
    const same=rows.find(k=>Math.abs(k.time-time)<1e-7);
    if(same){same.time=time;same.existing=true;continue}
    const next=rows.findIndex(k=>k.time>time);
    if(next<=0)continue;
    const a=rows[next-1],b=rows[next];
    if(b.time-a.time>.25)continue;
    const value=interpolate(a.value,b.value,(time-a.time)/(b.time-a.time));
    if(value.bones&&value.targets&&!nonempty(value)&&!value.gaze&&!value.position)continue;
    extra.push({time,value,existing:true,ease:'linear'});
  }
  rows.push(...extra);rows.sort((a,b)=>a.time-b.time);
}
function simplify(tracks,budget){
  const keep={},segments=[];
  const size=()=>Object.values(keep).reduce((n,a)=>n+a.size,0);
  for(const [lane,rows] of Object.entries(tracks)){
    if(!rows.length)continue;
    keep[lane]=new Set([0,rows.length-1]);
    if(rows.length<3)continue;
    const xs=rows.map(r=>vector(r.value,{}));
    const keys=[...new Set(xs.flatMap(x=>Object.keys(x)))];
    function split(first,last){
      if(last<=first+1)return;
      const a=rows[first].time,b=rows[last].time,d=b-a;
      let error=-1,j;
      for(let i=first+1;i<last;i++){
        const u=(rows[i].time-a)/d;
        let score=0;
        for(const k of keys){
          const l=xs[first][k],r=xs[last][k],v=xs[i][k];
          const predicted=l!=null&&r!=null?l+(r-l)*u:(u<.5?l:r);
          const residual=(predicted==null)!==(v==null)?14:Math.abs((predicted??0)-(v??0));
          score=Math.max(score,residual);
        }
        if(rows[i].contactChange)score+=4;
        if(rows[i].release)score+=100;
        if(rows[i].existing)score+=1e4;
        if(score>error){error=score;j=i}
      }
      // In a sparse, nearly linear interval retain moderate support for manual
      // editing. Endpoints and the highest deviation are never decimated by fps.
      if(error<1&&d>.38){
        for(let k=first+1;k<last;k++)if(Math.abs(rows[k].time-a-d/2)<Math.abs(rows[j].time-a-d/2))j=k;
        error=1.001+Math.min(.7,d*.015);
      }
      if(error>=1)segments.push({lane,first,last,error,j,split});
    }
    split(0,rows.length-1);
  }
  while(segments.length&&size()<budget){
    let best=0;
    for(let k=1;k<segments.length;k++)if(segments[k].error>segments[best].error)best=k;
    const [{lane,first,last,j,split}]=segments.splice(best,1);
    keep[lane].add(j);split(first,j);split(j,last);
  }
  const out=Object.fromEntries(LANES.map(lane=>[lane,tracks[lane].filter((_,i)=>keep[lane]?.has(i))
    .map(({time,value,ease})=>({time,value,ease}))]));
  return {tracks:out,limited:segments.length>0,retained:size()};
}

function solve(frames,opt,parts){
  const bodyEnabled=parts.has('body'),handsEnabled=parts.has('hands'),faceEnabled=parts.has('face');
  const {strengths={},mode,mirrored,aspect}=opt;
  // In hand-only mode the pose detector still provides the wrist's *path*.
  // Keep its measured arm directions and poles, never its trunk, hips or gaze.
  // A close-up hand without shoulders can still author real local phalanges.
  const bodyOptions={...opt,wristOnly:handsEnabled&&!bodyEnabled,upperBody:opt.upperBody||!bodyEnabled,
    strengths:{leftArm:strengths.hands,rightArm:strengths.hands,
      leftLeg:strengths.body,rightLeg:strengths.body,head:strengths.body,...strengths}};
  const cleaned=cleanCapture(frames,bodyOptions);
  const source=cleaned.frames;
  const body=bodyEnabled||handsEnabled?solveBody(source,bodyOptions):{poses:[],report:{limited:0}};
  const hands=handsEnabled?solveHands(source,{mode,mirrored,aspect,bodyYaw:body.poses.map(p=>p?.yaw??0),strength:strengths.hands??.85,maxGap:.18}):[];
  const face=faceEnabled?retargetFaces(source,{mode,neutral:opt.neutral,mirror:mirrored,strength:strengths.face??1}):[];
  const wristCoverage={left:0,right:0},coverage={body:0,leftHand:0,rightHand:0,face:0},lowConfidence=[];
  const handEvidence=handsEnabled?evidence():null,fingerEvidence=handsEnabled?evidence():null;
  const wristEvidence=bodyEnabled||handsEnabled?evidence():null;
  const result=source.map((frame,i)=>{
    const {t}=frame,b=body.poses[i],h=hands[i],f=face[i],weak=[];
    if(bodyEnabled){
      if(b&&frames[i].pose&&![11,12].some(j=>frame.quality.interpolated.includes(j)))coverage.body++;
      if(!b||frame.pose.confidence<.5||frame.quality.interpolated.length)weak.push('body');
      if(!opt.upperBody&&frame.quality.occluded.some(j=>j>=23))weak.push('feet');
    }
    if(handsEnabled)for(const side of sides){
      handEvidence[side][h[side].source]++;
      for(const digit of fingers)fingerEvidence[side][fingerSource(h[side],digit)]++;
      if(h[side].source==='observed')coverage[side+'Hand']++;
      if(h[side].confidence<.55)weak.push(side+'Hand');
    }
    if(faceEnabled){
      if(f&&!f.occluded)coverage.face++;
      if(!f||f.confidence<.5)weak.push('face');
    }
    if(weak.length)lowConfidence.push({t,parts:weak});
    const hand={bones:digits(h?.bones),targets:b?.handTargets??{}};
    const wristStatus={};
    if(wristEvidence)for(const [j,name] of ['Left','Right'].entries()){
      const side=sides[j],offset=j^(mirrored?1:0);
      const patched=[11,13,15].some(k=>frame.quality.interpolated.includes(k+offset));
      const status=!hand.targets[name+'Hand']?'missing':patched?'interpolated':'observed';
      wristEvidence[side][status]++;
      wristStatus[side]=status;
      if(status==='observed')wristCoverage[side]++;
    }
    const gaze=f?compensateGaze(f,bodyEnabled?b:null):bodyEnabled?b?.gaze:null;
    return {t,body:bodyEnabled?b?.body??null:null,hands:nonempty(hand)?hand:null,face:f?.face??null,
      speech:f?.speech??null,gaze:gaze??null,contacts:frame.contacts,controls:f?.controls??null,
      wristStatus,handConfidence:h?{left:h.left.confidence,right:h.right.confidence}:null,
      handsStatus:h?{left:h.left.source,right:h.right.source}:null};
  });
  for(const k in coverage)coverage[k]/=source.length;
  for(const k in wristCoverage)wristCoverage[k]/=source.length;
  const report={samples:source.length,coverage,wristCoverage,lowConfidence,mode,warnings:[],
    handEvidence,fingerEvidence,wristEvidence,retarget:bodyEnabled?body.report.retarget:null,
    limited:body.report.limited,footLock:bodyEnabled?body.report.footLock??null:null,
    body:bodyEnabled?cleaned.report:null,
    faceCalibration:faceEnabled?calibrateFace(source,{neutral:opt.neutral??false,mirror:mirrored}):null,
    estimate:'monocular-relative'};
  if(lowConfidence.length)report.warnings.push('部分帧遮挡、置信度低或未检出，请核对标记位置。');
  if(bodyEnabled)report.warnings.push('单目相对深度与移动为估计，非真实空间测量。');
  if(handsEnabled&&!wristCoverage.left&&!wristCoverage.right)
    report.warnings.push('缺少可用的肩、肘、腕定位；仅生成可观察到的手部局部旋转。');
  if(handsEnabled&&!coverage.leftHand&&!coverage.rightHand&&(wristCoverage.left||wristCoverage.right))
    report.warnings.push('仅检测到手腕轨迹，未检测到可用的手指动作。');
  if(handEvidence&&sides.some(s=>handEvidence[s].inferred))report.warnings.push('短暂遮挡时按已观测手腕与历史姿态推算手指，最长 0.10 秒，不计入检测覆盖率。');
  if(body.report.retarget?.lockLimited)report.warnings.push('部分脚底锁定超出腿长可达范围，请复核支撑脚。');
  if(body.report.limited)report.warnings.push('已限制部分关节目标到角色可达范围。');
  if(faceEnabled&&coverage.face)report.warnings.push('口型来自画面中的唇颌变化，并非语音音素对齐。');
  return {frames:result,report};
}

export function retargetCapture(input,options={}){
  const state=normalizeState(options.state);
  const {part='all',range,mode='natural',upperBody=false,mirrored=false}=options;
  const parts=new Set(selectedParts(options.parts));
  check(Array.isArray(input)&&input.length>=2&&input.length<=3601,'请选择 2 至 3601 帧的有效片段。');
  const start=options.start??input[0].t,end=options.end??input.at(-1).t;
  const aspect=options.aspect??(input[0].width&&input[0].height?input[0].width/input[0].height:1);
  check(Number.isFinite(start)&&Number.isFinite(end)&&start>=0&&end>start&&end-start<=30.0000001,'一次请选择不超过 30 秒的连续片段。');
  check(Number.isFinite(aspect)&&aspect>=.1&&aspect<=10,'视频宽高比无效。');
  check(partKeys.includes(part),'不支持该局部范围。');
  const local=part!=='all'||range!=null;
  const length=Math.min(30,end-start);
  const duration=local?state.duration:Math.max(1,length);
  const bounds=range??[0,Math.min(duration,length)];
  check(Array.isArray(bounds)&&bounds.length===2&&bounds.every(Number.isFinite)&&bounds[0]>=0&&
    bounds[1]<=Math.min(duration,length)+1e-7&&bounds[0]<bounds[1],'局部编辑必须在当前工程和视频的重合时间段内。');
  let last=-Infinity;
  for(const f of input){
    check(Number.isFinite(f?.t)&&f.t>=0&&f.t-last>=1e-7,'原始视频时间戳异常或重复。');
    last=f.t;
  }
  const src=input.filter(f=>f.t>=start-1e-7&&f.t<=end+1e-7);
  check(src.length>1,'此范围内没有足够的可用视频帧。');
  const {frames,report}=solve(src,{...options,mode,aspect,mirrored,upperBody,position:state.position,rotation:state.rotation},parts);
  const active=part.endsWith('Hand')?'hands':part;
  const side=active===part?'':part.startsWith('right')?'Right':'Left';
  const raw=Object.fromEntries(LANES.map(lane=>[lane,[]]));
  for(const [i,f] of frames.entries()){
    const time=clamp(f.t-start,0,duration);
    if(time<bounds[0]-1e-8||time>bounds[1]+1e-8)continue;
    for(const lane of LANES){
      if(options.preserveGaze===true&&lane==='gaze')continue;
      if(active!=='all'&&active!==lane)continue;
      let value=f[lane];
      if(!value)continue;
      if(side){value=partial(value,side);if(!nonempty(value))continue}
      const contactChange=lane==='body'&&sides.some(s=>f.contacts?.[s].locked!==frames[i-1]?.contacts?.[s].locked);
      raw[lane].push({time,value,ease:'linear',contactChange});
    }
  }
  if(!local){
    // A missing stretch has no high-confidence finger or face estimate. For
    // a full new take, release to neutral across explicit missing samples so
    // linear interpolation cannot silently span a long occlusion. A regional
    // solve leaves the user's original keys alone wherever evidence is absent.
    for(const lane of ['hands','face','speech','gaze']){
      if(!raw[lane].length)continue;
      const empty={hands:{bones:{},targets:{}},face:{expression:'neutral',intensity:0,faceControls:{}},
        speech:{intensity:0,faceControls:{}},gaze:{bones:{},gaze:[0,0]}}[lane];
      for(const [i,f] of frames.entries())if(!f[lane]&&(frames[i-1]?.[lane]||frames[i+1]?.[lane])){
        raw[lane].push({time:clamp(f.t-start,0,duration),value:empty,ease:'linear',release:true});
      }
      raw[lane].sort((a,b)=>a.time-b.time);
    }
  }
  const lanes=LANES.filter(l=>raw[l].length);
  check(lanes.length,'此范围未检出可用的目标动作或表情。请调整选区或换一段清晰的视频。');
  const commands=[],scope={};
  if(local){
    for(const lane of lanes)rekey(raw[lane],state.timeline?.tracks[lane]);
    check(lanes.reduce((sum,l)=>sum+raw[l].filter(k=>k.existing).length+2,0)<=MAX_COMMANDS,
      '选区内原有关键帧过多，请缩短局部编辑的范围。');
    // Scoped patches never clear, resize or replace a lane; in particular the
    // unselected wrist(s) are copied from the original sampled interpolation.
    scope.range=[...bounds];
    scope.tracks=lanes.includes('body')?[...new Set([...lanes,'hands','gaze'])]:lanes;
    if(side)scope.bones=[side+'Hand'];
  }else{
    for(const lane of lanes)if(state.timeline?.tracks[lane]?.length||lane==='body'&&state.timeline?.clips.length)
      commands.push({op:'motion.clear',lane});
    if(duration!==state.duration||state.playing||state.speed!==1)
      commands.push({op:'motion.configure',duration,playing:false,speed:1});
    // Wardrobe is the existing character's state, not an inferred garment.
    // Never wipe a costume track or infer a garment from camera pixels.
    if(!state.timeline?.tracks.wardrobe?.length)
      raw.wardrobe.push({time:0,value:{wardrobe:{...state.wardrobe}},ease:'hold'});
  }
  const packed=simplify(raw,MAX_COMMANDS-commands.length);
  const tracks=packed.tracks;
  for(const lane of LANES)for(const row of tracks[lane])commands.push({
    op:'motion.key',lane,...row,replace:!local&&lane!=='wardrobe'&&!(upperBody&&lane==='body')
  });
  report.keyCount=packed.retained;
  report.trackCounts=Object.fromEntries(LANES.map(lane=>[lane,tracks[lane].length]));
  report.budgetLimited=packed.limited;
  report.scope=local?'scoped':'take';
  if(packed.limited)report.warnings.push('本次达到单次事务上限；已优先保留动作峰值。需要更密的曲线时请缩短片段。');
  // JSON does not preserve signed zero. Canonicalize only after strict
  // validation so non-finite values cannot be silently converted to null.
  validateCommands(commands);
  for(const c of commands)if(c.value?.bones)for(const v of Object.values(c.value.bones))
    for(let i=0;i<3;i++)if(Object.is(v[i],-0))v[i]=0;
  const summary=(local?'局部视频重解':'视频捕捉')+' · '+length.toFixed(2)+' 秒 · '+report.keyCount+' 个关键帧';
  return {duration,sourceRange:[start,end],frames,tracks,report,scope,summary,commands};
}
