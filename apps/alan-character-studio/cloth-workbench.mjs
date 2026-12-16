import './cloth-workbench.css'
import {inVideo,characterReturn,characterFallback} from './video-entry.mjs'
import markup from './cloth-workbench.html?raw'
import {loadManifest,loadCharacter} from '../../packages/alan-character-sdk/index.mjs'
import {createG4Cloth} from '../../packages/alan-cloth/g4.mjs'
import {MATERIALS} from '../../packages/alan-cloth/materials.js'
import {contactPose} from '../../packages/alan-cloth/contact-take.mjs'
import {settings,readReview,writeReview,frameCount,rangeOf,FPS,materials} from './cloth-review.mjs'
import {createStage} from './stage.mjs'
import {readProject,stateKey} from './projects.mjs'
import {icon} from './icons.mjs'

const el=id=>document.getElementById('cloth-'+id)
const set=(id,s)=>{el(id).textContent=s}
const modes={a:'off',b:'simple',c:'xpbd'}
const tips={
 a:'A · 只看原始蒙皮。逐帧观察手腕与衣物的接触。',
 b:'B · 只投影衣料接触点，不给衣料添加惯性。',
 c:'C · 播放看布料形变。暂停切换 A / B / C，对比同一帧。'
}
const labels={a:'A · 蒙皮',b:'B · 投影',c:'C · XPBD'}
const layers={off:'',mesh:'显示参与计算的衣片网格。',depth:'青 → 红：粒子穿入碰撞体 0–5 mm。与上方腕部球体测量方法不同。',contacts:'红色为接触区，青色为未接触区。使用人体与手部的近似碰撞体。',strain:'青 → 红：局部应变 0–30%，超过 30% 显示红色。'}
const pressed=(el,v)=>el.setAttribute('aria-pressed',String(v))
const select=(name,v)=>document.querySelectorAll('[data-set-'+name+']').forEach(b=>pressed(b,b.getAttribute('data-set-'+name)===v))
const mm=n=>Number.isFinite(n)?n.toFixed(2)+' mm':'—'
const tick=()=>new Promise(requestAnimationFrame)
function download(name,data){
 const blob=data instanceof Blob?data:new Blob([JSON.stringify(data,null,2)],{type:'application/json'})
 const a=document.createElement('a')
 a.download=name;a.href=URL.createObjectURL(blob);a.click()
 setTimeout(()=>URL.revokeObjectURL(a.href),60000)
}

