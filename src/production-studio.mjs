import {BROWSER_EXPORT_MAX_SECONDS} from './project-limits.mjs';
// Project-wide actions sit beside the frame- and annotation-scoped editor.
// No second project store: all seven stages are derived from the actual clips,
// and every accepted proposal is a single native change / undo transaction.
import {createMotionScene} from './motion-studio-project.mjs';
import {planGuidedFilm,reviseGuidedFilm} from './guided-science.mjs';
import {compileFilm} from './film-director.mjs';
import {speechEnvelope} from './science-film.mjs';
import {visemeTimeline} from './facial-rig.mjs';
import {validateScene} from './scene-ir.mjs';
import {applyCinematicSet,cinematicSetOf,cinematicSets} from './cinematic-sets.mjs';
import {sampleTake} from './motion-controller.mjs';
import {voiceRetained,voiceStale,writeCaption} from './production-cue.mjs';

const assert=(ok,msg)=>{if(!ok)throw Error(msg)};
const uid=()=>crypto.randomUUID();
const same=(x,y)=>Math.abs(x-y)<1e-7;
const end=c=>c.start+c.duration;
const span=clips=>clips.reduce((last,c)=>Math.max(last,end(c)),0);
const includes=(collection,k)=>collection instanceof Set?collection.has(k):collection?.includes(k);
const enabled=(s,c)=>!includes(s.muted,c.track)&&!c.nla?.disabled;
const isScene=c=>c.kind==='scene'&&c.scene==='generated'&&!!c.ir&&c.track===1;
const isActor=c=>c.kind==='scene'&&c.scene==='generated'&&!!c.ir?.presenter&&(c.track===7||c.track===1);
const isCaption=c=>c.kind==='text'&&c.track===4;
const isVoice=c=>c.kind==='audio'&&c.track===5;
const byTime=(a,b)=>a.start-b.start;
const motionOf=c=>c.ir.presenter.take?.[0]?.mode??c.ir.presenter.motion??'idle';
const namedMotion={idle:'待机',wave:'挥手',explain:'讲解',point:'指向',think:'思考',show:'展示'};
const clipInfo=c=>({id:c.id,start:c.start,end:end(c),name:String(c.name??'').slice(0,100)});
const sceneInfo=c=>({...clipInfo(c),set:cinematicSetOf(c.ir),fov:c.ir.camera.fov,grade:c.ir.cinema?.grade??0});
const actorInfo=c=>({...clipInfo(c),motion:motionOf(c)});
const captionInfo=c=>({id:c.id,start:c.start,end:end(c),text:c.text});
const finite=(n,min,max)=>Number.isFinite(n)&&n>=min&&n<=max;

// Accept plain JSON commands, not callers' accessors, inherited data, paths,
// custom prototypes, sparse arrays, or unknown fields.
function exact(data,required,optional=[]){
 const plain=data&&typeof data==='object'&&!Array.isArray(data)&&Object.getPrototypeOf(data)===Object.prototype;
 assert(plain&&required.every(k=>Object.hasOwn(data,k))&&Reflect.ownKeys(data).every(k=>{
  const d=Object.getOwnPropertyDescriptor(data,k);
  return (required.includes(k)||optional.includes(k))&&d?.enumerable&&Object.hasOwn(d,'value');
 }),'制作指令字段不匹配');
}
function list(items,max=120){
 assert(Array.isArray(items)&&Object.getPrototypeOf(items)===Array.prototype&&items.length>0&&items.length<=max&&
   Reflect.ownKeys(items).length===items.length+1,'请检查分镜数量');
 const result=[];
 for(let i=0;i<items.length;i++){
  const d=Object.getOwnPropertyDescriptor(items,String(i));
  assert(d?.enumerable&&Object.hasOwn(d,'value'),'分镜不能为空');result.push(d.value);
 }
 return result;
}
function line(text){
 assert(typeof text==='string'&&text.trim()&&text.length<=180,'每条字幕需填写 1 至 180 个字符');
 return text.trim();
}
function editable(s,c){
 assert(!includes(s.locked,c.track),'请先解锁目标轨道');
 assert(enabled(s,c),'请先启用目标轨道');
}
function locate(s,id,match){
 assert(typeof id==='string'&&id&&id.length<=256,'缺少目标片段 ID');
 const candidates=s.clips.filter(c=>c.id===id);
 assert(candidates.length===1&&match(candidates[0]),'目标片段已失效或不唯一');
 editable(s,candidates[0]);return candidates[0];
}

