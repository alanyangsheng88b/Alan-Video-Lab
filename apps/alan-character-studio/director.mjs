// The review camera is the working camera. The same actor is shown at either
// version of a frame; only an explicit commit reaches the save/undo boundary.
import {compareRigPins} from '../../packages/alan-character-command/index.mjs'
import {PROMPTS,planPerformance,authoredProposal,createModelInput,parseProposal,requestProposal} from '../../packages/alan-character-director/index.mjs'
import {createLibraryDraft,importLibraryRecord} from '../../packages/alan-character-library/index.mjs'
import {FACE_CONTROLS} from '../../packages/alan-character-core/index.mjs'
import {DEFAULT_POSITIONS} from '../../packages/alan-character-interaction/index.mjs'
import {boneLane} from '../../packages/alan-character-timeline/index.mjs'
import {icon} from './icons.mjs'

const $=id=>document.getElementById(id)
const el=(tag,text='',cls='')=>{
 const n=document.createElement(tag)
 if(cls)n.className=cls
 if(text)n.textContent=text
 return n
}
const group=(cls,...items)=>{const n=el('div','',cls);n.append(...items);return n}
const line=(label,control)=>{const n=el('label',label,'line');n.append(control);return n}
const describe=(title,...items)=>{
 const n=el('details');n.dataset.section=title;n.append(el('summary',title),...items);return n
}
const pressed=(n,v)=>n.setAttribute('aria-pressed',String(!!v))
const text=(prompt,initial,cb,id)=>{
 const n=el('input');Object.assign(n,{type:'text',value:initial,autocomplete:'off'})
 n.setAttribute('aria-label',prompt);if(id)n.id=id;n.oninput=()=>cb(n.value)
 return n
}
const choose=(values,value,id,label,fn)=>{
 const n=el('select')
 for(const [key,name] of Object.entries(values))n.add(new Option(name,key))
 n.setAttribute('aria-label',label);n.id=id;n.value=value;n.onchange=()=>fn(n.value)
 return n
}
const options={pcb:'PCB 电路板',chip:'IC 芯片',probe:'测量探头'}
const body={Head:'头部',LeftHand:'左手',RightHand:'右手',LeftFoot:'左脚',RightFoot:'右脚',Hips:'骨盆'}
const tracks={body:'身体',hands:'手指',face:'表情',speech:'口型',gaze:'视线',wardrobe:'服装'}
const sampleNames={A:'拿板指芯片',B:'疑惑到开心',C:'保留右手',D:'10 秒讲解'}
const sourceLabels={local:'中文规则 · 离线',authored:'预编排示例',json:'导入 JSON 建议',loopback:'本机大模型'}
const origins={'local-rules':'离线规则',authored:'预编排示例','imported-json':'导入 JSON','loopback-model':'本机模型',library:'本机模板'}
const scopes={all:'未锁定部分',joint:'仅所选关节',track:'仅所选轨道',face:'仅表情轨',eyes:'仅眼睑与眉毛',mouth:'仅嘴唇与下颌',object:'仅所选物体'}
const bound=(value,max)=>Math.max(0,Math.min(max,value))
const shortTime=n=>Number(n.toFixed(3))+' s'
const templateKey='alan.character.director.templates.v1'
const readLibrary=()=>{
 try{return JSON.parse(localStorage.getItem(templateKey)||'[]').slice(0,16).flatMap(x=>{
  try{return [importLibraryRecord(x)]}catch{return []}
 })}catch{return []}
}