export async function startCloth(){
 const html=document.createElement('template')
 html.innerHTML=markup
 document.title='Alan 3D · 服装物理'
 document.body.classList.add('cloth-app')
 document.body.replaceChildren(html.content)
 if(inVideo){
  characterReturn()
  document.querySelector('a[href="/blender-evidence/"]')?.remove()
 }
 for(const b of document.querySelectorAll('[data-glyph]'))b.prepend(icon(b.dataset.glyph))
 const canvas=el('model'),layout=el('layout')
 let p=settings(location.search,matchMedia('(max-width:735px)').matches)
 let source=null,manifest,actor,stage,cloth,run=0,frame=-1,playing=false,loading=false,disposed=false,timer
 let lastDraw=-1,rendered=null,lastStats,loopOpen=false
 let records=new Map()
 const message=(text,ms=3000)=>{
  clearTimeout(timer);el('note').hidden=!text;set('note',text)
  if(ms)timer=setTimeout(()=>el('note').hidden=true,ms)
 }
 const error=e=>message(e?.message||'操作未完成',5500)
 function failure(e){
  stop();run++
  el('startup').hidden=false;layout.inert=false
  el('startup').querySelector('.spinning').hidden=true
  el('startup').querySelector('span').textContent=/WebGL/i.test(e?.message??'')?
   (inVideo?'此浏览器无法启动 WebGL。请使用支持硬件加速的浏览器。':'此浏览器无法启动 WebGL。请使用支持硬件加速的浏览器，或在顶部查看 Blender 渲染。'):
   e?.message||'无法载入 G4，请核对私有访问权限。'
  const retry=el('startup').querySelector('button')
  retry.hidden=false;retry.onclick=()=>location.reload()
  if(inVideo)characterFallback(el('startup'))
  el('panel').inert=el('controls').inert=true
 }
 function updateClock(){
  const end=frameCount(p,source)-1
  el('scrub').max=end;el('scrub').value=p.frame
  set('clock',(p.frame/FPS).toFixed(2)+' s  ·  '+p.frame+' 帧')
  set('duration',((source?.duration??4)).toFixed(2)+' s')
  const [a,b]=rangeOf(p,source)
  set('range',a+' – '+b+' 帧')
  const bar=el('loop-range')
  bar.hidden=!p.range;bar.style.left=a/end*100+'%';bar.style.width=(b-a)/end*100+'%'
  el('window').hidden=!loopOpen
  pressed(el('repeat'),loopOpen||!!p.range)
 }
 function stop(){
  playing=false;lastDraw=-1
  el('play').replaceChildren(icon('play'));el('play').setAttribute('aria-label','播放')
  set('rate','24 帧 / 秒 · 采样')
 }
 function refresh(){
  if(!lastStats)return
  const {maxWristPenetrationMm:after,rawWristPenetrationMm:before,maxStrain,contacts,maxDisplacementMm,particles,triangles,solveMs}=lastStats
  set('before',mm(before));set('after',mm(after))
  set('deflect',mm(maxDisplacementMm));set('points',Number.isFinite(contacts)?contacts:'—')
  set('strain',Number.isFinite(maxStrain)?(maxStrain*100).toFixed(1)+'%':'—')
  set('ms',solveMs.toFixed(1)+' ms')
  el('grade').classList.toggle('warn',after>2)
  set('grade',!Number.isFinite(after)?'未测量':after>2?'超过 2 mm':'目标 ≤ 2 mm')
  const scale=Math.max(before,after,10)
  el('a-bar').style.width=before/scale*100+'%'
  el('c-bar').style.width=after/scale*100+'%'
  set('info','原模型 '+manifest.models[p.model].triangles.toLocaleString()+' 三角面 · 衣片 '+triangles+' 三角面 / '+particles+' 粒子 · '+canvas.width+' × '+canvas.height+' px')
  set('label','G4  /  '+labels[p.mode])
  if(playing){
   const now=performance.now()
   if(lastDraw>0)set('rate',(1000/(now-lastDraw)).toFixed(1)+' fps · 实际')
   lastDraw=now
  }
  for(const [k,v] of Object.entries({frame,mode:p.mode,overlay:p.overlay,physics:p.physics,metrics:JSON.stringify(lastStats)}))canvas.dataset[k]=v
 }
 // A draw receipt is only published after WebGL has rendered the requested
 // fixed step. Rotating, taking a snapshot and inspecting overlays never tick time.
 function onFrame(){
  if(frame===p.frame&&lastStats&&!rendered&&canvas.dataset.overlay!==p.overlay)refresh()
  if(frame===p.frame&&rendered){
   refresh();const complete=rendered;rendered=null;complete()
  }
 }
 function record(stats){
  if(stats.maxWristPenetrationMm>2&&!records.has(frame)){
   const marker=document.createElement('i'),size=100/frameCount(p,source)
   marker.style.width=size+'%';marker.style.left=frame*size+'%'
   el('issues').append(marker)
  }
  records.set(frame,stats)
 }
 function frameState(i){
  const t=i/FPS
  const base=p.take==='draft'?source:p.take==='press'?contactPose(i,FPS):
   {motion:p.take,expression:'smile',intensity:.58}
  return {...base,time:Math.min(t,base.duration??4),quality:p.model,playing:false,
   material:{...base.material,roughness:(base.material?.roughness??1)*p.roughness}}
 }
 function configure(){
  cloth=createG4Cloth(actor,{quality:p.physics})
  cloth.setMode(modes[p.mode])
  for(const part of ['shirt','shorts'])cloth.setMaterial(part,p.fabric[part])
  cloth.setOverlay(p.overlay)
 }
 function discard(){
  cloth?.dispose();cloth=null;frame=-1
 }
 // Replay from frame zero on backward seeks and parameter changes. A continuous
 // press should yield exactly the same shape after a save/reload or a mode switch.
 async function seek(n,restart=false){
  if(disposed||loading)return
  const token=++run
  rendered?.();rendered=null
  const to=p.frame=Math.max(0,Math.min(Math.round(n),frameCount(p,source)-1))
  updateClock()
  if(restart){records=new Map();el('issues').replaceChildren()}
  if(restart||frame>to)discard()
  let batch=performance.now()
  while(frame<to){
   await actor.restoreState(frameState(frame+1))
   if(token!==run)return
   if(!cloth)configure()
   const started=performance.now(),stats=cloth.step(1/FPS)
   frame++
   lastStats={...stats,solveMs:performance.now()-started}
   record(lastStats)
   if(frame<to&&(p.physics==='high'||performance.now()-batch>32)){
    message('正在复算 · '+frame+' / '+to+' 帧',0)
    await tick()
    if(token!==run)return
    batch=performance.now()
   }
  }
  if(el('note').textContent.startsWith('正在复算'))message('')
  await new Promise(resolve=>{rendered=resolve;stage.schedule()})
 }
 function jump(n,restart=false){stop();void seek(n,restart).catch(failure)}
 async function play(){
  if(playing){stop();return}
  playing=true
  el('play').replaceChildren(icon('pause'));el('play').setAttribute('aria-label','暂停')
  while(playing&&!disposed){
   const [from,to]=rangeOf(p,source)
   const start=performance.now(),next=p.frame>=to||p.frame<from?from:p.frame+1
   await seek(next)
   if(!playing)break
   // Advance one source frame per drawn frame; under load slow down instead
   // of skipping collision states or increasing the physical time step.
   while(playing&&performance.now()-start<1000/FPS/p.rate-9)await tick()
  }
 }
 function view(){
  stage.focus(p.view,p.zoom==='waist'?'waist':p.zoom==='face')
  select('zoom',p.zoom)
 }
 function sliders(){
  const part=el('part').value
  const root=el('sliders');root.replaceChildren()
  for(const [key,[name,min,max,step,factor,unit]] of Object.entries(materials)){
   const label=document.createElement('label'),out=document.createElement('output'),input=document.createElement('input')
   const display=()=>out.value=Number((Number(input.value)*factor).toFixed(3))+' '+unit
   label.className='slider';label.append(name,out,input)
   input.type='range';input.min=min;input.max=max;input.step=step
   input.value=p.fabric[part][key]??MATERIALS[part][key]
   input.setAttribute('aria-label',name)
   input.oninput=display
   input.onchange=()=>{
    p.fabric[part][key]=Number(input.value)
    if(p.mode!=='c'){p.mode='c';choices()}
    jump(p.frame,true)
   }
   display();root.append(label)
  }
 }
 function choices(){
  select('mode',p.mode);select('overlay',p.overlay)
  set('instruction',tips[p.mode])
  el('press').hidden=p.take!=='press'
  el('slow').hidden=p.physics!=='high'||p.mode!=='c'
  set('legend',layers[p.overlay]);el('legend').hidden=p.overlay==='off'
  for(const [control,k] of Object.entries({quality:'model',take:'take',speed:'rate',physics:'physics',render:'render',roughness:'roughness'}))el(control).value=p[k]
  set('gloss',p.roughness.toFixed(2)+'×')
  el('skeleton').checked=p.skeleton
  stage.useRig(p.skeleton,'');stage.setResolution(p.render)
  sliders()
 }
 async function load(q,src){
  if(loading)return
  stop();++run;rendered?.();rendered=null
  loading=layout.inert=true
  discard()
  try{
   if(actor.getState().quality!==q.model){
    message('正在校验并切换 G4…',0)
    await actor.setQuality(q.model);message('')
   }
   p=q;source=src
   if(src)el('take').querySelector('[value="draft"]').disabled=false
  }catch(e){error(e)}
  finally{loading=layout.inert=false}
  choices();view()
  await seek(p.frame,true)
 }
 function bind(draft){
  el('play').onclick=()=>void play().catch(failure)
  el('press').onclick=()=>{p.zoom='waist';p.view='quarter';view();jump(48)}
  el('prev').onclick=()=>jump(p.frame-1)
  el('next').onclick=()=>jump(p.frame+1)
  el('scrub').oninput=()=>jump(+el('scrub').value)
  el('speed').onchange=()=>{p.rate=+el('speed').value}
  el('repeat').onclick=()=>{loopOpen=!loopOpen;updateClock()}
  el('clear').onclick=()=>{p.range=null;updateClock()}
  for(const [id,i] of [['in',0],['out',1]])el(id).onclick=()=>{
   const next=[...rangeOf(p,source)];next[i]=p.frame
   if(next[0]>=next[1])return message('终点应晚于起点。')
   p.range=next;updateClock()
  }
  for(const key of ['mode','overlay','view','zoom']){
   for(const b of document.querySelectorAll('[data-set-'+key+']'))b.onclick=()=>{
    p[key]=b.getAttribute('data-set-'+key)
    if(key==='view'||key==='zoom')return view()
    if(key==='overlay'){
     // The accumulated motion and post-solve metrics are unchanged.
     choices();cloth?.setOverlay(p.overlay);stage.schedule()
     return
    }
    choices();jump(p.frame,true)
   }
  }
  el('physics').onchange=()=>{p.physics=el('physics').value;choices();jump(p.frame,true)}
  el('render').onchange=()=>{p.render=el('render').value;stage.setResolution(p.render)}
  el('skeleton').onchange=()=>{p.skeleton=el('skeleton').checked;stage.useRig(p.skeleton,'')}
  el('quality').onchange=()=>void load({...p,model:el('quality').value},source).catch(failure)
  el('part').onchange=sliders
  el('default').onclick=()=>{p.fabric[el('part').value]={};sliders();jump(p.frame,true)}
  el('roughness').oninput=()=>set('gloss',Number(el('roughness').value).toFixed(2)+'×')
  el('roughness').onchange=()=>{p.roughness=+el('roughness').value;jump(p.frame,true)}
  let draftSource=draft
  el('take').querySelector('[value="draft"]').disabled=!draft
  el('take').onchange=()=>{
   const take=el('take').value
   void load({...p,take,range:null,frame:0},take==='draft'?draftSource:null).catch(failure)
  }
  el('photo').onclick=async()=>{
   if(frame!==p.frame)return message('请等待本帧计算结束。')
   stop()
   try{download('Alan-G4-'+p.mode+'-'+frame+'.png',await stage.snapshot())}catch(e){error(e)}
  }
  el('save').onclick=()=>download('Alan-G4-cloth.json',writeReview(p,source))
  el('log').onclick=()=>download('Alan-G4-measurements.json',{
   review:writeReview(p,source),measurement:'mm, wrist sphere vs garment triangles; not a full body test',
   samples:[...records].sort(([a],[b])=>a-b).map(([at,data])=>({frame:at,...data}))
  })
  el('open').onclick=()=>el('filename').click()
  el('filename').onchange=async e=>{
   const file=e.target.files[0];e.target.value=''
   if(!file)return
   try{
    if(file.size>3*1024*1024)throw Error('检查文件不得超过 3 MiB。')
    const doc=readReview(JSON.parse(await file.text()))
    if(doc.source){draftSource=doc.source;el('take').querySelector('[value="draft"]').textContent='文件工程 · 只读'}
    await load(doc.settings,doc.source)
   }catch(e){error(e)}
  }
  document.addEventListener('keydown',e=>{
   if(loading||layout.inert||e.target.matches('input,select,button,a,summary')||e.altKey||e.ctrlKey||e.metaKey)return
   if(e.code==='Space'){e.preventDefault();el('play').click()}
   else if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();jump(p.frame+(e.key==='ArrowLeft'?-1:1))}
  })
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()})
  window.addEventListener('pagehide',e=>{
   stop()
   if(!e.persisted){disposed=true;run++;rendered?.();discard();stage.dispose()}
  })
 }
 try{
  manifest=await loadManifest('/private/manifest.json')
  let draft
  try{
   const local=readProject(JSON.parse(localStorage.getItem(stateKey)),manifest)
   if(local.state.quality!=='v112')draft=local.state
  }catch{/* Absent or incompatible drafts do not block the built-in take. */}
  if(p.take==='draft'){
   if(draft){
    source=draft;p.model=source.quality;p.frame=Math.round(source.time*FPS)
   }else{p.take='press';message('本机没有兼容的 G4 工程，当前为合成样例。',5000)}
  }
  actor=await loadCharacter({manifest,state:frameState(0)})
  stage=createStage({actor,canvas,onFrame,onError:failure,onAngle:a=>select('view',a),
   onContact:()=>{},onProp:()=>{},onJoint:()=>{},getScene:()=>({}),rigCallbacks:{}})
  bind(draft);choices();view();stop()
  el('startup').hidden=true;layout.inert=false
  await seek(p.frame,true)
 }catch(e){failure(e)}
}