function describeState(s,revision){
 const active=s.clips.filter(c=>enabled(s,c)).sort(byTime);
 const scenes=active.filter(isScene).map(sceneInfo),actors=active.filter(isActor).map(actorInfo);
 const script=active.filter(isCaption).map(c=>{
  const line=captionInfo(c);
  if(voiceStale(c))line[voiceRetained(c,s)?'voiceRetained':'voiceStale']=true;
  return line;
 });
 const staleCaptions=script.filter(c=>c.voiceStale).length;
 const visible=active.filter(c=>['scene','image','video'].includes(c.kind)).length;
 const audible=c=>!!c.asset&&(c.gain??1)>0&&(!s.hasAsset||s.hasAsset(c.asset));
 // A sample's existing voice must not make a newly appended, silent film
 // look ready. Check timeline coverage, not a claim of phoneme alignment.
 const voices=active.filter(c=>isVoice(c)&&audible(c));
 const voicedCaptions=script.filter(line=>{
  let until=line.start;
  for(const c of voices){
   if(c.start>until+1/s.fps)break;
   until=Math.max(until,end(c));
   if(until>=line.end-1/s.fps)return true;
  }
  return false;
 }).length;
 const counts={clips:s.clips.length,tracks:new Set(active.map(c=>c.track)).size,
  scenes:scenes.length,actors:actors.length,captions:script.length,
  voice:voices.length,voicedCaptions,staleCaptions,
  music:active.filter(c=>c.kind==='audio'&&c.track===6&&audible(c)).length};
 const duration=span(s.clips),exported=s.exported===true&&!!visible;
 const steps=[
  ['创建项目',counts.clips>0,counts.clips?s.ratio+' · '+Number(duration.toFixed(2))+' 秒':'选择主题、画幅和时长'],
  ['脚本与分镜',!!script.length,script.length?script.length+' 段解说':'添加讲解文案'],
  ['场景与素材',!!visible,scenes.length?scenes.length+' 个三维场景':visible?visible+' 个画面片段':'选择画面素材'],
  ['人物表演',!!actors.length,actors.length?actors.length+' 段角色表演':'添加 Alan 或动作'],
  ['配音与字幕',!!script.length&&voicedCaptions===script.length&&!staleCaptions,
   staleCaptions?staleCaptions+' 句旁白需更新':!script.length?'待添加字幕':counts.voice?'旁白覆盖 '+voicedCaptions+' / '+counts.captions+' 条字幕':'待添加旁白'],
  ['视频剪辑',!!visible&&counts.tracks>1,counts.tracks+' 条启用轨道 · '+counts.clips+' 个片段'],
  ['预览与导出',exported,exported?'已导出':duration>BROWSER_EXPORT_MAX_SECONDS?'请将时长缩短至 '+BROWSER_EXPORT_MAX_SECONDS+' 秒内':visible?'待预览导出':'先添加画面']
 ].map(([title,done,detail],i)=>({id:i+1,title,done,detail}));
 return {revision,duration,ratio:s.ratio,fps:s.fps,exported,steps,counts,script,scenes,actors};
}