export function createDirector(ui){
 const {session,actor,sequenceView,manual,snapshot,saveEdit,notice,problem,sync,drawer,seek,persist,saveJSON}=ui
 const L=$('library'),R=$('inspector')
 let object='pcb',mode='local',sample='A',prompt=PROMPTS.A,json='',narrow='all',range=null
 let address='http://127.0.0.1:11434/v1/chat/completions',model='qwen3.5:9b'
 let request,diagnostics,liveTime=0,error='',report,library=readLibrary(),lastPlan
 const guard=fn=>async(...args)=>{
  try{await fn(...args)}
  catch(e){
   const cause=(e.code?'['+e.code+'] ':'')+(e.index>=0?'指令 '+(e.index+1)+' · ':'')+e.message
   error=cause
   const output=$('director-result')
   if(output){output.textContent=cause;output.classList.add('failed')}
   problem(Error(cause))
  }
 }
 function action(title,fn,id,svg,cls=''){
  const b=el('button','',cls);b.type='button'
  if(svg)b.append(icon(svg))
  b.append(title);b.onclick=guard(fn)
  if(id)b.id=id
  return b
 }
 function scope(){
  const s={},selection=sequenceView.context()
  if(range){
   if(!range.every(Number.isFinite)||range[0]<0||range[1]>actor.duration||range[0]>=range[1])throw Error('请指定工程时长内有效的起止秒数。')
   s.range=[...range]
  }
  if(narrow==='track')s.tracks=selection.tracks.length?selection.tracks:[selection.lane]
  if(narrow==='joint'){s.bones=[ui.joint()];s.tracks=[boneLane(ui.joint())];s.objects=[];s.channels=[]}
  if(narrow==='face'){s.tracks=['face'];s.objects=[];s.bones=[]}
  if(narrow==='eyes'||narrow==='mouth'){
   const match=narrow==='eyes'?/^(eye|brow)/:/^(mouth|jaw|tongue)/
   s.tracks=['face'];s.objects=[];s.bones=[];s.channels=FACE_CONTROLS.filter(c=>match.test(c.id)).map(c=>c.id)
  }
  if(narrow==='object'){s.objects=[object];s.bones=[];s.tracks=[];s.channels=[]}
  return s
 }
 function context(){
  if(ui.stale())throw Error('其他窗口已保存工程。请先导出本页备份，再刷新页面。')
  actor.pause()
  const {state,scene,locks,version,hash}=session.sync(actor.getState(),'定位到当前帧')
  const allowed=scope()
  const selection={bone:ui.joint(),object,tracks:[sequenceView.context().lane],channels:allowed.channels||[]}
  return {state,scene,locks,version,hash,selection,scope:allowed,rig:actor.getRig()}
 }
 function toggleLock(kind,id){
  const before=snapshot(),locks=structuredClone(session.document.locks)
  locks[kind]=locks[kind].includes(id)?locks[kind].filter(v=>v!==id):[...locks[kind],id]
  session.setLocks(locks)
  saveEdit(before,true,true)
 }
 function cancel(){
  request?.abort();request=null
 }
 async function show(mode,time=actor.getState().time){
  const review=session.review
  if(!review)return
  const state=mode==='after'?review.proposal.state:review.before.state
  review.mode=mode
  await actor.restoreState({...state,time:bound(time,state.duration),playing:false})
  sync();render()
 }
 async function settle(accept){
  const review=session.review
  if(!review)return
  if(accept&&review.pins?.ok===false)throw Error('锁定关节实际偏差过大。')
  if(accept&&ui.stale())throw Error('工程版本已变化，请拒绝本次建议并重新载入。')
  const time=review.mode==='after'?actor.getState().time:review.plan.previewTime
  actor.pause()
  const doc=session.settle(accept)
  const state=accept?doc.state:review.before.state
  await actor.restoreState({...state,...(accept?{time:bound(time,state.duration)}:{}),playing:false})
  error='';report=null
  if(accept){
   lastPlan={...review.plan,commands:review.proposal.commands,bones:review.proposal.affected.bones.filter(b=>actor.bones.has(b))}
   saveEdit(review.before,true,true)
   notice('已接受 · 可在分轨中继续编辑，或撤销本次修改。')
  }else{
   sync();render();notice('已拒绝，恢复到预览前的工程。')
  }
  persist();drawer('inspector');R.scrollTop=0
 }
 async function propose(template){
  if(request||session.review)return
  error=''
  const ctx=context(),before=snapshot(),controller=new AbortController()
  // Flush the last accepted manual gesture before a review temporarily
  // suppresses autosave (especially for immediately closed mobile tabs).
  persist()
  const signature=()=>JSON.stringify([prompt,json,sample,mode,address,model,scope(),ui.joint(),object])
  const original=signature()
  request=controller
  const source=mode
  try{
   sync();render()
   // The hosted Studio never sends a prompt to a model unless this specific
   // invocation was explicitly approved. Static and JSON paths remain offline.
   let plan
   if(template){
    plan={source:'library',summary:template.name,previewTime:template.thumbnailTime,commands:template.commands,steps:[],warnings:['模板将按原顺序重放，可能重排已有帧。请核对差异。']}
   }else if(source==='loopback'){
    const proceed=confirm('只发送这次指令和精简上下文（时刻、姿势、表情、道具坐标、选区及锁定）至 '+address+' ？不发送模型、凭证或完整工程。')
    if(!proceed)return
    plan=await requestProposal(prompt,ctx,{endpoint:address,model,approved:true,signal:controller.signal})
   }else if(source==='authored')plan=authoredProposal(sample,ctx)
   else if(source==='json')plan=parseProposal(json,ctx)
   else plan=planPerformance(prompt,ctx)
   if(request!==controller||!ui.current())return
   if(ui.stale()||signature()!==original||JSON.stringify(actor.getState())!==JSON.stringify(ctx.state))throw Error('选区或工程已变化，未应用过期建议。请重新生成。')
   plan={...plan,summary:(origins[plan.source]+' · '+plan.summary).slice(0,120)}
   const review=session.begin(plan,ctx,before)
   if(ctx.locks.bones.length){
    // Read the solved rig, not just the target tuples. Compare identical
    // actor times, including the manual frame and the director's key pose.
    const times=[...new Set([ctx.state.time,plan.previewTime])]
    const pins=new Map()
    for(const at of times){
     const time=bound(at,Math.min(ctx.state.duration,review.proposal.state.duration))
     await actor.restoreState({...ctx.state,time,playing:false})
     const rig=actor.getRig()
     await actor.restoreState({...review.proposal.state,time,playing:false})
     for(const p of compareRigPins(rig,actor.getRig(),ctx.locks,.002).pins){
      if((pins.get(p.name)?.distance??-1)<p.distance)pins.set(p.name,p)
     }
    }
    const all=[...pins.values()]
    review.pins={pins:all,ok:all.every(p=>p.ok)}
   }
   request=null
   await show('after',plan.previewTime)
   drawer('inspector');R.scrollTop=0
  }catch(e){
   if(controller.signal.aborted)return
   if(session.review)await settle(false)
   throw e
  }finally{
   if(request===controller){request=null;if(ui.current())render()}
  }
 }
 async function validate(){
  await ui.run('正在采样检查骨骼和道具接触…',async()=>{
   actor.pause()
   const {scene,version}=session.sync(actor.getState(),'定位检查帧')
   const {validatePerformanceAsync}=await import('../../packages/alan-character-composer/index.mjs')
   const result=await validatePerformanceAsync(actor,{scene,fps:8})
   report={...result,version}
  })
 }
 function saveTemplate(){
  const name=window.prompt('模板名称 · 保存最近一次接受的命令，不含之后手动修改的帧',lastPlan.summary.slice(0,48))
  if(!name)return
  const item=createLibraryDraft({name,type:'performance',tags:['导演'],seconds:actor.duration,thumbnailTime:bound(lastPlan.previewTime,actor.duration),
   commands:lastPlan.commands,bones:lastPlan.bones??[],constraints:session.document.locks.bones.slice(0,24)})
  if(library.length>=16)throw Error('本机模板已满，请先移除一个模板。')
  const next=[item,...library];localStorage.setItem(templateKey,JSON.stringify(next));library=next;render()
  notice('模板已保存为草稿。重用时会重新校验锁定和选区。')
 }
 function history(){
  const entries=session.document.log
  const box=describe('协作历史 · '+entries.length)
  if(!entries.length)box.append(el('p','接受建议或手动编辑后，这里会出现版本记录。'))
  if(entries.length)box.append(action('导出操作记录',()=>saveJSON(entries,'Alan-history'),'director-log-export','download','wide'))
  for(const item of [...entries].reverse().slice(0,15)){
   const who=item.source==='human'?'手动':item.kind==='reject'?'已拒绝':'导演'
   const row=describe('v'+item.version+' · '+who+' · '+(item.summary||item.kind))
   row.ontoggle=()=>{if(row.open&&row.children.length===1)row.append(el('pre',JSON.stringify(item,null,2)))}
   box.append(row)
  }
  box.id='director-log'
  return box
 }
 function templates(){
  const box=describe('表演模板 · '+library.length)
  if(lastPlan)box.append(action('保存上次接受的指令',saveTemplate,'template-save','save','wide'))
  if(!library.length)box.append(el('p','接受后可存为本机草稿。完整工程含手动编辑，请用顶部「存方案」。'))
  for(const item of library){
   const launch=action(item.name,()=>propose(item))
   const save=action('',()=>saveJSON(item,'Alan-template'),'','download')
   save.setAttribute('aria-label','导出模板 '+item.name)
   const forget=action('',()=>{
    if(confirm('从本机删除模板「'+item.name+'」？')){
     const next=library.filter(v=>v!==item);localStorage.setItem(templateKey,JSON.stringify(next));library=next;render()
    }
   },'','cross')
   forget.setAttribute('aria-label','移除模板 '+item.name)
   box.append(group('director-template',launch,save,forget))
  }
  const importFile=el('input');importFile.type='file';importFile.hidden=true;importFile.accept='.json'
  importFile.onchange=guard(async()=>{
   const file=importFile.files[0];if(!file)return
   if(file.size>500000)throw Error('模板文件过大。')
   await propose(importLibraryRecord(await file.text()))
  })
  box.append(importFile,action('打开模板预览',()=>{importFile.value='';importFile.click()},'','publish','wide'))
  return box
 }
 function locks(){
  const locks=session.document.locks
  const pins=(group,items)=>{
   const row=el('div','','director-pins')
   for(const [key,label] of Object.entries(items)){
    const b=action(label,()=>toggleLock(group,key),'lock-'+key,'lock')
    b.dataset.lock=key;pressed(b,locks[group].includes(key));row.append(b)
   }
   return row
  }
  const bones={RightHand:'右手',LeftHand:'左手'}
  for(const k of new Set([ui.joint(),...locks.bones]))bones[k]=body[k]||k
  const rows=describe('锁定轨道、道具与五官',pins('tracks',tracks),pins('objects',options))
  const channels=Object.fromEntries(FACE_CONTROLS.map(c=>[c.id,c.label]))
  const channelsSelect=choose(channels,locks.channels[0]||'jawOpen','director-channel','形变通道',()=>{})
  rows.append(line('通道',channelsSelect),action('切换所选通道锁定',()=>toggleLock('channels',channelsSelect.value),'','lock','wide'))
  if(locks.channels.length)rows.append(pins('channels',Object.fromEntries(locks.channels.map(c=>[c,channels[c]]))))
  return [el('h3','不让导演改动'),pins('bones',bones),rows]
 }
 function sceneEditor(){
  const scene=session.scene,record=scene.objects[object]
  const objectList=el('div','','director-objects')
  for(const [id,name] of Object.entries(options)){
   const b=action(name,()=>{object=id;render()},'pick-'+id,scene.objects[id]?'check':'model')
   pressed(b,object===id);objectList.append(b)
  }
  const rows=describe('道具 · '+options[object],objectList)
  rows.dataset.section='scene-props'
  if(!record){
   rows.append(action('加入场景',()=>manual({op:'scene.add',id:object,position:[...DEFAULT_POSITIONS[object]]},'加入 '+options[object]),'prop-add','plus','wide'))
   return rows
  }
  const transform=el('form','','director-transform')
  const params={position:[...record.position],rotation:[...record.rotation],scale:record.scale}
  for(const [key,title] of [['position','位置 · 米'],['rotation','旋转 · 度'],['scale','缩放']]){
   const r=el('div','','director-pins')
   for(let i=0;i<(key==='scale'?1:3);i++){
    const n=el('input');n.type='number';n.step='any';n.required=true
    n.value=key==='scale'?record.scale:+(record[key][i]*(key==='rotation'?180/Math.PI:1)).toFixed(5)
    n.setAttribute('aria-label',title+(key==='scale'?'':' '+'XYZ'[i]))
    n.oninput=()=>{if(key==='scale')params.scale=n.valueAsNumber;else params[key][i]=n.valueAsNumber*(key==='rotation'?Math.PI/180:1)}
    r.append(n)
   }
   transform.append(el('label',title),r)
  }
  const submit=el('button','应用变换','wide');submit.type='submit'
  transform.append(submit)
  transform.onsubmit=e=>{e.preventDefault();manual({op:'scene.transform',id:object,...params},'调整 '+options[object])}
  rows.append(transform,el('p','在当前帧记录绑定事件；请先调整手部位置。'))
  const controls=el('div','','director-pins')
  for(const [side,label] of Object.entries({right:'右手绑定',left:'左手绑定',both:'双手绑定'})){
   controls.append(action(label,()=>{
    const {time,timeline}=actor.getState()
    const actions=[]
    for(const which of side==='both'?['left','right']:[side]){
     const hand=which==='left'?'LeftHand':'RightHand'
     const anyGrip=timeline?.tracks.hands.some(k=>Object.keys(k.value.bones||{}).some(key=>key.startsWith(hand)&&key!==hand))
     if(!anyGrip)actions.push({op:'pose.grip',side:which,value:.68})
    }
    manual([...actions,{op:'scene.grasp',id:object,side,time}],label)
   }))
  }
  controls.append(action('释放',()=>{
   const position=diagnostics?.positions?.[object]
   if(!position)throw Error('道具正在定位，请稍候再试。')
   manual({op:'scene.release',id:object,time:actor.getState().time,position:[...position]},'释放道具')
  }))
  rows.append(controls,action('移除道具和绑定',()=>manual({op:'scene.clear',id:object},'移除 '+options[object]),'','trash','wide'))
  for(const e of scene.events.filter(e=>e.id===object))rows.append(action(shortTime(e.time)+' · '+(e.op==='scene.release'?'释放':'绑定'),()=>seek(e.time),'','key','wide'))
  return rows
 }
 function contextPanel(){
  const s=actor.getState(),seq=sequenceView.context()
  const timed=el('input');timed.type='checkbox';timed.id='director-timed';timed.checked=!!range
  timed.onchange=()=>{range=timed.checked?[0,s.duration]:null;render()}
  const bone=ui.joint()
  const optionsList=Object.fromEntries(actor.getRig().joints.map(j=>[j.name,body[j.name]||j.name]))
  const selected=choose(optionsList,bone,'director-joint','当前关节',v=>ui.editJoint(v))
  const joint=group('director-joint',selected,action('手动编辑',()=>ui.editJoint(bone),'director-edit','rig'))
  const active=Object.keys(session.document.scene.objects)
  L.append(el('h2','场景与选区'),el('div','Alan  ·  '+(active.length?active.map(id=>options[id]).join(' / '):'未加入道具'),'director-caption'),
   joint,line('修改范围',choose(scopes,narrow,'director-scope','修改范围',value=>{narrow=value;render()})),
   line('限制时间段',timed))
  const selectedTracks=seq.tracks.length?seq.tracks:[seq.lane]
  if(range){
   const fields=group('director-range')
   for(const i of [0,1]){
    const n=el('input');Object.assign(n,{id:i?'director-to':'director-from',type:'number',min:0,max:s.duration,step:'any',value:+range[i].toFixed(4)})
    n.setAttribute('aria-label',i?'截止秒数':'起始秒数')
    n.oninput=()=>{range[i]=n.valueAsNumber}
    fields.append(n,i?' 秒':' 至 ')
   }
   L.append(fields)
  }
  const picked=action('使用所选关键帧区间',()=>{
   const span=sequenceView.context().range
   if(!span||span[0]===span[1])throw Error('请先在时间轴框选至少两个不同时间的关键帧，或一个片段。')
   range=[...span];narrow='track';render()
  },'director-use-keys','box','wide')
  L.append(el('p','当前轨道：'+selectedTracks.map(t=>tracks[t]).join(' / '),'director-caption'),picked,...locks(),sceneEditor())
  if(ui.isPhone())L.prepend(action('返回导演指令',()=>drawer('inspector'),'','arrow','wide next'))
 }
 function sceneReview(){
  const {plan,proposal}=session.review
  L.append(el('h2','表演分段'))
  const items=plan.steps?.length?plan.steps:[{start:plan.previewTime,end:plan.previewTime,label:'预览关键帧'}]
  for(const item of items){
   const b=action('',()=>seek(item.start),'','play','wide director-phase')
   b.append(el('span',item.label),el('small',shortTime(item.start)+(item.end>item.start?' – '+shortTime(item.end):'')))
   L.append(b)
  }
  const props=Object.keys(proposal.scene.objects)
  L.append(el('h3','作用对象'),el('p',['Alan',...props.map(id=>options[id])].join(' / ')),el('h3','实际接触 · 当前帧'))
  const out=el('output','','director-residual')
  out.id='director-live';L.append(out)
  if(ui.isPhone())L.prepend(action('返回审阅',()=>drawer('inspector'),'','arrow','wide next'))
 }
 function editor(){
  const version=session.document.version
  const source=choose(sourceLabels,mode,'director-source','建议来源',v=>{mode=v;error='';render()})
  const title=group('director-title',el('h2','AI 导演'),el('span','工程 v'+version))
  const samples=group('director-samples')
  for(const [id,name] of Object.entries(sampleNames)){
   const b=action(name,()=>{
    sample=id;prompt=PROMPTS[id];error='';render()
   },'sample-'+id)
   pressed(b,sample===id&&prompt===PROMPTS[id]);samples.append(b)
  }
  const input=el('textarea')
  input.id='director-prompt';input.maxLength=mode==='json'?131072:2000
  input.spellcheck=false;input.rows=4;input.readOnly=mode==='authored'
  input.value=mode==='json'?json:mode==='authored'?PROMPTS[sample]:prompt
  input.setAttribute('aria-label',mode==='json'?'JSON 建议':'导演指令')
  input.placeholder=mode==='json'?'粘贴命令数组或带版本号的建议 JSON':'描述动作、表情和时间…'
  input.oninput=()=>{
   if(mode==='json')json=input.value
   else{
    prompt=input.value
    for(const b of samples.children)pressed(b,b.id==='sample-'+sample&&prompt===PROMPTS[sample])
   }
  }
  input.onkeydown=e=>{if((e.metaKey||e.ctrlKey)&&e.key==='Enter'){e.preventDefault();$('director-preview')?.click()}}
  const preview=action(mode==='loopback'?'发送到本机并预览':mode==='json'?'校验并预览':'生成预览',()=>propose(),'director-preview','director','primary wide')
  const header=group('director-compose',input,preview)
  R.append(title,line('建议来源',source))
  if(mode!=='json')R.append(samples)
  if(mode==='loopback'){
   const endpoint=text('本机服务地址',address,v=>{address=v},'director-endpoint')
   const name=text('本机模型名称',model,v=>{model=v},'director-model')
   R.append(el('p','仅连接本机 OpenAI 兼容服务。每次发送前均确认，连接失败可改用 JSON。'),
    line('模型',name),line('地址',endpoint))
  }
  if(request){
   input.disabled=source.disabled=preview.disabled=samples.inert=true
   header.append(action('取消请求',()=>{cancel();render()},'director-cancel','cross','wide'))
  }
  R.append(header)
  const result=el('output',ui.stale()?'其他窗口已保存，导出备份后请刷新。':error||(request?'正在等待建议…':
   mode==='local'?'本机规则编排，不调用大模型。接受前不会改动工程。':
   mode==='authored'?'离线示例，按当前姿势、锁定与范围重新校验。':
   mode==='json'?'只接受结构化建议。不会执行脚本、导出或发布。':'仅在此设备上请求。'),'director-note')
  result.id='director-result';result.setAttribute('role','status');result.classList.toggle('failed',!!error||ui.stale())
  if(ui.stale())preview.disabled=true
  R.append(result)
  if(ui.isPhone())R.append(action(scopes[narrow]+(range?' · '+range.join('–')+' 秒':'')+' · 选区与锁定',()=>drawer('library'),'','lock','wide'))
  const bridge=action('下载当前指令上下文',()=>saveJSON(createModelInput(prompt,context()),'Alan-model-input'),'director-context','download','wide')
  R.append(describe('交给外部 AI 生成命令',el('p','导出当前中文指令和精简上下文，不含模型或凭证。把返回的 JSON 粘贴到「导入 JSON 建议」。'),bridge))
  R.append(templates(),history(),action('检查运动与接触',validate,'check-performance','inspect','wide'))
  if(report&&report.version===version){
   const findings=describe('采样报告 · '+report.warnings.length+' 条提醒',
    el('p','8 Hz 动作采样，不代替视觉验收。'),
    ...report.warnings.slice(0,20).map(x=>el('p',x)),el('pre',JSON.stringify(report.metrics,null,2)),
    action('下载报告',()=>saveJSON(report,'Alan-performance'),'','download','wide'))
   findings.open=true;R.append(findings)
  }
 }
 function approval(){
  const {proposal,plan,mode,pins}=session.review
  const {tracks:lanes,bones,channels,range:time}=proposal.affected
  const ab=group('seg director-ab')
  for(const [id,title] of [['before','A 原工程'],['after','B 建议']]){
   const b=action(title,()=>show(id),'compare-'+id)
   pressed(b,mode===id);ab.append(b)
  }
  const yes=action('接受',()=>settle(true),'director-accept','check','primary')
  const no=action('拒绝',()=>settle(false),'director-reject','cross')
  yes.disabled=ui.stale()||pins?.ok===false
  const title=group('director-title',el('h2','审阅建议'),el('span','基于 v'+session.document.version))
  const controls=group('director-actions',no,yes)
  R.append(title,ab,controls)
  const restart=action('从头播放',()=>{
   actor.pause();actor.seek(0);actor.resume();sync()
  },'director-play','play','wide')
  const t=el('p',plan.summary,'director-summary');t.id='director-result';R.append(t,restart)
  if(ui.stale())R.append(el('p','工程已过期，请拒绝建议并刷新。','director-note failed'))
  if(pins?.pins.length){
   const badge=el('p',pins.pins.map(p=>(body[p.name]||p.name)+' · '+(1000*p.distance).toFixed(2)+' mm').join(' / ')+' · 同帧最大偏差','constraint')
   if(!pins.ok){badge.classList.add('warning');badge.append('。锁定偏差超过 2 mm。请拒绝，并缩小至左手或面部选区。')}
   badge.id='director-pins';R.append(badge)
  }
  for(const warning of plan.warnings||[])R.append(el('p',warning,'director-warning'))
  const when=time?time.map(t=>+t.toFixed(2)).join(' – ')+' 秒':'当前状态'
  // A full-body write set includes the four pole controls. They are
  // operational handles, not four additional joints in the GLB.
  const joints=bones.filter(id=>actor.bones.has(id)).length,poles=bones.length-joints
  R.append(el('h3','改动 · '+when),el('p',[lanes.map(t=>tracks[t]).join('、'),joints&&joints+' 根骨骼',poles&&poles+' 个方向点',channels.length&&channels.length+' 个通道'].filter(Boolean).join(' · ')))
  if(ui.isPhone())R.append(action('查看分段与接触',()=>drawer('library'),'','arrow','wide'))
  for(const [title,data] of [['变动明细',proposal.diff],['影响范围',proposal.affected],['查看命令',proposal.commands]]){
   const row=describe(title+' · '+(Array.isArray(data)?data.length:'作用域'))
   row.ontoggle=()=>{if(row.open&&row.children.length===1)row.append(el('pre',JSON.stringify(data,null,2)))}
   R.append(row)
  }
  R.append(action('导出本次命令',()=>saveJSON({baseVersion:session.document.version,commands:proposal.commands,
   summary:plan.summary,steps:plan.steps,previewTime:plan.previewTime},'Alan-proposal'),'director-export','download','wide'))
 }
 function contact(data,state,force=false){
  diagnostics=data
  const out=$('director-live')
  if(!out||!data||!force&&state.playing&&performance.now()-liveTime<240)return
  liveTime=performance.now()
  const mm=n=>(n*1000).toFixed(1)+' mm'
  const residuals=[]
  for(const [name,c] of Object.entries(actor.getRig().constraints))if(c?.target&&Number.isFinite(c.error)){
   const limited=!c.reachable||c.limited||c.poleLimited
   residuals.push((body[name]||name)+' · '+mm(c.error)+(limited?' · 达到限位，建议将目标移近身体':''))
  }
  const lines=[...(data.warnings??[])]
  const measured=x=>Number.isFinite(x)?x.toFixed(1):'未测'
  for(const c of data.contacts??[])lines.push(c.id.toUpperCase()+' · '+(c.side==='left'?'左':'右')+'手 · 间隙 '+measured(c.gapMm)+' / 穿入 '+measured(c.penetrationMm)+' mm')
  lines.push(...residuals)
  out.value=lines.join('\n')||'当前帧没有活动的接触目标。'
 }
 function render(){
  const retain=[L,R].map(p=>p.dataset.tab==='director'?[...p.querySelectorAll('details[open]')].map(x=>x.dataset.section):[])
  L.dataset.tab=R.dataset.tab='director';L.replaceChildren();R.replaceChildren()
  if(session.review){sceneReview();approval();contact(diagnostics,actor.getState(),true)}
  else{contextPanel();editor()}
  for(const [i,panel] of [L,R].entries())for(const d of panel.querySelectorAll('details'))if(retain[i].includes(d.dataset.section))d.open=true
 }
 return {render,contact,toggleLock,cancel,pick(id){object=id},reject:guard(()=>settle(false))}
}
