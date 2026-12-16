import {performanceCaptureOptions,verifyPerformanceCaptureCommands} from './capture-performance-scope.mjs'
import {icon} from './icons.mjs'
import {showCaptureEvidence,sourceClock} from './capture-inspector.mjs'
import {parseCaptureRepair} from './capture-take.mjs'
import {createCaptureReadiness} from './capture-readiness.mjs'
import {VISION_ASSETS} from '../../packages/alan-character-capture/pose.mjs'
import {compareRigPins} from '../../packages/alan-character-command/index.mjs'
const $=id=>document.getElementById(id)
const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n}
const tag=(id,text)=>{const n=el('h2',text);n.id=id;return n}
const cap=(v,a,b)=>Math.min(b,Math.max(a,v))
const fmt=t=>Number.isFinite(+t)?(+t).toFixed(2):'—'
const links=[[11,12],[11,13],[13,15],[12,14],[14,16],[11,23],[12,24],[23,24],[23,25],[25,27],[27,29],[29,31],[24,26],[26,28],[28,30],[30,32],[0,11],[0,12]]
const fingers=[1,5,9,13,17].flatMap(i=>[[0,i],[i,i+1],[i+1,i+2],[i+2,i+3]])
const labels={performance:'身体和双手 · 保留配音与口型',body:'全身',upper:'上半身',hands:'双手',face:'面部',all:'身体、手和面部'}
const MAX_SECONDS=30, MAX_SOURCES=4