// The loopback provider returns compileFilm's result. Extract a *new* closed
// timeline from the validated scene data; never trust asset URLs, clip IDs,
// tracks, NLA, or arbitrary extra properties of a project supplied by an AI.
function storyboard(p){
 const invalid='AI 分镜格式或时长不匹配';
 assert(typeof p.source==='string'&&p.source.length<=2_000_000,invalid);
 let doc;
 try{doc=JSON.parse(p.source)}catch{throw Error(invalid)}
 if(Array.isArray(doc?.shots))return compileFilm(doc,p.duration,p.ratio,p.fps);
 assert(doc?.source==='llm'&&typeof doc.title==='string'&&doc.title.trim()&&doc.title.length<=100&&
  doc.duration===p.duration&&doc.ratio===p.ratio&&doc.fps===p.fps&&Array.isArray(doc.narration)&&
  doc.narration.length>0&&doc.narration.length<=8&&Array.isArray(doc.clips)&&doc.clips.length===doc.narration.length*3,invalid);
 const clips=[],narration=[];let at=0;
 for(const [i,part] of doc.narration.entries()){
  const [base,actor,caption]=doc.clips.slice(3*i,3*i+3);
  assert(isScene(base)&&isActor(actor)&&actor.track===7&&isCaption(caption),invalid);
  const text=line(caption.text),duration=caption.duration;
  assert(finite(duration,1,60)&&[base,actor,caption].every(c=>c.start===at&&c.duration===duration&&c.offset===0)&&
    part.start===at&&part.end===at+duration&&part.text===text,invalid);
  const bg=validateScene(base.ir),host=validateScene(actor.ir);
  assert(!bg.presenter&&!bg.captions.length&&!!host.presenter&&Math.abs(bg.duration-duration)<=.001&&
    same(host.duration,duration),invalid);
  const shared={start:at,duration,offset:0};
  clips.push({...shared,kind:'scene',scene:'generated',track:1,name:bg.title,ir:bg},
   {...shared,kind:'scene',scene:'generated',track:7,name:'ALAN · '+motionOf(actor),ir:host,nla:{layer:0}},
   {...shared,kind:'text',track:4,name:'科普字幕',text});
  narration.push({start:at,end:at+duration,text});at+=duration;
 }
 assert(Math.abs(at-p.duration)<=.001,invalid);
 return {title:doc.title,ratio:p.ratio,fps:p.fps,duration:at,clips,narration};
}
function filmPlan(s,p){
 const local=p.op==='film';
 exact(p,['revision','op',local?'topic':'source','duration','ratio','fps','placement'],['lines']);
 assert(['append','replace'].includes(p.placement),'请指定追加或替换工程');
 const replace=p.placement==='replace',at=replace?0:span(s.clips);
 assert(['16:9','4:3','1:1','9:16'].includes(p.ratio)&&[30,60].includes(p.fps),'画幅或帧率不支持');
 assert(replace||!s.clips.length||p.ratio===s.ratio&&p.fps===s.fps,'追加请沿用原工程画幅和帧率');
 assert(finite(p.duration,local?6:1,60)&&at+p.duration<=60,'请检查时长，自动分镜生成与追加暂限总时长 60 秒');
 for(const track of [1,4,7])editable(s,{track});
 if(replace)for(const clip of s.clips)assert(!includes(s.locked,clip.track),'替换工程前请先解锁原有轨道');
 if(local)assert(typeof p.topic==='string'&&p.topic.trim()&&p.topic.length<=500,'请填写科普主题');
 let film=local?planGuidedFilm(p.topic,p.duration,{at,ratio:p.ratio,fps:p.fps}):storyboard(p);
 if(Object.hasOwn(p,'lines'))film=reviseGuidedFilm(film,list(p.lines).map(line));
 assert(at+film.duration<=60,'自动分镜生成与追加暂限总时长 60 秒');
 const added=film.clips.map(c=>({...c,id:uid(),start:at+c.start}));
 const actors=added.filter(isActor);
 const shots=film.narration.map(({start,end,text},i)=>{
  const actor=actors[i];
  // Deterministic V10 micro-performance curves, stable after reopen/export.
  const face=actor.ir.presenter.face??={blink:true,gaze:1};
  face.performanceSeed=(4941+i*103+Math.round(actor.start*p.fps))%65536;
  actor.ir=validateScene(actor.ir);
  return {start:at+start,end:at+end,text,motion:motionOf(actor)};
 });
 const removed=replace?s.clips.length:0;
 const summary=(replace?(removed?'替换原工程 '+removed+' 个片段':'新建工程'):'追加至 '+Number(at.toFixed(2))+' 秒')+
  ' · '+shots.length+' 段解说 · 旁白待生成'+(replace&&s.notes?.length?' · 清除原批注':'');
 return {change:{clips:replace?added:s.clips.concat(added),...(replace?{notes:[]}:{}),ratio:p.ratio,fps:p.fps,selected:added[0].id,time:at},
  result:{title:film.title,placement:p.placement,at,duration:film.duration,added:added.length,removed,ratio:p.ratio,fps:p.fps,shots,summary}};
}

