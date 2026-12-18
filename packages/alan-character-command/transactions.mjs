import {CHANNELS,JOINTS,normalizeState} from '../alan-character-core/index.mjs';
import {LANES,boneLane} from '../alan-character-timeline/index.mjs';
import {COMMAND_SCHEMA_VERSION,validateCommands,normalizeLocks,normalizeScope,normalizeSelection,
  normalizeScene,normalizedState,jsonData,only,check,text,member,own,number} from './schema.mjs';
import {applyCommands,queryCharacter} from './apply.mjs';
import {emptyAffected,combine,laneImpact} from './scope.mjs';

const copy=x=>structuredClone(x);
const serial=x=>JSON.stringify(x,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)
  ? Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
// A quick deterministic revision label, not an authentication primitive.
// Commits additionally require the exact staged object, private snapshot
// equality and the monotonic revision. No hash alone can approve an edit.
export function fingerprint(data){
  const value=serial(data);
  let a=0x811c9dc5,b=0x9e3779b9;
  for(let i=0;i<value.length;i++){
    const byte=value.charCodeAt(i);
    a=Math.imul(a^byte,0x01000193);
    b=Math.imul(b^(byte+i),0x85ebca6b);
  }
  return [a,b].map(x=>(x>>>0).toString(16).padStart(8,'0')).join('');
}
const indexed=a=>Array.isArray(a)&&a.every(x=>typeof x?.id==='string')&&new Set(a.map(x=>x.id)).size===a.length;
const byID=rows=>Object.fromEntries(rows.map(x=>[x.id,x]));
export function diffProjects(before,after){
  const result=[];
  function visit(a,b,path){
    if(a===b)return;
    if(indexed(a)&&indexed(b)){
      visit(byID(a),byID(b),path);
      if(a.length&&a.length===b.length&&a.some((r,i)=>r.id!==b[i].id))
        result.push({path:path+'.$order',before:a.map(x=>x.id),after:b.map(x=>x.id)});
      return;
    }
    if(a&&b&&typeof a==='object'&&typeof b==='object'&&!Array.isArray(a)&&!Array.isArray(b)){
      for(const key of [...new Set([...Object.keys(a),...Object.keys(b)])].sort())
        visit(own(a,key)?a[key]:undefined,own(b,key)?b[key]:undefined,path?path+'.'+key:key);
      return;
    }
    if(serial(a)===serial(b))return;
    result.push({path,before:copy(a??null),after:copy(b??null)});
  }
  visit(before,after,'');
  return result;
}
const revision=n=>{check(Number.isSafeInteger(n)&&n>=0&&n<Number.MAX_SAFE_INTEGER,'工程版本无效','VERSION');return n};
function savedPoses(input={}){
  jsonData(input,128000);
  check(input&&typeof input==='object'&&!Array.isArray(input)&&Object.keys(input).length<=64,'命名姿势格式错误');
  const poses={};
  for(const [k,v] of Object.entries(input)){
    check(text(k,64).trim().length>0,'姿势名称不能为空');
    only(v,['pose','bones','targets'],['pose','bones','targets']);
    const {pose,bones,targets}=normalizedState(v);
    poses[k]={pose,bones,targets};
  }
  return poses;
}
function project(input,{scene,locks,selection,poses}={}){
  const state=normalizedState(input);
  const selected=normalizeSelection(selection);
  const objects=normalizeScene(scene,state.duration);
  if(selected.object&&!own(objects.objects,selected.object))selected.object=null;
  if(selected.range&&selected.range[1]>state.duration)selected.range=null;
  return {state,scene:objects,locks:normalizeLocks(locks),selection:selected,poses:savedPoses(poses)};
}
function baseOf({state,scene,locks,selection,poses}){
  return {state,scene,locks,selection,poses};
}
function preview(base,commands,options={}){
  const {source='ai',version=0,scope,expectedVersion,expectedHash,summary='',schemaVersion=COMMAND_SCHEMA_VERSION}=options;
  check(schemaVersion===COMMAND_SCHEMA_VERSION,'不兼容的命令版本','VERSION');
  revision(version);text(summary,1024);
  member(source,['human','ai'],'命令来源');
  const baseHash=fingerprint(base);
  check(expectedVersion===undefined||expectedVersion===version,'工程已修改，请重新生成建议','CONFLICT');
  check(expectedHash===undefined||expectedHash===baseHash,'角色状态已变化，请重新生成建议','CONFLICT');
  const data=validateCommands(commands),limits=normalizeScope(scope);
  const applied=applyCommands(base,data,source==='human'?normalizeLocks():base.locks,limits);
  const next=baseOf({...applied,locks:base.locks});
  return copy({...next,schemaVersion,version,baseHash,hash:fingerprint(next),source,summary,
    commands:data,scope:limits,affected:applied.affected,results:applied.results,
    diff:diffProjects(base,next),
    validation:{ok:true,checks:['schema','version','limits','scope','locks','timeline','scene'],rigMeasured:false}});
}
export function previewCommands(input,commands,options={}){
  return preview(project(input,options),commands,options);
}
export const replayCommands=previewCommands;

