import {inVideo,characterReturn,characterFallback} from './video-entry.mjs'
import {openSession} from './studio-session.mjs'
import {createDirector} from './director.mjs'
import {createCapture} from './capture-studio.mjs'
import {normalizeTakes} from './capture-take.mjs'
import {loadCharacter} from '../../packages/alan-character-sdk/index.mjs'
import {createState,createPreset,applyPreset,normalizeState,sampleState,applyFramePatch,MOTIONS,POSES} from '../../packages/alan-character-core/index.mjs'
import {loadManifest,sha256} from '../../packages/alan-character-assets/index.mjs'
import {createStage,defaultLight,safeLight} from './stage.mjs'
import {project,readProject,readPresets,stateKey,presetKey,history,withFrame} from './projects.mjs'
import {sequence} from './sequence.mjs'
import {boneLane} from '../../packages/alan-character-timeline/index.mjs'
import {syncVoice,disposeVoice} from './viseme.mjs'
import {icon} from './icons.mjs'
import {panels,qualityNames} from './panels.mjs'

const $=id=>document.getElementById(id),isPhone=()=>matchMedia('(max-width: 800px),(max-height: 500px)').matches
const names={director:'AI 导演',capture:'视频捕捉',rig:'骨骼',model:'角色',wardrobe:'换装',face:'表情',motion:'动作',render:'渲染',assets:'资产'}
const path=['director','capture','model','wardrobe','face','rig','motion','render','assets']
const kindNames={character:'角色方案',wardrobe:'服装搭配',expression:'表情',pose:'姿势',motion:'动作'}
const stateHistory=history()
const faceImages=new Map()
let actor,manifest,stage,light=defaultLight(),tab='model',noticeTimer,busy=true,presets=[],saveKind='character'
let lastQuality='medium',turntable=false,rig=false,joint='Head',previousFrame,autoSave,touchBase=null
let side='library',collapsed=false,activity='motion',group='',savedRevision=0
let currentAngle='front',faceClose=false
let sequenceView,poseCopy,search='',releaseVersion='1.3.0'
let director,captureStudio,session,foreignDraft=false,takes=[]
const reviewing=()=>!!session?.review
const recordScene=(s,metadata,summary)=>session.restore(s,metadata,summary)
const get=()=>actor.getState()
const hasMotion=s=>s.motion||s.keyframes.length||s.timeline?.clips.length||Object.values(s.timeline?.tracks||{}).some(k=>k.length)
function openSequence(open=true){
 if(isPhone())drawer(open?'sequence':'library')
 else $('work').classList.toggle('hide-sequence',!open)
 mark($('toggle-sequence'),open)
}
function setRig(v,name=joint){
 rig=v;joint=name
 if(v)sequenceView.choose(boneLane(name),true)
 if(v){actor.pause();turntable=false;stage.setOrbit(false);if(tab==='rig')drawer('inspector')}
 stage.useRig(v,name);sync();renderPanels()
 if(v&&tab==='rig'){
  const item=$('library').querySelector('[aria-pressed=true][data-joint]')
  item?.scrollIntoView({block:'nearest'})
  $('inspector').scrollTop=0
 }
}
const snapshot=()=>project(get(),manifest,light,session.metadata(),takes)
const label=(rows,id)=>rows.find(r=>r.id===id)?.label
const button=(text,fn,id)=>{const n=document.createElement('button');n.type='button';if(id)n.append(icon(id));n.append(text);n.onclick=fn;return n}
const mark=(el,value)=>el.setAttribute('aria-pressed',String(Boolean(value)))
const notice=(message,error=false)=>{
 clearTimeout(noticeTimer);$('message').textContent=message;$('message').classList.toggle('error',error)
 noticeTimer=setTimeout(()=>{$('message').textContent=''},error?7000:3000)
}
const problem=err=>notice(err?.message||'操作未完成。',true)
const storage=key=>{try{return JSON.parse(localStorage.getItem(key))}catch{return null}}
function persist(){
 clearTimeout(autoSave)
 if(!actor||busy||reviewing()||foreignDraft)return
 try{localStorage.setItem(stateKey,JSON.stringify(snapshot()));$('stored').textContent='已自动保存到此浏览器'}
 catch{$('stored').textContent='自动保存不可用 · 请导出方案'}
}
function storePresets(records){
 try{localStorage.setItem(presetKey,JSON.stringify(records));presets=records;return true}
 catch{notice('浏览器存储不足，方案未保存。请导出到本地。',true);return false}
}
function lock(message,hard=false){
 busy=!!message;$('busy').hidden=!busy;$('work').inert=busy
 document.querySelector('header').inert=busy
 $('busyText').textContent=message||'';$('retry').hidden=!hard
 document.querySelector('.spinning').hidden=hard
}
function failure(e){
 lock(/WebGL/i.test(e?.message??'')?'此浏览器未能启用 WebGL，无法显示真实 Alan。请使用支持硬件加速的 Chrome 或 Safari。':e?.message||'载入失败，请检查访问权限后重试。',true)
 if(inVideo)characterFallback($('busy'))
 $('retry').onclick=()=>location.reload()
}
function timeline(s){
 sequenceView?.update(s);syncVoice(tab==='capture'?{...s,speed:s.speed*(captureStudio?.previewRate()??1)}:s);captureStudio?.frame(s)
 const t=s.time.toFixed(2),duration=s.duration
 $('time').textContent=t+' / '+duration.toFixed(2)+' s'
 $('timebar').max=duration;$('timebar').value=s.time
 $('scrub').style.setProperty('--t',s.time/duration*100+'%')
 if(previousFrame?.playing!==s.playing){
  $('play').replaceChildren(icon(s.playing?'pause':'play'))
  $('play').title=s.playing?'暂停':'播放';$('play').setAttribute('aria-label',$('play').title)
  if(!s.playing&&previousFrame?.playing&&!touchBase){persist();queueMicrotask(()=>{if(!busy&&!touchBase)renderPanels()})}
 }
 if(previousFrame?.duration!==duration){
  $('ruler').replaceChildren()
  for(let i=0;i<=4;i++){
   const n=document.createElement('span');n.textContent=Number((duration*i/4).toFixed(2))+'s';$('ruler').append(n)
  }
 }
 previousFrame=s
}
function renderMarkers(){
 const s=get();$('markers').replaceChildren()
 for(const k of s.keyframes){
  const b=button('',()=>seek(k.time));b.style.left=k.time/s.duration*100+'%'
  b.title=k.time.toFixed(2)+' 秒';b.setAttribute('aria-label','定位到 '+b.title);$('markers').append(b)
 }
}
function sync(){
 const s=get(),model=manifest.models[s.quality]
 $('qualityBadge').textContent=(s.quality==='v112'?'V11.2':'V11.3')+' · '+qualityNames[s.quality]
 $('stats').textContent=model.triangles.toLocaleString('en-US')+' 三角面  ·  '+model.bones+' 骨骼  ·  '+model.morphs+' 面部通道'
 const hold=reviewing()
 $('undo').disabled=hold||!stateHistory.canUndo;$('redo').disabled=hold||!stateHistory.canRedo
 $('save').disabled=$('publish').disabled=$('loop').disabled=$('key').disabled=hold
 for(const id of ['tools','steps','sequence'])$(id).inert=hold
 $('work').dataset.review=session.review?.mode||''
 $('compare-badge').hidden=!hold
 $('compare-badge').value=hold?(session.review.mode==='after'?'B · 建议预览':'A · 原工程'):''
 document.querySelector('footer a').inert=hold
 $('clip').textContent=s.motion?label(MOTIONS,s.motion):label(POSES,s.pose)
 mark($('loop'),s.loop);mark($('orbit'),turntable)
 timeline(s);renderMarkers();sequenceView?.render(s);stage.schedule()
}
function seek(t){
 actor.pause();actor.seek(t);sync();persist();renderPanels()
}
function saveEdit(before,redraw=true,committed=false){
 if(reviewing())throw Error('请先接受或拒绝当前建议。')
 if(!committed){
  try{session.sync(get(),names[tab]+' · 手动编辑')}
  catch(e){void actor.restoreState(before.state);problem(e);sync();renderPanels();return}
 }
 stateHistory.remember(before);sync()
 clearTimeout(autoSave);autoSave=setTimeout(persist,150)
 if(redraw)renderPanels()
}
function manual(commands,summary,before=snapshot()){
 if(reviewing()||busy)return
 try{
  session.sync(before.state,'定位编辑帧')
  const doc=session.human(Array.isArray(commands)?commands:[commands],summary)
  void actor.restoreState(doc.state).catch(problem)
  saveEdit(before,true,true)
 }catch(e){
  void actor.restoreState(before.state);sync();renderPanels();problem(e)
 }
}
function apply(patch,{live=false,keyed=false}={}){
 if(reviewing())return
 const s=get(),before=snapshot()
 try{
  if(keyed&&(s.keyframes.length||s.timeline)){actor.pause();void actor.restoreState(applyFramePatch({...s,playing:false},patch)).catch(problem)}
  else void actor.restoreState(normalizeState({...s,...patch})).catch(problem)
  if(live){stage.schedule();return}
  saveEdit(before)
 }catch(e){problem(e)}
}
function liveStart(){if(!touchBase)touchBase=snapshot()}
function liveEnd(commands){
 if(!touchBase)return
 if(Array.isArray(commands)&&commands.length){
  const before=touchBase;touchBase=null
  manual(commands,'画布 · '+joint,before);return
 }
 const addedIK=Object.keys(sampleState(get()).targets).length!==Object.keys(sampleState(touchBase.state).targets).length
 saveEdit(touchBase,false);touchBase=null
 if(addedIK||get().keyframes.length||get().timeline||tab==='rig'){
  const focus=document.activeElement?.getAttribute('aria-label')
  renderPanels()
  if(focus)[...document.querySelectorAll('.slider input')].find(n=>n.getAttribute('aria-label')===focus)?.focus({preventScroll:true})
 }
}
function change(fn,redraw=true){
 const before=snapshot()
 try{fn();saveEdit(before,redraw)}catch(e){problem(e)}
}
function lights(patch,live=false){
 const before=snapshot();light=safeLight({...light,...patch});stage.lightSetup(light)
 if(!live)saveEdit(before)
}
async function run(message,operation){
 if(busy||reviewing())return
 const before=snapshot();lock(message);stage.suspend(true)
 try{await operation(before);session.sync(get(),'工作室 · '+message.replace(/…$/,''))}
 catch(e){problem(e)}
 finally{lock('');stage.suspend(false);sync();renderPanels();persist()}
}
async function restore(rec){
 const p=readProject(rec,manifest)
 openSession(p.state,p.collaboration)
 await actor.restoreState(p.state)
 recordScene(p.state,p.collaboration,'恢复工程');takes=p.takes??[]
 light=safeLight(rec.light);stage.lightSetup(light)
}
function switchLOD(quality){
 if(quality===get().quality)return
 void run('正在校验并切换模型…',async before=>{
  if(before.state.quality!=='v112')lastQuality=before.state.quality
  try{await actor.setQuality(quality)}catch(e){await actor.restoreState(before.state);throw e}
  stateHistory.remember(before)
  notice(quality==='v112'?'已回到 V11.2 · 保留当前镜头与时间':'已切换至 V11.3 · '+qualityNames[quality])
 })
}
function travel(undo){
 if(!busy)void run('正在恢复…',before=>stateHistory.apply(undo,before,restore))
}
function saveAs(kind='character'){
 if(reviewing())return
 if(kind==='motion'&&!hasMotion(get())){notice('请先选动作或添加关键帧。');return}
 saveKind=kind;$('saveTitle').textContent='保存'+kindNames[kind]
 $('presetName').value=(kind==='character'?'Alan':kindNames[kind])+' · '+(presets.length+1)
 $('save-dialog').showModal();$('presetName').select()
}
function confirmSave(e){
 e.preventDefault()
 try{
  const preset={...snapshot(),...createPreset(saveKind,$('presetName').value,snapshot().state)}
  if(presets.length>=100)throw Error('已保存 100 个预设，请先删除不需要的方案。')
  if(storePresets([preset,...presets])){notice('已保存「'+preset.name+'」');renderPanels()}
 }catch(e){problem(e)}
 $('save-dialog').close()
}
function recall(p){
 void run('正在恢复'+kindNames[p.kind]+'…',async before=>{
  await restorePreset(before,p)
  stateHistory.remember(before);notice('已恢复「'+p.name+'」')
 })
}
async function restorePreset(before,p){
 if(p.kind==='character')return restore(p)
 const next=applyPreset(before.state,p)
 const metadata=p.kind==='motion'?{...session.metadata(),scene:p.collaboration?.scene??{}}:session.metadata()
 openSession(next,metadata)
 await actor.restoreState(next)
 recordScene(next,metadata,'恢复'+kindNames[p.kind])
}
function forget(p){
 if(confirm('从此浏览器删除「'+p.name+'」？')&&storePresets(presets.filter(k=>k!==p)))renderPanels()
}
function download(blob,title){
 const link=document.createElement('a');link.download=title;link.href=URL.createObjectURL(blob)
 document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(link.href),45000)
}
function saveJSON(value,name){download(new Blob([JSON.stringify(value,null,2)],{type:'application/json'}),name+'.json')}
async function pack(){
 if(!/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(releaseVersion)){notice('版本号示例：1.2.0',true);return}
 await run('正在校验原模型、角色和独立动画…',async()=>{
  actor.pause()
  const {exportReleaseZIP}=await import('../../packages/alan-character-export/index.mjs')
  const fps=get().timeline?.fps
  const buffer=await exportReleaseZIP(actor,{version:releaseVersion,sceneData:session.scene,fps:[12,24,30,60].includes(fps)?fps:30})
  download(new Blob([buffer],{type:'application/zip'}),'Alan-'+releaseVersion+'-'+get().quality+'-release.zip')
  notice('离线包已生成。该文件含原始模型，请妥善保管。')
 })
}
async function exportGLB(animation){
 if(animation&&!hasMotion(get())){notice('请先在动作区选动作，或添加关键帧。');return}
 await run('烘焙动画并校验 GLB…',async()=>{
  actor.pause()
  const api=await import('../../packages/alan-character-export/index.mjs')
  const buffer=await (animation?api.exportAnimationGLB(actor,{sceneData:session.scene}):api.exportCharacterGLB(actor,{sceneData:session.scene}))
  const report=await api.inspectRelease(buffer)
  download(new Blob([buffer],{type:'model/gltf-binary'}),'Alan-'+get().quality+'-'+(animation?'animation':'character')+'.glb')
  notice('已校验 GLB · SHA-256 '+report.sha256.slice(0,12)+'…')
 })
}
async function importAsset(file){
 if(!file)return
 await run('正在校验本地文件…',async before=>{
  if(/\.zip$/i.test(file.name)){
   if(file.size>70*1024*1024)throw Error('离线包不得超过 70 MiB。')
   const {restoreReleaseZIP}=await import('../../packages/alan-character-export/index.mjs')
   const {manifest:info,sha256:hash}=await restoreReleaseZIP(actor,await file.arrayBuffer())
   recordScene(get(),{scene:info.sceneData},'载入离线包');takes=[]
   stateHistory.remember(before)
   notice('已恢复 '+(info.characterId||'Alan')+' · '+(info.version||'旧版发布包')+' · SHA-256 '+hash.slice(0,10)+'…')
   return
  }
  if(file.size>32*1024*1024)throw Error('仅支持 32 MiB 以内的已授权角色文件。')
  if(file.name.toLowerCase().endsWith('.json')){
   if(file.size>2*1024*1024)throw Error('方案文件过大。')
   const data=JSON.parse(await file.text())
   const p=readProject(data,manifest)
   if(p.kind&&p.kind!=='character')await restorePreset(before,p)
   else await restore(p)
  }else{
   const buffer=await file.arrayBuffer(),sha=await sha256(buffer)
   const tier=Object.keys(manifest.models).find(q=>manifest.models[q].sha256===sha)
   if(tier)await actor.setQuality(tier)
   else{
    const {restoreRelease}=await import('../../packages/alan-character-export/index.mjs')
    const receipt=await restoreRelease(actor,buffer)
    if(receipt.kind!=='animation')recordScene(get(),{scene:receipt.sceneData},'载入 GLB')
    else recordScene(get(),{scene:{},locks:session.document.locks},'载入独立动画')
    takes=[]
   }
  }
  stateHistory.remember(before);notice('校验通过，已载入角色。')
 })
}
async function screenshot(){
 try{download(await stage.snapshot(),'Alan-'+get().quality+'.png');notice('已生成高清 PNG。')}
 catch(e){problem(e)}
}
function drawer(v,hide=false){
 side=v;collapsed=hide;$('work').dataset.side=v;$('work').classList.toggle('collapsed',hide)
 for(const btn of document.querySelectorAll('[data-side] button[data-side]'))mark(btn,btn.dataset.side===v)
 if(isPhone())mark($('toggle-sequence'),v==='sequence'&&!hide)
 $('expand').setAttribute('aria-label',hide?'展开面板':'收起面板')
}
function selectTab(v){
 if(reviewing())return
 const old=tab;tab=v;drawer(v==='director'?'inspector':'library')
 $('work').dataset.tab=v
 const mobileLabels=v==='director'?['场景与锁定','导演','分轨']:v==='capture'?['参考视频','分析与审阅','分轨']:['选择','调整','分轨']
 ;[...$('drawer').querySelectorAll('[data-side]')].forEach((b,i)=>{b.textContent=mobileLabels[i]})
 for(const b of $('tools').children)mark(b,b.dataset.tab===tab)
 for(const [i,b] of [...$('steps').children].entries())mark(b,i===(tab==='model'?0:tab==='assets'?4:tab==='wardrobe'?1:2))
 if(sequenceView&&v!=='director')sequenceView.choose(({wardrobe:'wardrobe',face:'face',rig:'hands',motion:'body'})[tab]||'body',true)
 if(old!==tab){
  if(old==='director')director.cancel()
  if(old==='capture')captureStudio.leave()
  if(v==='capture')captureStudio.enter()
  $('library').scrollTop=$('inspector').scrollTop=0
  if(tab==='rig'){
   rig=true;actor.pause();turntable=false;stage.setOrbit(false);joint='LeftHand';stage.useRig(true,joint)
  }else if(rig){rig=false;stage.useRig(false,joint)}
  if(tab==='face'){actor.pause();stage.focus('front',true)}
  else if(old==='face'&&tab!=='render')stage.focus('front',false)
 }
 sync();renderPanels()
}
function renderPanels(){
 const rev=++savedRevision
 if(tab==='director'){director.render();return}
 if(tab==='capture'){captureStudio.render();return}
 const tasks=[]
 const advance=()=>{
  if(rev!==savedRevision||busy||!tasks.length)return
  const {canvas,id,key,look}=tasks.shift()
  if(canvas.isConnected){
   try{
    stage.thumbnail(canvas,'front',true,id,look)
    if(faceImages.size>=24)faceImages.delete(faceImages.keys().next().value)
    const stored=canvas.cloneNode(false)
    stored.getContext('2d').drawImage(canvas,0,0);faceImages.set(key,stored)
   }catch{canvas.hidden=true}
  }
  if(tasks.length)requestAnimationFrame(advance)
 }
 const thumb=(canvas,angle='quarter',portrait=true,id)=>{
  if(id){
   const {quality,wardrobe,material}=actor.getFrame()
   const key=JSON.stringify([quality,wardrobe,material,light,id])
   const hit=faceImages.get(key)
   if(hit){canvas.getContext('2d').drawImage(hit,0,0);canvas.dataset.rendered='true';return}
   tasks.push({canvas,id,key,look:{wardrobe,material}});return
  }
  requestAnimationFrame(()=>{
   if(rev!==savedRevision||busy||!canvas.isConnected)return
   try{stage.thumbnail(canvas,angle,portrait)}catch{canvas.hidden=true}
  })
 }
 panels({
  library:$('library'),inspector:$('inspector'),actor,manifest,light,tab,joint,rig,activity,group,side,
  lastQuality,presets,kindNames,s:sampleState(get()),raw:get(),liveStart,liveEnd,
  apply,manual,locks:session.document.locks,toggleLock:director.toggleLock,lights,change,switchLOD,saveAs,recall,forget,selectTab,seek,drawer,notice,thumb,
  chooseActivity(v){activity=v;group='';renderPanels()},
  chooseGroup(v){group=v;renderPanels()},
  setRig,openSequence:()=>openSequence(true),schedule:()=>stage.schedule(),search,filter:v=>{search=v},
  gripValue:(part,digit)=>actor.getGrip(part,digit),
  copyPose(){const {pose,bones,targets}=sampleState(get());poseCopy=structuredClone({pose,bones,targets});notice('已复制姿势。');renderPanels()},
  pastePose(){if(poseCopy)apply({...structuredClone(poseCopy),motion:null,playing:false},{keyed:true})},
  hasPose:!!poseCopy,releaseVersion,setVersion:v=>{releaseVersion=v},
  focus:(name,v)=>stage.focus(name,v),saveJSON,snapshot,exportGLB,pack,screenshot,
  pick:()=>$('file').click(),isPhone:isPhone()
 })
 if(tasks.length)requestAnimationFrame(advance)
}
function setup(){
 if(inVideo)characterReturn()
 document.querySelectorAll('[data-icon]').forEach(b=>b.prepend(icon(b.dataset.icon)))
 for(const k of path){const b=button(names[k],()=>selectTab(k),k==='capture'?'captureStudio':k);b.dataset.tab=k;$('tools').append(b)}
 const avatarTool=button('AI 人物生成',()=>{if(!reviewing()){persist();location.assign('/avatar/')}},'model');
 $('tools').prepend(avatarTool);
 for(const [i,k] of ['model','wardrobe','face','save','assets'].entries()){
  const b=button(['选择角色','编辑外观','表情与动作','保存工程','发布'][i],()=>k==='save'?saveAs():selectTab(k))
  const n=document.createElement('span');n.textContent=i+1;b.prepend(n);$('steps').append(b)
 }
 for(const [key,title] of Object.entries({front:'正面',quarter:'45°',side:'侧面',back:'背面'})){
  const b=button(title,()=>stage.focus(key,faceClose));b.dataset.view=key;$('views').append(b)
 }
 $('save').onclick=()=>saveAs()
 $('publish').onclick=()=>{selectTab('assets');drawer('inspector')}
 $('undo').onclick=()=>travel(true);$('redo').onclick=()=>travel(false)
 $('cancel').onclick=()=>$('save-dialog').close()
 $('save-dialog').querySelector('form').onsubmit=confirmSave
 $('drawer').querySelectorAll('[data-side]').forEach(b=>b.onclick=()=>drawer(b.dataset.side))
 $('expand').onclick=()=>drawer(side,!collapsed)
 $('file').onchange=e=>{void importAsset(e.target.files[0]);e.target.value=''}
 $('rewind').onclick=()=>seek(0)
 $('play').onclick=()=>{
  const s=get()
  if(s.playing)actor.pause()
  else{if(s.time>=s.duration)actor.seek(0);actor.resume()}
  sync();persist()
 }
 $('loop').onclick=()=>apply({loop:!get().loop})
 $('toggle-sequence').onclick=()=>openSequence(isPhone()?side!=='sequence'||collapsed:$('work').classList.contains('hide-sequence'))
 $('key').onclick=()=>{
  const s=get();if(s.timeline){sequenceView.insert();return}apply(withFrame(s));notice('已记录 '+s.time.toFixed(2)+' s · 此后调整表情或骨骼将自动打帧。')
 }
 $('timebar').oninput=e=>{const t=+e.target.value;actor.pause();actor.seek(t);stage.schedule();timeline(get())}
 $('timebar').onchange=()=>seek(+$('timebar').value)
 $('lens').onclick=()=>stage.focus(currentAngle||'front',!faceClose)
 $('orbit').onclick=()=>{turntable=!turntable;stage.setOrbit(turntable);mark($('orbit'),turntable)}
 $('capture').onclick=screenshot;$('reset').onclick=()=>{turntable=false;stage.setOrbit(false);mark($('orbit'),false);stage.focus('front',false)}
 document.addEventListener('keydown',e=>{
  if(busy||document.querySelector('dialog[open]')||e.target.matches('input,select,textarea'))return
  if(reviewing()){
   if(e.key==='Escape'){e.preventDefault();if(tab==='capture')void captureStudio.reject().catch(problem);else director.reject()}
   else if(e.code==='Space'&&!e.target.matches('button')){e.preventDefault();$('play').click()}
   else if((e.metaKey||e.ctrlKey)&&['s','z'].includes(e.key.toLowerCase()))e.preventDefault()
   return
  }
  sequenceView?.shortcuts(e)
  if(e.defaultPrevented)return
  if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='z'){e.preventDefault();travel(!e.shiftKey)}
  else if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='s'){e.preventDefault();saveAs()}
  else if(e.code==='Space'&&!e.target.matches('button')){e.preventDefault();$('play').click()}
 })
 document.addEventListener('click',e=>{
  if(!e.target.closest('[data-bridge]')||!actor)return
  if(reviewing()){e.preventDefault();return}
  try{sessionStorage.setItem('alan-studio-scene-v1',JSON.stringify(session.scene));sessionStorage.setItem('alan-studio-bridge-v1',JSON.stringify(get()));persist()}
  catch{e.preventDefault();notice('浏览器禁止暂存，无法传递当前角色。',true)}
 })
}
function onAngle(a,f){
 currentAngle=a;faceClose=f;$('lens').textContent=f?'全身':'面部'
 for(const b of $('views').children)mark(b,b.dataset.view===a)
}
async function boot(){
 setup()
 manifest=await loadManifest('/private/manifest.json')
 let s=createState({quality:isPhone()?'low':'medium',expression:'smile',intensity:.85,pose:'present',time:.88})
 let restored=false
 const draft=storage(stateKey)
 if(draft){
  try{const rec=readProject(draft,manifest);session=openSession(rec.state,rec.collaboration);takes=rec.takes??[];s=rec.state;light=safeLight(rec.light);restored=true}
  catch{notice('旧草稿与当前版本不兼容，已载入默认角色。',true)}
 }
 presets=readPresets(storage(presetKey),manifest)
 session??=openSession(s)
 actor=await loadCharacter({manifest,state:s,quality:s.quality})
 sequenceView=sequence({get,apply,seek,notice,problem,scrub:t=>{actor.pause();actor.seek(t);timeline(get());stage.schedule()}})
 sequenceView.render(get())
 mark($('toggle-sequence'),!isPhone())
 stage=createStage({actor,canvas:$('model'),onFrame:timeline,onAngle,onError:failure,
  getScene:()=>session.scene,getPreviewRate:()=>tab==='capture'?(captureStudio?.previewRate()??1):1,onContact:(data,s)=>director?.contact(data,s),
  onProp:id=>{if(reviewing()||!session.scene.objects[id])return;director.pick(id);selectTab('director');drawer('library')},
  rigCallbacks:{notice,problem,begin:liveStart,end:(changed,commands)=>{
   if(changed)liveEnd(commands)
   else{touchBase=null;sync()}
  }},
  onJoint:name=>{
   setRig(true,name)
  }})
 director=createDirector({session,actor,stage,sequenceView,snapshot,saveEdit,manual,notice,problem,sync,renderPanels,drawer,
  seek,persist,saveJSON,run,joint:()=>joint,editJoint:name=>{selectTab('rig');setRig(true,name)},
  current:()=>tab==='director',stale:()=>foreignDraft,isPhone})
 captureStudio=createCapture({actor,session,stage,snapshot,saveEdit,notice,problem,sync,drawer,seek,persist,saveJSON,
  current:()=>tab==='capture',stale:()=>foreignDraft,isPhone,rememberTake:t=>{takes=normalizeTakes([...takes,t])},
  currentTakes:()=>takes,saveMotion:()=>saveAs('motion')})
 window.addEventListener('storage',e=>{
  if(e.key!==stateKey||!e.newValue)return
  foreignDraft=true
  $('stored').textContent='其他窗口已保存 · 此处暂停自动保存'
  director.cancel()
  notice('其他窗口已保存新版本。请导出本页工程备份，然后刷新加载新版本。',true)
  if(tab==='director')director.render()
  if(tab==='capture')captureStudio.render()
 })
 matchMedia('(orientation: landscape)').addEventListener('change',()=>drawer(side))
 stage.lightSetup(light);lock('')
 const requested=new URLSearchParams(location.search).get('studio')
 selectTab(path.includes(requested)?requested:'director')
 const avatarLink=document.createElement('a');avatarLink.href='/avatar/';avatarLink.textContent='图片生成角色 ↗';document.querySelector('footer')?.append(avatarLink);
 $('stored').textContent=restored?'已恢复本机草稿':'本机自动保存'
 window.addEventListener('pagehide',e=>{persist();if(!e.persisted){captureStudio.dispose();disposeVoice();stage.dispose()}})
}
if(import.meta.env.VITE_ALAN_AVATAR_GAUSSIAN_ONLY==='1'||(/^\/avatar(?:\/index\.html|\/)?$/.test(location.pathname) || new URLSearchParams(location.search).get('studio')==='image')){
 import('./image-avatar.mjs').then(({startImageAvatar})=>startImageAvatar()).catch(failure)
}else if(new URLSearchParams(location.search).get('studio')==='cloth'){
 import('./cloth-workbench.mjs').then(({startCloth})=>startCloth()).catch(failure)
}else boot().catch(failure)