function patchPlan(s,updates,first,summary,shots=[],diff=[]){
 return {change:{clips:s.clips.map(c=>updates.get(c)??c),ratio:s.ratio,fps:s.fps,selected:first.id,time:first.start},
  result:{title:first.name,at:first.start,duration:span(s.clips),added:0,removed:0,ratio:s.ratio,fps:s.fps,shots,diff,summary}};
}
function scriptPlan(s,p){
 exact(p,['revision','op','lines']);
 const updates=new Map(),seen=new Set(),shots=[],diff=[];let recorded=false,first;
 for(const entry of list(p.lines)){
  exact(entry,['id','text']);const c=locate(s,entry.id,isCaption),text=line(entry.text);
  assert(!seen.has(c.id),'同一条字幕不可重复修改');seen.add(c.id);
  if(c.text===text)continue;
  first??=c;updates.set(c,writeCaption({...c},text,s.clips));
  diff.push({id:c.id,before:c.text,after:text});
  // Only a unique, full-length actor with the exact matching cut can use a
  // regenerated text estimate. Do not clobber authored or measured speech.
  const matching=s.clips.filter(a=>isActor(a)&&a.track===7&&same(a.start,c.start)&&same(a.duration,c.duration));
  const actor=matching.length===1?matching[0]:null,face=actor?.ir.presenter.face;
  const hasVoice=s.clips.some(a=>isVoice(a)&&a.start<end(c)&&end(a)>c.start);
  recorded||=hasVoice;
  if(!hasVoice&&actor&&!actor.offset&&same(actor.ir.duration,c.duration)&&face?.speech&&face.visemes&&
    !face.arkitTrack&&!face.oralAccents&&!face.controls&&c.duration>=1&&c.text?.length<=180&&
    JSON.stringify(face.speech)===JSON.stringify(speechEnvelope(c.text,c.duration))&&
    JSON.stringify(face.visemes)===JSON.stringify(visemeTimeline(c.text,c.duration))){
   editable(s,actor);
   assert(!updates.has(actor),'多个字幕对应同一角色片段，请先拆分片段');
   const ir=structuredClone(actor.ir);
   ir.presenter.face.speech=speechEnvelope(text,c.duration);
   ir.presenter.face.visemes=visemeTimeline(text,c.duration);
   updates.set(actor,{...actor,ir:validateScene(ir)});
  }
  shots.push({...captionInfo(c),text,motion:actor?motionOf(actor):null});
 }
 assert(first,'字幕没有变化');
 return patchPlan(s,updates,first,'修改 '+shots.length+' 条字幕'+(recorded?' · 保留原配音和口型，请重新核对配音':''),shots,diff);
}

// Replace the gesture's action clock, never the existing world-space path.
// Interpolating the recorded root also keeps custom yaw and clip offsets.
function gesture(ir,motion){
 const p=ir.presenter,take=p.take;
 const original=new Map((take??[]).map(k=>[k.time,k]));
 const ticks=Array.from({length:Math.floor(ir.duration*10)+1},(_,i)=>i/10).filter(t=>!original.has(t));
 // Authored root keys have priority over supplementary gesture samples.
 // Respect Scene IR's 601-key ceiling even for a full 60-second take.
 const times=[...original.keys()],budget=Math.min(601-times.length,ticks.length);
 for(let i=0;i<budget;i++)times.push(ticks[Math.floor(i*ticks.length/budget)]);
 const frames=times.sort((a,b)=>a-b).map(time=>{
  const key=original.get(time);
  const f=key??(take?sampleTake(take,time):{position:p.position,yaw:p.yaw,phase:0});
  return {time,position:f.position,yaw:key?key.yaw:Math.atan2(Math.sin(f.yaw),Math.cos(f.yaw)),
   phase:f.phase,mode:motion,actionTime:motion==='wave'?time%1.9:0,motionTime:time};
 });
 return {...ir,presenter:{...p,take:frames}};
}
function visualPlan(s,p){
 const key=p.op==='scene'?'set':p.op==='motion'?'motion':'camera';
 exact(p,['revision','op','id',...(key==='camera'?['fov','grade']:[key])]);
 const c=locate(s,p.id,key==='motion'?isActor:isScene);
 let ir,summary,before,after;
 if(key==='set'){
  assert(typeof p.set==='string'&&Object.hasOwn(cinematicSets,p.set)&&p.set!=='backdrop','请选择有效布景');
  ir=applyCinematicSet(c.ir,p.set);
  assert(!(s.notes??[]).some(n=>n.clipId===c.id&&c.ir.objects.some(o=>o.id===n.objectId)&&
   !ir.objects.some(o=>o.id===n.objectId)),'该布景仍有关联批注，请先处理批注');
  before=cinematicSetOf(c.ir);after=p.set;summary='布景 · '+cinematicSets[p.set];
 }else if(key==='motion'){
  assert(typeof p.motion==='string'&&Object.hasOwn(namedMotion,p.motion),'请选择有效动作');
  ir=validateScene(gesture(c.ir,p.motion));
  before=motionOf(c);after=p.motion;summary='角色动作 · '+namedMotion[p.motion];
 }else{
  assert(finite(p.fov,20,80)&&finite(p.grade,0,1),'视角应在 20° 至 80°，电影色彩应在 0 至 1 之间');
  ir=validateScene({...c.ir,version:2,camera:{...c.ir.camera,fov:p.fov},cinema:{...c.ir.cinema,grade:p.grade}});
  before={fov:c.ir.camera.fov,grade:c.ir.cinema?.grade??0};after={fov:p.fov,grade:p.grade};
  summary='视角 '+p.fov+'° · 电影色彩 '+Math.round(p.grade*100)+'%';
 }
 const changed={...c,ir};
 return patchPlan(s,new Map([[c,changed]]),c,summary,[],[{id:c.id,field:key,before,after}]);
}