const LOG_LIMIT=400*1024;
const bytes=x=>new TextEncoder().encode(JSON.stringify(x)).byteLength;
function append(log,entry) {
  if(bytes(entry)>LOG_LIMIT){
    entry={...entry,diff:entry.diff.map(x=>({path:x.path,before:null,after:null})).slice(0,64),
      compact:true,totalChanges:entry.diff.length};
    if(bytes(entry)>LOG_LIMIT)entry={...entry,commands:[],commandsHash:fingerprint(entry.commands)};
  }
  const out=[...log,copy(entry)].slice(-40);
  while(out.length&&bytes(out)>LOG_LIMIT)out.shift();
  return out;
}
const kinds=['commit','sync','undo','redo','reject','locks'];
function readLog(log,version) {
  jsonData(log,LOG_LIMIT);
  check(Array.isArray(log)&&log.length<=40&&bytes(log)<=LOG_LIMIT,'工程记录格式或长度无效');
  let prior=0;
  for(const e of log) {
    const required=['kind','source','version','summary','baseHash','hash','commands','diff','affected','validation'];
    only(e,[...required,'compact','totalChanges','commandsHash'],required);
    member(e.kind,kinds,'历史操作');member(e.source,['human','ai'],'操作来源');
    check(revision(e.version)>=prior&&e.version<=version,'历史版本冲突','VERSION');prior=e.version;
    text(e.summary,1024);text(e.hash,64);text(e.baseHash,64);
    check(Array.isArray(e.commands)&&Array.isArray(e.diff),'无效的操作记录');
    if(e.commands.length)validateCommands(e.commands);
    for(const d of e.diff){only(d,['path','before','after'],['path','before','after']);text(d.path,512)}
    only(e.affected,['bones','tracks','channels','objects','range'],['bones','tracks','channels','objects','range']);
    const {range,...parts}=e.affected;
    normalizeScope(range?{...parts,range}:parts);
    check(e.validation?.ok===true,'无效的验证记录');
  }
  return copy(log);
}

// Host-side state imports (legacy controls, opening a project) use the same
// revision authority and audit history; never expose this path as a tool.
function syncImpact(diff) {
  const a=emptyAffected();
  for(const d of diff){
    const parts=d.path.split('.');
    const lane=parts[3];
    if(parts[0]==='scene'){a.objects.push(...['pcb','chip','probe'].filter(x=>parts.includes(x)));continue}
    if(parts[0]!=='state')continue;
    const field=parts[1];
    if(field==='timeline'&&LANES.includes(lane))combine(a,laneImpact(lane,{},true));
    else if(field==='targets'||field==='bones'){
      const keys=parts[2]?[parts[2]]:Object.keys({...d.before,...d.after});
      for(const bone of keys)combine(a,laneImpact(boneLane(bone),{[field]:{[bone]:null}}));
    }else if(field==='faceControls'){
      const keys=parts[2]?[parts[2]]:Object.keys({...d.before,...d.after});
      combine(a,laneImpact('face',{faceControls:Object.fromEntries(keys.map(k=>[k,0]))}));
    }else if(['intensity','expression','expressionBlend'].includes(field))combine(a,laneImpact('face',{},true));
    else if(field==='gaze')combine(a,laneImpact('gaze',{},true));
    else if(['wardrobe','material'].includes(field))combine(a,laneImpact('wardrobe',{},true));
    else if(!['time','playing'].includes(field))combine(a,laneImpact('body',{},true));
  }
  return combine(emptyAffected(),a);
}