export function createCapture(ui){
 const {actor,session,stage}=ui,L=$('library'),R=$('inspector')
 const display=$('capture-reference'),canvas=$('capture-points'),input=$('capture-input')
 let adaptive=true,observations=new Map(),importing=null
 const readiness=createCaptureReadiness({onChange:()=>render()})
 const takeEnabled=()=>readiness.ready&&ui.current()
 let sources=[],selected=0,samples=[],range=[0,0],mode='natural',part=new URLSearchParams(location.search).get('intent')==='performance'?'performance':'all',fps=12,mirror=false,cali=false,over=true,
   rate=1,angle='front',raw=null,origin=null,applied=null,report=null,job=null,phase='',percent=0,error='',position=NaN,
   focusPart='rightHand',focusStart=0,focusEnd=0,repairText='',strength=1,loading=false,sound=false,subject=null,selecting=false,drag=null
 const active=()=>sources[selected]
 const review=()=>session.review?.plan?.source==='capture'?session.review:null
 const button=(id,name,handler,cls='',glyph)=>{const n=el('button',undefined,cls);n.type='button';if(id)n.id=id;if(glyph)n.append(icon(glyph));n.append(name);
 n.onclick=()=>{try{Promise.resolve(handler()).catch(fail)}catch(e){fail(e)}};return n}
 const row=(label,x)=>{const n=el('label',undefined,'capture-row');n.append(el('span',label),x);return n}
 const sel=(id,options,value,change)=>{const n=el('select');n.id=id;for(const [v,l] of Object.entries(options)){const o=el('option',l);o.value=v;n.append(o)}n.value=value;n.onchange=()=>change(n.value);return n}
 const num=(id,value,min,max,step,fn)=>{const n=el('input');Object.assign(n,{id,type:'number',value,min,max,step});n.onchange=()=>fn(+n.value);return n}
 const check=(id,value,fn)=>{const n=el('input');Object.assign(n,{type:'checkbox',checked:value,id});n.onchange=()=>fn(n.checked);return n}
 const more=(label,...children)=>{const n=el('details');n.append(el('summary',label),...children);return n}
 const importVideo=()=>import('../../packages/alan-character-capture/video.mjs')
 const rangeOk=()=>Number.isFinite(range[0])&&Number.isFinite(range[1])&&range[0]>=0&&range[1]<=active()?.duration+.0001&&range[1]-range[0]>=.25&&range[1]-range[0]<=MAX_SECONDS+.0001
 function fail(e){error=e?.message||'操作未完成。';ui.problem(e);if(ui.current())render()}
 function setSource(i){
  if(job||review()||i<0||i>=sources.length)return
  display.pause();selected=i;const s=active();display.src=String(s.previewURL);display.load();$('capture-empty').hidden=true;
  range=[0,Math.min(s.duration,10)];subject=null;selecting=false;drag=null;raw=origin=applied=report=null;observations.clear();error='';position=NaN;paint();render()
 }
 async function addFiles(list){
  if(!takeEnabled()||job||review()||loading)return
  const files=Array.from(list).slice(0,MAX_SOURCES-sources.length);if(!files.length){if(list.length)throw Error('最多打开四个视频；请先移除一个。');return}
  const controller=new AbortController(),{signal}=controller
  importing=controller;loading=true;error='';render()
  try{
   const {openVideo}=await importVideo()
   for(const file of files){
    signal.throwIfAborted()
    if(!/\.(mp4|mov|webm|m4v)$/i.test(file.name)&&!/^video\//.test(file.type))throw Error('请选择 MP4、MOV 或 WebM。')
    if(file.size>768*1024*1024)throw Error('单个文件上限 768 MiB。请先裁出要捕捉的一段。')
    const s=await openVideo(file,{signal})
    if(signal.aborted||!takeEnabled()){s.dispose();return}
    sources.push({source:s,...s,previewURL:URL.createObjectURL(file),file})
    setSource(sources.length-1)
   }
  }catch(e){if(!signal.aborted)throw e}
  finally{if(importing===controller){importing=null;loading=false}if(ui.current())render()}
 }
 function remove(){
  if(job||review()||!active())return
  const [v]=sources.splice(selected,1);v.source.dispose();URL.revokeObjectURL(v.previewURL)
  if(sources.length)setSource(Math.min(selected,sources.length-1))
  else{display.removeAttribute('src');display.load();$('capture-empty').hidden=false;selected=0;raw=origin=applied=report=null;observations.clear();range=[0,0];paint();render()}
 }
 async function addSample(s){
  if(!takeEnabled()||job||review()||loading)return
  if(!/^\/capture-samples\/[a-z0-9.-]+$/.test(s.url))throw Error('示例地址不受支持。')
  const r=await fetch(s.url,{credentials:'same-origin'});if(!r.ok)throw Error('预览样片暂不可用。')
  await addFiles([new File([await r.blob()],s.url.split('/').at(-1),{type:'video/webm'})])
  if(s.angle)angle=s.angle
  if(part!=='performance'&&s.parts&&labels[s.parts])part=s.parts
  render()
 }
 input.onchange=e=>{void addFiles(e.currentTarget.files).catch(fail);e.currentTarget.value=''}
 const viewport=$('capture-source')
 viewport.ondragover=e=>{if(e.dataTransfer?.types.includes('Files')){
  e.preventDefault()
  if(takeEnabled()&&!job&&!review()&&!loading)viewport.dataset.drop='yes'
 }}
 viewport.ondragleave=()=>{delete viewport.dataset.drop}
 viewport.ondrop=e=>{e.preventDefault();delete viewport.dataset.drop;void addFiles(e.dataTransfer.files).catch(fail)}
 if(typeof ResizeObserver==='function'){const o=new ResizeObserver(paint);o.observe(viewport)}
 display.onloadedmetadata=paint
 display.onseeked=paint
 display.ontimeupdate=paint
 function closest(t){
  if(!raw?.length)return null
  let a=0,b=raw.length-1;while(a<b){const i=(a+b)>>1;if(raw[i].t<t)a=i+1;else b=i}
  return a&&Math.abs(raw[a-1].t-t)<Math.abs(raw[a].t-t)?raw[a-1]:raw[a]
 }
 function fit(w,h){
  const k=Math.min(w/display.videoWidth,h/display.videoHeight),pw=display.videoWidth*k,ph=display.videoHeight*k
  return {pw,ph,l:(w-pw)/2,t:(h-ph)/2}
 }
 const pointer=e=>{
  const b=canvas.getBoundingClientRect(),{pw,ph,l,t}=fit(b.width,b.height)
  return [cap((e.clientX-b.left-l)/pw,0,1),cap((e.clientY-b.top-t)/ph,0,1)]
 }
 const box=(a,b)=>({x:Math.min(a[0],b[0]),y:Math.min(a[1],b[1]),width:Math.abs(a[0]-b[0]),height:Math.abs(a[1]-b[1])})
 function selectSubject(){
  if(!display.videoWidth||job||review())return
  selecting=true;display.pause();actor.pause();canvas.classList.add('selecting');ui.notice('在原始视频上拖框选人，分析全段时使用这个固定选框。')
 }
 canvas.onpointerdown=e=>{if(!selecting)return;e.preventDefault();const p=pointer(e);drag=[p,p];canvas.setPointerCapture(e.pointerId);paint()}
 canvas.onpointermove=e=>{if(!drag)return;drag[1]=pointer(e);paint()}
 const clearPointer=()=>{drag=null;selecting=false;canvas.classList.remove('selecting');paint()}
 canvas.onpointercancel=clearPointer
 canvas.onpointerup=e=>{
  if(drag){const next=box(drag[0],pointer(e));if(next.width>=.08&&next.height>=.08){subject=next;ui.notice('已设置人物范围。人物运动时不要走出选框。')}else ui.notice('选框太小，请重试。',true)}
  clearPointer();render()
 }
 function paint(){
  if(!ui.current()||!canvas||!display.videoWidth)return
  const nearest=closest(display.currentTime)
  sourceClock(display.currentTime,nearest,!!raw?.length,observations.get(nearest?.t))
  const w=display.clientWidth,h=display.clientHeight;if(!w||!h)return
  const d=Math.min(devicePixelRatio||1,2)
  if(canvas.width!==Math.round(w*d)||canvas.height!==Math.round(h*d)){
    canvas.width=Math.round(w*d);canvas.height=Math.round(h*d)
  }
  const g=canvas.getContext('2d');if(!g)return;g.setTransform(d,0,0,d,0,0);g.clearRect(0,0,w,h)
  const fr=nearest,{pw,ph,l,t}=fit(w,h)
  const boxNow=drag?box(...drag):subject
  if(boxNow){g.strokeStyle='#fae185';g.lineWidth=2;g.setLineDash([5,4]);g.strokeRect(l+boxNow.x*pw,t+boxNow.y*ph,boxNow.width*pw,boxNow.height*ph);g.setLineDash([])}
  if(!over||!fr||Math.abs(fr.t-display.currentTime)>.22)return
  const lines=(points,edges,color)=>{
   if(!points?.length)return
   const xy=p=>[l+p.x*pw,t+p.y*ph];
   g.lineWidth=1.6;g.strokeStyle=color;g.fillStyle=color;g.beginPath()
   for(const [a,b] of edges){const p=points[a],q=points[b];if(!p||!q||(p.visibility??1)<.33||(q.visibility??1)<.33)continue
    g.moveTo(...xy(p));g.lineTo(...xy(q))
   }
   g.stroke()
   for(const p of points){if((p.visibility??1)<.33)continue;g.beginPath();g.arc(...xy(p),points.length>100?1:2,0,Math.PI*2);g.fill()}
  }
  lines(fr.pose?.landmarks,links,'#56f2dc')
  for(const hand of fr.hands??[])lines(hand.landmarks,fingers,'#fbbc70')
  if(fr.face?.landmarks)lines(fr.face.landmarks,[],'#caadff')
 }
 function frame(s){
  if(!ui.current()||!active()||!display.videoWidth||job)return
  const timing=review()?origin:applied
  if(!timing){display.controls=true;return}
  display.controls=false
  const expected=cap(timing[0]+s.time,timing[0],timing[1])
  const play=s.playing&&expected<timing[1]-.005
  if(Math.abs(display.currentTime-expected)>(play?.13:.028)&&(!Number.isFinite(position)||Math.abs(position-expected)>.012)){
   position=expected
   try{display.currentTime=expected}catch{}
  }
  if(play){if(display.playbackRate!==s.speed*rate)display.playbackRate=s.speed*rate;if(display.paused)display.play().catch(()=>{})}
  if(!play&&!display.paused)display.pause()
  paint()
 }
 async function step(dir){
  if(!active()||job)return
  actor.pause();display.pause()
  const {seekVideo,stepVideo}=await importVideo()
  const source=active().source
  await seekVideo(source,display.currentTime)
  const value=await stepVideo(source,dir)
  const t=typeof value==='number'?value:(value?.time??source.video?.currentTime)
  if(!Number.isFinite(t))throw Error('当前浏览器无法定位该帧。')
  if(review()||applied)ui.seek(cap(t-(origin??applied)[0],0,actor.duration))
  display.currentTime=t;paint()
 }
 async function show(mode){
  const r=review();if(!r)return
  r.mode=mode
  const s=mode==='after'?r.proposal.state:r.before.state
  await actor.restoreState({...s,time:cap(actor.getState().time,0,s.duration),playing:false})
  ui.sync();render()
 }
 async function settle(accept){
  const r=review();if(!r)return
  if(accept&&(ui.stale()||r.pins?.ok===false||r.validating))throw Error('建议过期、尚在检查，或会移动锁定的关节。')
  actor.pause()
  const t=actor.getState().time,d=session.settle(accept)
  await actor.restoreState({...accept?d.state:r.before.state,time:cap(t,0,(accept?d.state:r.before.state).duration),playing:false})
  if(accept){applied=origin;focusStart=0;focusEnd=Math.min(actor.duration,origin[1]-origin[0]);ui.rememberTake(r.take);ui.saveEdit(r.before,true,true);ui.notice('捕捉已写入可编辑时间轴。可继续编辑、撤销或导出。')}
  else{ui.sync();render();ui.notice('已拒绝建议，工程未改变。')}
  ui.persist()
 }
 function status(){
  const label=$('capture-progress-text'),bar=$('capture-progress')
  if(label)label.textContent=phase
  if(bar){bar.value=percent;bar.hidden=!job}
 }
 const recalc=()=>{
  if(repairText.trim()){
   const a=parseCaptureRepair(repairText,Math.min(actor.duration,origin[1]-origin[0]))
   focusPart=a.part;focusStart=a.start;focusEnd=a.end
  }
  return run(true)
 }
 async function run(local=false){
  if(job||session.review||ui.stale()||!active()||loading||(!local&&!takeEnabled()))return
  if(!rangeOk())throw Error('请选择 0.25–30 秒的有效区间。')
  if(local&&(!raw||!applied||!Number.isFinite(focusStart)||!Number.isFinite(focusEnd)||focusEnd<=focusStart||focusStart<0||focusEnd>actor.duration||focusEnd>origin[1]-origin[0]+.001))throw Error('先接受一次捕捉，再选有效的小段处理。')
  actor.pause();display.pause();ui.persist();error=''
  const before=ui.snapshot()
  const ctx=session.sync(before.state,'捕捉 · 保存起点')
  const files=active(),segment=local?origin:[...range],started=performance.now(),j=new AbortController();job=j;phase='加载本地推理模型…';percent=0;render()
  let engine,initializing=false
  try{
   if(!local){
    // Hand disambiguation uses body wrists even when only hand animation is requested.
    const parts=part==='face'?['face']:part==='hands'||part==='performance'?['body','hands']:part==='all'?['body','hands','face']:['body']
    const [{sampleVideo},{createVision}]=await Promise.all([importVideo(),import('../../packages/alan-character-capture/vision.mjs')])
    initializing=true
    engine=await createVision({parts,subject:subject??undefined,signal:j.signal,onProgress:p=>{if(!j.signal.aborted){phase='加载本地推理模型… '+(p?.message??p?.part??'');status()}}})
    initializing=false
    const frames=[];phase='检测逐帧关键点…';status()
    for await(const f of sampleVideo(files.source,{start:segment[0],end:segment[1],fps,maxWidth:fps>=20?960:720,signal:j.signal})){
     if(j.signal.aborted)throw j.signal.reason
     const row=await engine.detect(f.image,f.time)
     if(row)frames.push(row)
     percent=cap((f.time-segment[0])/(segment[1]-segment[0])*.92,0,.92)
     phase='检测逐帧关键点… 已处理 '+frames.length+' 帧 · '+fmt(f.time)+' 秒';status()
    }
    if(frames.length<2)throw Error('未取得足够的可解码帧。')
    raw=frames;origin=segment;observations.clear();report=null
   }
   phase='重定向骨骼，生成待审阅的分轨…';percent=.94;status()
   const {retargetCapture}=await import('../../packages/alan-character-capture/retarget.mjs')
   const editScope=local?{range:[focusStart,focusEnd],part:focusPart}:undefined
   const performance=part==='performance'?performanceCaptureOptions(ctx.state,segment[1]-segment[0],editScope):null
   const out=await retargetCapture(raw,{state:ctx.state,mode,parts:part==='all'?['body','hands','face']:part==='upper'?['body']:[part],
    adaptiveRetarget:adaptive,start:segment[0],end:segment[1],aspect:files.width/files.height,mirrored:mirror,neutral:!performance&&cali?{t0:segment[0],t1:segment[0]+.4}:false,
    strengths:{face:strength,hands:strength,body:strength},upperBody:part==='upper',angle,...editScope,...performance})
   if(performance)verifyPerformanceCaptureCommands(out.commands)
   if(j.signal.aborted||!ui.current())return
   if(ui.stale()||session.document.version!==ctx.version||session.document.hash!==ctx.hash)throw Error('工程已变化，建议未应用。请基于新版本重试。')
   if(!out.commands?.length)throw Error('没有有效的捕捉关键帧。请检查目标人物、光照和置信度。')
   const previewTime=local?focusStart:0
   const plan={source:'capture',commands:out.commands,summary:'视频捕捉 · '+(local?'仅重算 '+focusPart:labels[part]),previewTime}
   // Keep tracking labels transient. Never persist raw landmarks or inferred
   // digit samples in the editor's strict project/asset provenance schema.
   observations=new Map(out.frames.map(({t,handsStatus,handConfidence,wristStatus})=>[t,{handsStatus,handConfidence,wristStatus}]))
   report={...out.report,sampleCount:raw.length,elapsedMs:Math.round(performance.now()-started),mode,sourceRange:segment.slice(),referenceAngle:angle}
   const comparison=session.begin(plan,{...ctx,scope:out.scope},before)
   comparison.take={schema:1,version:'1.3.0',id:files.id,mode,part:local?focusPart:part,angle,timing:files.timing,sourceRange:segment.slice(),
    ...(local&&{localRange:[focusStart,focusEnd]}),fps,geometry:[files.width,files.height],frames:raw.length,
    vision:Object.fromEntries(Object.entries(VISION_ASSETS).filter(([k])=>k==='wasm'||(part==='all'||part===k||(part==='upper'&&k==='body')||(part==='hands'&&k==='body')||(part==='performance'&&['body','hands'].includes(k)))).map(([k,v])=>[k==='body'?'pose':k,v.sha256]))}

   comparison.validating=true
   if(ctx.locks.bones.length){
    const clipEnd=Math.min(ctx.state.duration,comparison.proposal.state.duration)
    const a=cap(local?focusStart:previewTime,0,clipEnd),b=cap(local?focusEnd:segment[1]-segment[0],a,clipEnd)
    const times=[...new Set([ctx.state.time,a,b,...Array.from({length:7},(_,i)=>a+(b-a)*(i+1)/8)])].filter(t=>t<=clipEnd)
    let max=0,ok=true
    for(const time of times){
     await actor.restoreState({...ctx.state,time,playing:false});const base=actor.getRig()
     await actor.restoreState({...comparison.proposal.state,time,playing:false})
     const p=compareRigPins(base,actor.getRig(),ctx.locks,.002);ok&&=p.ok;max=Math.max(max,...p.pins.map(x=>x.distance))
    }
    comparison.pins={ok,max}
   }
   comparison.validating=false
   await actor.restoreState({...comparison.proposal.state,time:previewTime,playing:false})
   percent=1;phase='捕捉完成 · 请审阅'
   ui.sync();ui.drawer('inspector')
  }catch(e){
   if(review())await settle(false)
   if(!j.signal.aborted){
    if(initializing)readiness.runtimeFailed()
    phase='分析未完成，未写入工程。';fail(e)
   }else phase='已取消，未写入工程。'
  }
  finally{engine?.close();if(job===j)job=null;if(ui.current())render()}
 }
 function card(label,details){const box=el('section',undefined,'capture-card');box.append(el('h3',label),el('p',details));return box}
 function render(){
  if(!ui.current())return
  const s=active(),r=review(),disable=!!job||!!r||loading
  const {status:readyState,message}=readiness.state,canImport=readiness.ready&&!disable&&sources.length<MAX_SOURCES
  input.disabled=!canImport
  const empty=$('capture-empty')
  empty.querySelector('strong').textContent=readiness.ready?'将视频拖到这里':readyState==='checking'?'正在检查捕捉资源':'暂不能选择视频'
  empty.querySelector('small').textContent=readiness.ready?'或在「参考视频」中选择文件':'确认本地检测资源后再读取视频'
  L.dataset.tab=R.dataset.tab='capture'
  L.replaceChildren(tag('capture-title','视频捕捉'),el('p','选一段单人视频，直接用动作驱动 Alan。视频只在此浏览器中解码和推理。','capture-muted'))
  const pick=button('capture-pick',sources.length?'添加参考视频':'选择参考视频',()=>input.click(),'primary capture-wide','folder')
  pick.disabled=!canImport
  const availability=el('p',message,'capture-muted');availability.id='capture-readiness'
  availability.setAttribute('role','status');availability.dataset.state=readyState
  L.append(availability,pick)
  if(['unavailable','invalid'].includes(readyState)){
   const retry=button('capture-check-retry','重试检测资源',checkResources,'capture-wide')
   retry.disabled=disable;L.append(retry)
  }
  if(readiness.ready)L.append(el('small','也可把文件拖到左侧画面。MP4 / MOV / WebM，按本机可解码格式。','capture-muted'))
  if(readiness.ready&&!s&&samples.length){
   L.append(el('h3','可直接试用的参考片'))
   for(const sample of samples){const b=button('capture-sample-'+sample.id,sample.label,()=>addSample(sample),'capture-wide','play');b.disabled=disable;L.append(b)}
  }
  if(s){
   const chosen=document.createElement('select');chosen.id='capture-source-select';chosen.setAttribute('aria-label','当前参考视频')
   sources.forEach((x,i)=>{const o=el('option',x.file.name);o.value=i;chosen.append(o)});chosen.value=selected
   chosen.onchange=()=>setSource(+chosen.value);chosen.disabled=disable
   const meta=el('output',s.width+' × '+s.height+' · '+fmt(s.duration)+' s'+(Number.isFinite(s.fps)?' · '+fmt(s.fps)+' fps 均值':'')+(s.codec?' · '+s.codec:''))
   const del=button('capture-remove','移除当前视频',remove,'','trash');del.disabled=disable
   L.append(chosen,meta,el('small',s.timing==='webcodecs-pts'?'WebCodecs · 解码器的原始呈现时间':'兼容解码 · 只保留已核验时间的帧，可能漏帧','capture-muted'))
   if(Number.isFinite(s.avOffset)&&Math.abs(s.avOffset)>.03)L.append(el('small','源音视频起点相差 '+fmt(Math.abs(s.avOffset))+' 秒；按原时间戳对齐。','capture-muted'))
   L.append(del)
   const sourceTools=el('div',undefined,'capture-inline')
   sourceTools.append(button('capture-frame-prev','前一帧',()=>step(-1)),button('capture-frame-next','后一帧',()=>step(1)))
   for(const b of sourceTools.children)b.disabled=!!job
   L.append(sourceTools)
   const pickPerson=button('capture-person','框选人物',selectSubject),clearPerson=button('capture-person-clear','清除选框',()=>{subject=null;clearPointer();render()})
   pickPerson.disabled=disable;clearPerson.disabled=disable||!subject
   const target=el('div',undefined,'capture-inline');target.append(pickPerson,clearPerson)
   L.append(target,row('显示关键点',check('capture-overlay',over,v=>{over=v;paint()})),row('参考视频声音',check('capture-audio',sound,v=>{sound=v;display.muted=!v})),row('预览倍速',sel('capture-speed',{'0.5':'0.5×',1:'1×','1.5':'1.5×'},rate,v=>{rate=+v;if(!review()&&!applied)display.playbackRate=rate})),row('参考拍摄角度',sel('capture-angle',{front:'正面',quarter:'45°',side:'侧面',back:'背面'},angle,v=>{angle=v})))
   const details=more('高级输入',row('按体型匹配姿势',check('capture-adaptive',adaptive,v=>adaptive=v)),row('源视频左右翻转',check('capture-mirror',mirror,v=>mirror=v)),row('开头 0.4 秒为中性表情',check('capture-neutral',cali,v=>cali=v)),row('分析采样率',sel('capture-rate',{8:'8 fps · 快速',12:'12 fps · 标准',20:'20 fps · 细节'},fps,v=>fps=+v)))
   if(disable)details.inert=true;L.append(details)
  }
  R.replaceChildren(tag('capture-next',r?'审阅捕捉结果':'分析与重定向'),el('p','相对深度与接触为估计值，不是测量。低置信和长期遮挡请逐段检查。','capture-muted'))
  const progress=el('progress');progress.id='capture-progress';progress.max=1;progress.value=percent;progress.hidden=!job
  const p=el('output',phase);p.id='capture-progress-text';p.setAttribute('role','status')
  R.append(progress,p);if(error)R.append(el('p',error,'capture-error'))
  if(r){
   const actions=el('div',undefined,'capture-inline')
   const before=button('capture-ab-a','A 原工程',()=>show('before')),after=button('capture-ab-b','B 捕捉结果',()=>show('after'))
   before.setAttribute('aria-pressed',String(r.mode==='before'));after.setAttribute('aria-pressed',String(r.mode==='after'));actions.append(before,after)
   const accept=button('capture-accept','接受并写入时间轴',()=>settle(true),'primary capture-wide','key')
   accept.disabled=r.validating||r.pins?.ok===false||ui.stale()
   if(r.pins?.ok===false)R.append(el('p','锁定关节偏差超过 2 mm，不能接受。可缩小范围或拒绝建议。','capture-error'))
   R.append(actions,accept,button('capture-reject','拒绝，不改工程',()=>settle(false),'capture-wide'))
  }else if(s){
   const settings=el('div',undefined,'capture-options');settings.inert=disable
   const endMax=s.duration
   const rangeRow=el('div',undefined,'capture-inline')
   rangeRow.append(row('起点（秒）',num('capture-start',Number(range[0].toFixed(3)),0,endMax,.01,v=>range[0]=v)),row('终点（秒）',num('capture-end',Number(range[1].toFixed(3)),0,endMax,.01,v=>range[1]=v)))
   settings.append(rangeRow,row('捕捉范围',sel('capture-part',labels,part,v=>{part=v;if(v==='performance'&&['face','gaze'].includes(focusPart))focusPart='rightHand';render()})),row('动作风格',sel('capture-mode',{faithful:'忠于原视频',natural:'自然优化',cartoon:'卡通演绎'},mode,v=>mode=v)))
   R.append(settings)
   if(part==='performance')R.append(el('p','只应用身体与双手分轨。原工程时长、配音、嘴型、表情与视线轨保持原样；只使用与现有角色时长重合的片段。','capture-muted'))
   const b=button('capture-analyze','分析并预览',()=>run(),'primary capture-wide','play');b.disabled=disable||!readiness.ready;R.append(b)
   if(job)R.append(button('capture-cancel','取消分析',()=>{job?.abort(new DOMException('已取消','AbortError'));phase='正在取消…';status()},'capture-wide'))
   if(applied&&raw){
    const phrase=el('input');Object.assign(phrase,{type:'text',maxLength:100,id:'capture-local-instruction',placeholder:'只优化 3–5 秒的右手动作',value:repairText})
    phrase.oninput=()=>repairText=phrase.value
    const section=more('只重新求解一个片段',row('中文指令（本地规则）',phrase),
      el('small','可留空直接使用时间和部位设置。不会放宽已有锁定。','capture-muted'),row('局部范围',sel('capture-local-part',{rightHand:'右手',leftHand:'左手',hands:'双手',...(part!=='performance'&&{face:'表情',gaze:'头部与视线'}),body:'身体'},focusPart,v=>focusPart=v)),
      row('开始（角色时间）',num('capture-local-start',focusStart,0,actor.duration,.01,v=>focusStart=v)),row('结束（角色时间）',num('capture-local-end',focusEnd,0,actor.duration,.01,v=>focusEnd=v)),
      row('优化强度',num('capture-strength',strength,0,1,.05,v=>strength=cap(v,0,1))),button('capture-recalculate','预览局部修复',recalc,'capture-wide'))
    section.inert=disable;R.append(section)
   }
  }else R.append(card('1 选择视频','优先选择单人、固定机位、光线清晰的片段。'),card('2 分析并对照','用原视频和真实 3D 角色共用的进度检查重定向。'),card('3 审阅、入轨、导出','接受后可改关键帧，沿用角色工作室的 GLB 和项目导出。'))
  if(report){
   const pre=el('pre',JSON.stringify(report,null,2));const block=more('置信度与几何检查报告',pre)
   R.append(showCaptureEvidence(report,{part,canSeek:!!r||!!applied,onSeek:t=>{
    actor.pause();display.pause();ui.seek(t);if(origin)display.currentTime=origin[0]+t
   }}))
   R.append(el('p',report.sampleCount+' 个视频帧 · '+(report.elapsedMs/1000).toFixed(1)+' 秒处理','capture-muted'),block)
   if(raw)R.append(button('capture-raw-export','导出原始关键点（仅本机）',()=>ui.saveJSON({schema:1,sourceRange:origin,report,frames:raw},'Alan-capture-landmarks'),'capture-wide','download'))
  }
  const saved=ui.currentTakes().at(-1)
  if(saved&&!r&&!job){
   const note=more('工程里的捕捉来源',el('p','素材文件未保存。打开原视频即可再次分析；工程保留已接受的可编辑关键帧。'),
    el('p',fmt(saved.sourceRange[0])+'–'+fmt(saved.sourceRange[1])+' 秒 · '+saved.frames+' 个源帧'),
    button('capture-save-motion','保存为动作预设',ui.saveMotion,'capture-wide','save'))
   R.append(note)
  }
  paint()
 }
 let catalogRequested=false
 async function checkResources(){
  error='';await readiness.check()
  if(!takeEnabled()||catalogRequested)return
  catalogRequested=true
  try{
   const response=await fetch('/capture-samples/catalog.json',{credentials:'same-origin',redirect:'error'})
   if(response.ok){const rows=await response.json();if(Array.isArray(rows))samples=rows}
  }catch{}
  if(ui.current())render()
 }
 function enter(){
  $('capture-source').hidden=false;stage.focus('front',false)
  void checkResources();render()
 }
 function leave(){
  readiness.leave()
  display.pause();clearPointer()
  const reason=new DOMException('离开视频捕捉','AbortError')
  importing?.abort(reason);job?.abort(reason);$('capture-source').hidden=true
 }
 function dispose(){leave();for(const s of sources){s.source.dispose();URL.revokeObjectURL(s.previewURL)}sources=[]}
 return {render,enter,leave,frame,previewRate:()=>rate,reject:()=>settle(false),dispose}
}