// Suggestions always go through plan → accept. Provider content cannot add
// assets, invoke a renderer, replace the project or change the lock state.
const frameAt=(n,fps)=>Math.round(n*fps)/fps;
function graphicPlan(s,p){
 exact(p,['op','revision','preset','at'],['title']);
 editable(s,{track:2});
 assert(['type','science','ui','cinema','text','subtitle','particles'].includes(p.preset),'请选择支持的动效');
 assert(finite(p.at,0,60),'请检查插入位置');
 const start=frameAt(p.at,s.fps);
 const ir=createMotionScene(p.preset,s.ratio==='9:16'?'portrait':'landscape',false);
 if(Object.hasOwn(p,'title')){
  assert(typeof p.title==='string'&&p.title.trim()&&p.title.length<=100&&p.preset!=='particles','请检查动效文字');
  ir.motion.layers[0].title=p.title.trim();
 }
 assert(start+ir.duration<=60,'自动动效插入暂限 60 秒内，请将插入位置提前');
 const clip={id:uid(),kind:'scene',scene:'generated',track:2,start,offset:0,duration:ir.duration,name:ir.title,ir:validateScene(ir)};
 const overlaps=s.clips.some(c=>enabled(s,c)&&[0,1,2].includes(c.track)&&c.start<end(clip)&&end(c)>start);
 const summary=ir.title+' · '+start.toFixed(2)+'–'+end(clip).toFixed(2)+' 秒'+(overlaps&&!ir.motion.transparent?' · 全屏动效会覆盖下层画面':'');
 return {change:{clips:s.clips.concat(clip),ratio:s.ratio,fps:s.fps,selected:clip.id,time:start},
  result:{title:ir.title,at:start,added:1,removed:0,duration:Math.max(span(s.clips),end(clip)),ratio:s.ratio,fps:s.fps,shots:[],summary,
   diff:[{field:'第 2 轨',before:'新增动效',after:ir.motion.layers[0].title}]}};
}