export function createCommandEngine(input={},options={}){
  let current=project(input,options),version=revision(options.version??0);
  let log=readLog(options.log??[],version);
  const pending=new WeakMap(),back=[],ahead=[];
  const snapshot=()=>copy({...current,version,hash:fingerprint(current),log});
  const history=(stack,value)=>{stack.push(value);if(stack.length>60)stack.shift()};
  function record(kind,next,meta={}){
    check(version<Number.MAX_SAFE_INTEGER-1,'版本号已满','VERSION');
    const diff=meta.diff??diffProjects(current,next);
    const entry={kind,version:version+(kind==='reject'?0:1),source:meta.source??'human',
      summary:text(meta.summary??'',1024),baseHash:fingerprint(current),hash:fingerprint(next),
      commands:meta.commands??[],diff,affected:meta.affected??syncImpact(diff),
      validation:meta.validation??{ok:true,checks:['schema','version'],rigMeasured:false}};
    const newLog=append(log,entry);
    if(['commit','sync'].includes(kind)){
      history(back,current);ahead.length=0;
    }
    log=newLog;version=entry.version;current=next;
    return snapshot();
  }
  function stage(commands,opts={}){
    only(opts,['source','summary','scope','expectedVersion','expectedHash','schemaVersion']);
    const proposed=preview(current,commands,{...opts,version});
    pending.set(proposed,{base:current,version,saved:copy(proposed)});
    return proposed;
  }
  function consume(p,reject){
    const slot=pending.get(p);
    check(slot,'建议无效或已经处理','CONFLICT');
    pending.delete(p);
    if(reject)return record('reject',current,slot.saved);
    check(slot.version===version&&slot.base===current,'工程已变化，请重新预览','CONFLICT');
    check(serial(p)===serial(slot.saved),'建议内容在确认前被修改','CONFLICT');
    return record('commit',baseOf(slot.saved),slot.saved);
  }
  function sync(state,opts={}){
    only(opts,['scene','locks','selection','poses','summary','source','expectedVersion','expectedHash']);
    check(opts.source===undefined||opts.source==='human','仅宿主可同步工程','FORBIDDEN');
    check(opts.expectedVersion===undefined||opts.expectedVersion===version,'旧工程版本','CONFLICT');
    check(opts.expectedHash===undefined||opts.expectedHash===fingerprint(current),'角色已修改','CONFLICT');
    const next=project(state,{...current,...opts});
    if(serial(current)===serial(next))return snapshot();
    return record('sync',next,{summary:opts.summary});
  }
  function move(from,to,kind){
    check(from.length,'没有可执行的历史操作','EMPTY_HISTORY');
    // A human lock survives undo/redo of an earlier AI command.
    const next={...from.at(-1),locks:current.locks},prior=current;
    const result=record(kind,next);
    from.pop();history(to,prior);return result;
  }
  return Object.freeze({
    snapshot,preview:stage,commit:p=>consume(p,false),reject:p=>consume(p,true),rollback:p=>consume(p,true),
    execute:(commands,opts)=>consume(stage(commands,opts),false),
    sync,query:q=>queryCharacter(current.state,q,{...current,version}),
    setLocks(locks){
      const next={...current,locks:normalizeLocks(locks)};
      return serial(next.locks)===serial(current.locks)?snapshot():record('locks',next);
    },
    get canUndo(){return back.length>0},get canRedo(){return ahead.length>0},
    undo:()=>move(back,ahead,'undo'),redo:()=>move(ahead,back,'redo')
  });
}