// Caption cuts are the storyboard's clock. Slice the real source handles on
// every moving lane (including a continuous spoken track), not an independent
// storyboard document. Keep the music bed continuous, never loop/stretch it.
function boardPlan(s,p){
 exact(p,['revision','op','id','action'],['to','duration']);
 const {id,action,to,duration}=p,move=action==='move',resize=action==='resize';
 assert(['move','resize','duplicate','remove'].includes(action),'未知的分镜操作');
 assert(move===Object.hasOwn(p,'to')&&resize===Object.hasOwn(p,'duration'),'分镜指令字段不匹配');
 const caption=locate(s,id,isCaption);
 const cuts=s.clips.filter(isCaption).sort(byTime);
 assert(cuts.length<=60&&new Set(s.clips.map(c=>c.id)).size===s.clips.length,'请先整理片段，分镜最多 60 个');
 assert(!s.notes?.length,'请先处理画面批注，再调整整组分镜');
 assert(cuts.every((c,i)=>same(c.start,i?end(cuts[i-1]):0)&&finite(c.duration,.1,60))&&same(end(cuts.at(-1)),span(s.clips)),
  '分镜需要连续且不重叠的全片字幕，请先在剪辑台调整。');
 const original=cuts.indexOf(caption),music=s.clips.filter(c=>c.track===6&&c.kind==='audio');
 const sources=s.clips.filter(c=>!music.includes(c));
 for(const c of sources){
  editable(s,c);
  assert(finite(c.start,0,60)&&finite(c.duration,.000001,60),'请先在剪辑台校正时间范围。');
 }
 const groups=cuts.map(c=>({caption:c,duration:c.duration})),target=groups[original];
 let selected=id,summary;
 if(move){
  const dest=cuts.indexOf(locate(s,to,isCaption));
  assert(dest!==original,'镜头位置没有变化');
  groups.splice(original,1);groups.splice(dest,0,target);
  summary='镜头 '+(original+1)+' 移到第 '+(dest+1)+' 位';
 }else if(action==='remove'){
  assert(groups.length>1,'至少保留一个镜头');
  groups.splice(original,1);selected=groups[Math.min(original,groups.length-1)].caption.id;
  summary='删除镜头 '+(original+1);
 }else if(resize){
  assert(finite(duration,1,60),'时长请填 1–60 秒');
  target.duration=frameAt(duration,s.fps);
  assert(!same(target.duration,caption.duration),'镜头时长没有变化');
  summary='镜头 '+(original+1)+' 改为 '+Number(target.duration.toFixed(3))+' 秒';
 }else{
  assert(cuts.length<60,'最多 60 个镜头');
  selected=uid();groups.splice(original+1,0,{...target,copy:true});
  summary='新增镜头：沿用镜头 '+(original+1)+' 的画面和解说，可单独编辑';
 }
 const total=groups.reduce((n,g)=>n+g.duration,0);
 assert(total<=60+1e-8,'自动分镜调整暂限总时长 60 秒，请先缩短镜头');
 const clips=[];let at=0;
 for(const group of groups){
  const {caption:cue,duration:length,copy}=group;
  for(const c of sources){
   const from=Math.max(c.start,cue.start),until=Math.min(end(c),end(cue));
   if(until-from<=1e-7)continue;
   const left=from-cue.start,right=until-cue.start;
   const sliced=!same(from,c.start)||!same(until,end(c));
   // NLA crossfades are timed relative to their clip; silently slicing them
   // would change an authored performance. Refuse instead.
   assert(!(sliced&&(c.nla?.weightKeys?.length||c.nla?.blendIn||c.nla?.blendOut)),'含跨镜头动作混合，请在剪辑台先拆分');
   const longer=length>cue.duration+1e-7,canHold=c.kind==='image'||c.kind==='text'||c.kind==='scene';
   const stop=longer&&same(right,cue.duration)&&canHold?length:Math.min(length,right);
   assert(stop-left>=.05-1e-7,'缩短后会丢失镜头内的片段，请先在剪辑台裁剪');
   if(longer&&same(right,cue.duration)&&c.kind==='video')throw Error('视频不能自动拉长，请先在剪辑台调整');
   // Extending a generated scene uses the available source handles; the
   // renderer clamps key curves at the end rather than stretching time.
   const cid=copy?(c===cue?selected:uid()):same(from,c.start)?c.id:uid();
   const part={...c,id:cid,start:at+left,duration:stop-left,offset:c.offset+(from-c.start)};
   if((copy||sliced)&&c.ir)part.ir=structuredClone(c.ir);
   if(c===cue&&resize&&cue===caption&&sources.some(v=>isVoice(v)&&v.start<end(cue)&&end(v)>cue.start)){
    // Make a shortened/extended recording require a new listen before export.
    part.voiceBaseline='';delete part.voiceRetention;
   }
   clips.push(part);
  }
  at+=length;
 }
 for(const m of music){
  if(end(m)<=total+1e-7){clips.push(m);continue}
  editable(s,m);
  assert(total-m.start>=.05-1e-7,'缩短后会丢失配乐，请先在剪辑台调整');
  clips.push({...m,duration:total-m.start});
 }
 const first=clips.find(c=>c.id===selected);
 const shots=clips.filter(isCaption).map(captionInfo);
 return {change:{clips,ratio:s.ratio,fps:s.fps,selected,time:first.start},
  result:{title:first.name,at:first.start,duration:span(clips),ratio:s.ratio,fps:s.fps,
   added:clips.filter(c=>!s.clips.some(x=>x.id===c.id)).length,
   removed:s.clips.filter(c=>!clips.some(x=>x.id===c.id)).length,
   shots,summary:summary+'。配乐不随镜头重排；请复核音画同步。'}};
}

function timingPlan(s,p){
 const updates=new Map(),diff=[];
 function place(c,start,duration){
  editable(s,c);
  assert(!(s.notes??[]).some(n=>n.clipId===c.id),'该片段带有批注，请先处理批注');
  const next={...c,start,duration};
  updates.set(c,next);
  const range=clip=>clip.start.toFixed(3)+'–'+end(clip).toFixed(3)+' 秒';
  diff.push({id:c.id,field:'轨道 '+c.track,before:range(c),after:range(next)});
 }
 let summary;
 if(p.op==='timing'){
  exact(p,['revision','op','id'],['at','duration']);
  const c=locate(s,p.id,()=>true);
  assert(!Object.hasOwn(p,'at')||finite(p.at,0,60),'不支持该开始时间');
  assert(!Object.hasOwn(p,'duration')||finite(p.duration,.1,c.duration),'只能缩短片段，至少 0.1 秒');
  const start=p.at===undefined?c.start:frameAt(p.at,s.fps);
  const duration=p.duration===undefined?c.duration:Math.min(c.duration,frameAt(p.duration,s.fps));
  assert(duration>=.1&&start+duration<=60,'时间范围应在 0 至 60 秒内');
  assert(!same(start,c.start)||!same(duration,c.duration),'时间没有变化');
  place(c,start,duration);
  summary='调整所选片段 · 其他轨道不移动，请复核音画同步';
 }else{
  exact(p,['revision','op']);
  // Count even muted material: only whole-frame gaps empty on EVERY
  // track may be collapsed. Each overlapping cluster moves as one unit.
  let right=0,frames=0;
  for(const c of s.clips.slice().sort(byTime)){
   if(c.start>right)frames+=Math.floor((c.start-right)*s.fps+1e-8);
   right=Math.max(right,end(c));
   if(frames)place(c,Math.max(0,c.start-frames/s.fps),c.duration);
  }
  assert(frames,'没有跨轨道的整帧空白可移除');
  assert(!s.notes?.length,'请先处理画面批注，再移除空白');
  summary='移除全轨空白 '+(frames/s.fps).toFixed(3)+' 秒 · 平移 '+updates.size+' 个片段';
 }
 const first=updates.values().next().value;
 const proposal=patchPlan(s,updates,first,summary,[],diff);
 proposal.result.duration=span(proposal.change.clips);
 return proposal;
}

export function createProductionStudio({read,commit,undo,narrate:localVoice,render:localExport}){
 let revision,stamp,project,proposal,lastAccepted;
 const journal=[];let mediaBusy=false;
 const remember=entry=>{journal.unshift(entry);if(journal.length>24)journal.pop()};
 function current(){
  const s=read();
  const now=JSON.stringify([s.epoch??s.clips,s.ratio,s.fps,[...s.locked??[]],[...s.muted??[]],s.notes??[]]);
  if(project!==s.project){project=s.project;stamp=null;journal.length=0}
  if(now!==stamp){
   if(proposal)proposal.entry.status='stale';
   proposal=lastAccepted=null;revision=uid();stamp=now;
  }
  return s;
 }
 const describe=()=>describeState(current(),revision);
 const check=s=>assert(!mediaBusy&&!s.blocked,'请暂停播放，并结束录制、导出或生成后再编辑');
 function plan(packet){
  const s=current();check(s);
  const op=packet&&typeof packet==='object'?Object.getOwnPropertyDescriptor(packet,'op')?.value:null;
  assert(['film','storyboard','script','scene','motion','camera','graphic','timing','compact','board'].includes(op),'不支持该制作指令');
  assert(Object.getOwnPropertyDescriptor(packet,'revision')?.value===revision,'工程版本已变更，请重新预览');
  const {result,change}=op==='film'||op==='storyboard'?filmPlan(s,packet):op==='script'?scriptPlan(s,packet):
   op==='board'?boardPlan(s,packet):op==='graphic'?graphicPlan(s,packet):op==='timing'||op==='compact'?timingPlan(s,packet):visualPlan(s,packet);
  if(proposal)proposal.entry.status='stale';
  const entry={id:uid(),op,revision,status:'pending',...result};
  remember(entry);
  proposal={entry,change};return structuredClone(entry);
 }
 function pending(){current();return proposal?structuredClone(proposal.entry):null}
 function validate(id){
  const s=current();
  assert(proposal&&proposal.entry.id===id&&proposal.entry.revision===revision,'制作建议已失效，请重新预览');
  return s;
 }
 function accept(id){
  check(validate(id));
  const {entry,change}=proposal;proposal=null;
  commit(change);entry.status='accepted';current();lastAccepted={id,revision,entry};
  return structuredClone(entry);
 }
 function reject(id){
  validate(id);const {entry}=proposal;proposal=null;entry.status='rejected';return structuredClone(entry);
 }
 function rollback(id){
  const s=current();check(s);
  assert(undo&&lastAccepted&&lastAccepted.id===id&&lastAccepted.revision===revision,'仅能回退刚应用的制作建议');
  const {entry}=lastAccepted;lastAccepted=null;
  undo();entry.status='rolledBack';current();return structuredClone(entry);
 }
 function history(){
  const s=current();
  return journal.map(entry=>({...structuredClone(entry),canRollback:!mediaBusy&&!s.blocked&&!!undo&&lastAccepted?.id===entry.id}));
 }
 // Media commands are explicit, local-only host calls. No endpoint, upload,
 // provider, file path or unreviewed draft can be supplied by the caller.
 function mediaState(packet, maxDuration=60){
  const s=current();check(s);
  assert(!proposal,'请先确认或放弃待审修改');
  assert(packet.revision===revision,'工程版本已变更，请重新预览');
  assert(span(s.clips)>0&&span(s.clips)<=maxDuration,'请选择 '+maxDuration+' 秒以内的有效工程');
  return s;
 }
 async function narrate(packet){
  exact(packet,['revision'],['replace']);
  assert(!Object.hasOwn(packet,'replace')||typeof packet.replace==='boolean','请明确是否替换旁白');
  const s=mediaState(packet);
  assert(typeof localVoice==='function','当前工作台没有连接本地旁白');
  editable(s,{track:5});editable(s,{track:4});
  if(s.clips.some(isActor))editable(s,{track:7});
  const original=s.clips.filter(isVoice),before=new Set(original.map(c=>c.id));
  assert(!original.length||packet.replace===true,'已有旁白，请明确确认替换或保留原音轨');
  assert(!(s.notes??[]).some(n=>before.has(n.clipId)),'原旁白存在批注，请先处理批注');
  const {script,duration}=describeState(s,revision);
  assert(script.length>0&&script.length<=20,'请选择 1 至 20 段已确认的字幕');
  const opened=project,requested=revision;
  mediaBusy=true;
  try{
   // Adapter checks this revision again before touching assets, then commits
   // the decoded track and measured facial curves as a single native edit.
   const result=await localVoice({script,duration,revision:requested});
   const after=current();
   assert(project===opened&&revision!==requested&&finite(result?.duration,0,duration)&&result.duration>0&&
    after.clips.some(c=>isVoice(c)&&!before.has(c.id)&&c.asset&&(!after.hasAsset||after.hasAsset(c.asset))&&
     same(c.duration,result.duration)),'未能确认本次旁白已加入当前工程');
   const entry={id:uid(),op:'narrate',revision:requested,status:'accepted',duration:result.duration,
    lipSync:result.lipSync===true,alignment:result.alignment==='native'?'native':'estimated',summary:'已添加本地旁白'};
   remember(entry);lastAccepted={id:entry.id,revision,entry};
   return structuredClone(entry);
  }finally{mediaBusy=false}
 }
 async function render(packet){
  exact(packet,['revision','format','quality']);
  const s=mediaState(packet,BROWSER_EXPORT_MAX_SECONDS),{format,quality}=packet;
  assert(typeof localExport==='function','当前工作台没有连接本地导出');
  assert(['mp4','webm'].includes(format)&&[720,1080].includes(quality),'请选择 MP4 或 WebM，以及 720 或 1080 分辨率');
  assert(s.clips.some(c=>enabled(s,c)&&['scene','image','video'].includes(c.kind)),'请先添加可见画面');
  assert(!describeState(s,revision).counts.staleCaptions,'字幕已修改，请先更新或逐句确认保留原旁白。');
  const requested=revision;mediaBusy=true;
  try{
   const result=await localExport({format,quality});
   const after=current();
   assert(revision===requested&&after.exported===true&&result?.format===format&&
    Number.isSafeInteger(result.bytes)&&result.bytes>0,'导出已取消或未确认生成结果');
   return {revision,format,quality,bytes:result.bytes};
  }finally{mediaBusy=false}
 }
 return Object.freeze({describe,plan,pending,accept,reject,rollback,history,narrate,render});
}
