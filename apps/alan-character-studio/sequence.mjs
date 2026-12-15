// One timebase for viewport, editor, export and SDK. Keep selection, zoom and
// clipboard out of the portable character state.
import {
 LANES,createTimeline,insertKey,keyValue,snap,moveItems,deleteItems,
 copyItems,pasteItems,setEase,selectRange,addClip,updateClip,trimClip,resizeTimeline
} from '../../packages/alan-character-timeline/index.mjs'
import {MOTIONS,sampleState} from '../../packages/alan-character-core/index.mjs'
import {icon} from './icons.mjs'

const labels={body:'身体',hands:'手指',face:'表情',speech:'口型',gaze:'视线',wardrobe:'服装'}
const easeLabels={smooth:'平滑',linear:'线性',hold:'保持',in:'缓入',out:'缓出'}
const names=Object.fromEntries(MOTIONS.map(m=>[m.id,m.label]))
const bound=(n,min,max)=>Math.max(min,Math.min(max,n))
const percent=(t,tl)=>(100*t/tl.duration)+'%'
const all=tl=>[...LANES.flatMap(l=>tl.tracks[l]),...tl.clips]
const byId=id=>document.getElementById(id)
const node=(tag,cls,text)=>{
 const n=document.createElement(tag)
 if(cls)n.className=cls
 if(text)n.textContent=text
 return n
}
const pressed=(button,on)=>button.setAttribute('aria-pressed',String(on))
const select=(label,entries,cb)=>{
 const el=node('select')
 el.title=label;el.setAttribute('aria-label',label)
 for(const [key,name] of Object.entries(entries))el.add(new Option(name,key))
 if(cb)el.onchange=()=>cb(el.value)
 return el
}
const btn=(title,id,fn,text)=>{
 const el=node('button')
 if(id)el.append(icon(id))
 if(text)el.append(text)
 el.title=title;el.setAttribute('aria-label',title);el.onclick=fn
 return el
}
function number(label,value,min,max,step){
 const el=node('input')
 Object.assign(el,{type:'number',min,max,step,value})
 el.title=label;el.setAttribute('aria-label',label)
 return el
}

export function sequence({get,apply,seek,notice,problem,scrub}){
 const section=byId('sequence'),bar=node('div','seq-bar'),scroller=node('div','seq-scroll')
 const board=node('div','seq-board'),grid=node('div','seq-grid'),ruler=node('div','seq-ruler')
 const cursor=node('div','seq-cursor'),ribbon=node('div','seq-labels'),hint=node('output','seq-hint')
 const lanes={},keys=Object.create(null),laneButtons={},corner=node('div','seq-corner')
 let selection=[],lane='body',clipboard,zoom=1,boxMode=false,drag=null,tl,menu
 let selectedClip=null,signature
 const guard=fn=>(...args)=>{try{return fn(...args)}catch(err){problem(err);render(get(),true)}}
 const snapshot=()=>{
  const s=get()
  return s.timeline||createTimeline({duration:s.duration,fps:30})
 }
 const commit=(next,at=get().time)=>{
  apply({timeline:next,time:snap(next,at),duration:next.duration,playing:false})
 }
 const selectNew=(before,next)=>{
  const existing=new Set(all(before).map(i=>i.id))
  selection=all(next).filter(i=>!existing.has(i.id)).map(i=>i.id)
 }
 const highlight=()=>{
  selectedClip=selection.length===1?tl.clips.find(c=>c.id===selection[0]):null
  for(const name of LANES){
   pressed(laneButtons[name],lane===name)
   lanes[name].classList.toggle('is-active',name===lane)
  }
  for(const item of grid.querySelectorAll('[data-item]'))pressed(item,selection.includes(item.dataset.item))
  const frame=LANES.flatMap(l=>tl.tracks[l]).find(k=>selection.includes(k.id))
  ease.disabled=!frame
  ease.value=frame?(Array.isArray(frame.ease)?'custom':frame.ease):''
  options.disabled=!selectedClip&&!frame
  copy.disabled=remove.disabled=!selection.length;paste.disabled=!clipboard
  hint.value=selection.length?'已选 '+selection.length:labels[lane]+'轨'
  add.textContent='＋'+labels[lane]+'帧'
  add.setAttribute('aria-label','插入'+labels[lane]+'关键帧')
 }
 function key(name=lane){
  lane=name
  const t=snapshot(),time=snap(t,get().time)
  const value=keyValue(name,sampleState(get(),time))
  const next=insertKey(t,name,time,value)
  selection=next.tracks[name].filter(k=>Math.abs(k.time-time)<1e-5).map(k=>k.id)
  commit(next,time)
  notice(labels[name]+'轨 · 已在第 '+Math.round(time*t.fps)+' 帧记录，后续编辑将自动打帧。')
 }
 function choose(name,selectOnly=false){
  if(name!==lane||selectOnly){lane=name;selection=[];highlight()}
 }
 function step(n){const t=snapshot();seek(snap(t,(Math.round(get().time*t.fps)+n)/t.fps))}
 const prev=btn('上一帧','prev',()=>step(-1)),next=btn('下一帧','next',()=>step(1))
 const add=btn('插入关键帧',null,guard(()=>key()),'＋身体帧')
 add.className='seq-add';add.id='add-key'
 const copy=btn('复制所选 (⌘/Ctrl C)','copy',guard(()=>{
  clipboard=copyItems(tl,selection)
  paste.disabled=false;notice('已复制，定位到新时间后点粘贴。')
 }))
 const paste=btn('粘贴到当前帧 (⌘/Ctrl V)','paste',guard(()=>{
  const updated=pasteItems(tl,clipboard,snap(tl,get().time))
  selectNew(tl,updated);commit(updated)
 }))
 const remove=btn('删除所选 (Delete)','trash',guard(()=>{
  const updated=deleteItems(tl,selection);selection=[];commit(updated)
 }))
 const ease=select('关键帧缓动',{'':'缓动',...easeLabels,custom:'自定义曲线'},guard(v=>{
  if(!v)return
  if(v==='custom'){options.click();return}
  commit(setEase(tl,selection,v))
 }))
 const options=btn('编辑片段或关键帧参数','adjust',guard(editSelection),'参数')
 options.id='edit-selection'
 const clips=select('选择要插入的动作',names)
 clips.value='explain'
 const insert=btn('从当前帧插入动作片段','plus',guard(()=>{
  const start=snap(tl,get().time)
  if(start>=tl.duration)throw Error('已到时间轴末尾，请先移到较早的帧。')
  const updated=addClip(tl,{motion:clips.value,start,duration:Math.min(2,tl.duration-start)})
  selectNew(tl,updated);lane='body';commit(updated,start)
 }),'片段')
 insert.id='add-clip'
 const box=btn('框选多个关键帧或片段','box',()=>{
  boxMode=!boxMode;pressed(box,boxMode);grid.classList.toggle('selecting',boxMode)
  if(boxMode)notice('从轨道空白处拖动框选。')
 })
 const length=number('工程时长（秒）',4,1,30,.1)
 length.onchange=guard(()=>{
  const n=Number(length.value)
  if(!Number.isFinite(n)||n<1||n>30){length.value=tl.duration;throw Error('工程时长应为 1 到 30 秒。')}
  if(n<tl.duration&&(get().keyframes.some(k=>k.time>n)||all(tl).some(k=>(k.time??k.start+k.duration)>n))){
   if(!confirm('缩短工程会裁掉此后的关键帧与片段，继续？')){length.value=tl.duration;return}
  }
  const updated=resizeTimeline(tl,n)
  apply({timeline:updated,duration:updated.duration,time:Math.min(updated.duration,get().time),
   keyframes:get().keyframes.filter(k=>k.time<=updated.duration),playing:false})
 })
 const zoomValue=node('output')
 function magnify(n){
  const pivot=(scroller.scrollLeft+scroller.clientWidth/2)/zoom
  zoom=bound(zoom*n,1,16);board.style.width=(zoom*100)+'%'
  scroller.scrollLeft=pivot*zoom-scroller.clientWidth/2
  zoomValue.textContent=zoom+'×';minus.disabled=zoom===1;plus.disabled=zoom===16
  if(tl)ticks()
 }
 const minus=btn('缩小时间轴','minus',()=>magnify(.5)),plus=btn('放大时间轴','plus',()=>magnify(2))
 const divide=()=>node('i','seq-rule')
 bar.append(prev,next,add,box,copy,paste,remove,divide(),ease,options,divide(),clips,insert,divide(),
  length,'秒',minus,zoomValue,plus,hint)
 section.append(bar,scroller);scroller.append(board);board.append(ribbon,grid)
 ribbon.append(corner);grid.append(ruler)
 for(const name of LANES){
  const line=node('div','seq-lane '+name)
  if(name==='body')line.dataset.tip='按左侧 ◇ 记录关键帧，或从上方添加动作片段'
  line.dataset.lane=name
  const label=node('div','seq-caption '+name)
  const chooseLane=btn('选择'+labels[name]+'轨',null,()=>choose(name,true),labels[name])
  chooseLane.dataset.choose=name
  const record=btn('添加'+labels[name]+'帧','key',guard(()=>key(name)))
  record.dataset.record=name
  label.append(chooseLane,record);laneButtons[name]=chooseLane;ribbon.append(label)
  lanes[name]=line;grid.append(line)
 }
 grid.append(cursor)
 function ticks(){
  const n=bound(Math.ceil(zoom*6),2,80)
  ruler.replaceChildren()
  for(let i=0;i<=n;i++){
   const t=snap(tl,tl.duration*i/n),el=node('span','',+t.toFixed(2)+'s')
   el.style.left=percent(t,tl);ruler.append(el)
  }
  grid.style.setProperty('--beat',100/n+'%')
 }
 function item(k,name,clip=false){
  const t=clip?k.start:k.time
  const title=(clip?names[k.motion]:labels[name])+' · '+(Math.round(t*tl.fps))+' 帧 · '+t.toFixed(2)+' 秒'
  const button=btn(title,null,e=>{
   if(e.detail!==0)return
   lane=name;selection=[k.id];seek(t);highlight()
  })
  button.dataset.item=k.id;button.style.left=percent(t,tl)
  if(clip){
   button.className='seq-clip'
   button.style.width=percent(k.duration,tl)
   button.append(node('span','',names[k.motion]+(k.loop?' ↻':'')))
   for(const side of ['left','right']){
    const edge=node('i','seq-edge '+side);edge.dataset.edge=side;button.append(edge)
   }

  }else{
   button.className='seq-key'
   button.dataset.ease=Array.isArray(k.ease)?'custom':k.ease
  }
  lanes[name].append(button);keys[k.id]=button
 }
 function render(s,force=false){
  const hash=JSON.stringify(s.timeline||[s.duration])
  if(!force&&signature===hash){highlight();return}
  signature=hash;tl=s.timeline||createTimeline({duration:s.duration,fps:30})
  length.value=tl.duration
  for(const id of Object.keys(keys))delete keys[id]
  for(const name of LANES)lanes[name].replaceChildren()
  for(const clip of tl.clips)item(clip,'body',true)
  for(const name of LANES)for(const k of tl.tracks[name])item(k,name)
  selection=selection.filter(id=>Object.hasOwn(keys,id))
  ticks();highlight();update(s)
 }
 function update(s){
  const fps=s.timeline?.fps??30
  const frame=Math.round(s.time*fps)
  cursor.style.left=percent(s.time,s)
  corner.textContent=frame+'f · '+fps
  corner.title='第 '+frame+' 帧 · '+fps+' 帧/秒'
 }
 const point=e=>{
  const r=grid.getBoundingClientRect()
  return {t:snap(tl,bound((e.clientX-r.left)/r.width,0,1)*tl.duration),x:e.clientX-r.left,y:e.clientY-r.top}
 }
 function selectAt(e){
  if(e.button!==0||!e.isPrimary||drag)return
  const el=e.target.closest('[data-item]'),id=el?.dataset.item
  const row=e.target.closest('[data-lane]')?.dataset.lane
  if(row)lane=row
  if(id&&(e.ctrlKey||e.metaKey||e.shiftKey)){
   selection=selection.includes(id)?selection.filter(k=>k!==id):[...selection,id];highlight();return
  }
  if(id&&(!selection.includes(id)||e.target.dataset.edge))selection=[id]
  if(!id)selection=[]
  const box=!!row&&!id&&(boxMode||e.shiftKey||e.pointerType==='mouse')
  const rect=node('div','seq-box');if(box){grid.append(rect);rect.hidden=true}
  const start=point(e)
  drag={...start,id,edge:e.target.dataset.edge,rect,box,pointer:e.pointerId,delta:0,changed:false}
  grid.setPointerCapture(e.pointerId)
  highlight()
  if(!id&&!box)scrub(start.t)
 }
 function move(e){
  if(!drag||e.pointerId!==drag.pointer)return
  const p=point(e),d=drag
  if(!d.changed&&Math.hypot(p.x-d.x,p.y-d.y)<4)return
  d.changed=true
  if(d.box){
   const y1=Math.min(d.y,p.y),y2=Math.max(d.y,p.y)
   Object.assign(d.rect.style,{left:Math.min(d.x,p.x)+'px',top:y1+'px',width:Math.abs(d.x-p.x)+'px',height:(y2-y1)+'px'})
   d.rect.hidden=false
   const top=grid.getBoundingClientRect().top
   const range=LANES.filter(l=>{const r=lanes[l].getBoundingClientRect();return r.top-top<=y2&&r.bottom-top>=y1})
   selection=range.length?selectRange(tl,range,Math.min(d.t,p.t),Math.max(d.t,p.t)):[]
   highlight();return
  }
  if(!d.id){scrub(p.t);return}
  const clip=selectedClip
  const diff=p.t-d.t
  d.preview=null
  try{
   d.preview=d.edge?trimClip(tl,clip.id,d.edge==='left'?clip.start+diff:clip.start,
    clip.start+clip.duration+(d.edge==='right'?diff:0)):moveItems(tl,selection,diff)
  }catch(err){hint.value=err.message;return}
  for(const k of all(d.preview)){
   if(!selection.includes(k.id))continue
   const t=k.time??k.start
   keys[k.id].style.left=percent(t,tl)
   if(k.motion)keys[k.id].style.width=percent(k.duration,tl)
   hint.value=Math.round(t*tl.fps)+'f'
  }
 }
 function end(e,cancel=false){
  if(!drag||e.pointerId!==drag.pointer)return
  const d=drag;drag=null;d.rect.remove()
  if(grid.hasPointerCapture(e.pointerId))grid.releasePointerCapture(e.pointerId)
  if(cancel){if(!d.id&&!d.box)seek(d.t);render(get(),true);return}
  if(d.changed&&d.id){
   if(d.preview){
    const k=all(d.preview).find(k=>k.id===d.id)
    commit(d.preview,k?.time??k?.start??get().time)
   }else render(get(),true)
  }else if(!d.changed){
   const item=all(tl).find(i=>i.id===d.id)
   if(item)selection=[item.id]
   seek(item?.time??d.t)
  }else if(!d.box)seek(get().time)
  highlight()
 }
 grid.onpointerdown=guard(selectAt);grid.onpointermove=guard(move)
 grid.onpointerup=guard(end);grid.onpointercancel=e=>end(e,true);grid.onlostpointercapture=e=>end(e,true)
 grid.ondragstart=e=>e.preventDefault()
 // Pointer capture routes the synthetic click to the grid, not always the clip.
 grid.ondblclick=guard(()=>{if(selectedClip)editSelection()})
 function editSelection(){
  const clip=selectedClip,frame=LANES.flatMap(l=>tl.tracks[l]).find(k=>selection.includes(k.id))
  if(!clip&&!frame)return
  const dialog=node('dialog','seq-dialog'),form=node('form')
  dialog.append(form)
  const close=()=>dialog.close()
  dialog.onclose=()=>{dialog.remove();menu=null;highlight()};menu=dialog
  const field=(label,input)=>{
   const line=node('label','line',label);line.append(input);form.append(line);return input
  }
  form.append(node('h2','',clip?names[clip.motion]+' · 片段参数':'自定义缓动 · '+selection.length+' 个项目'))
  let save
  if(clip){
   const loop=node('input');loop.type='checkbox';loop.checked=clip.loop
   const start=field('起点（秒）',number('起点',clip.start,0,tl.duration,'any'))
   const duration=field('长度（秒）',number('长度',clip.duration,1/tl.fps,tl.duration,'any'))
   const speed=field('播放速度',number('片段速度',clip.speed,.25,4,'any'))
   const input=field('淡入（秒）',number('淡入',clip.fadeIn,0,tl.duration,'any'))
   const output=field('淡出（秒）',number('淡出',clip.fadeOut,0,tl.duration,'any'))
   field('循环片段',loop)
   save=()=>updateClip(tl,clip.id,{start:+start.value,duration:+duration.value,loop:loop.checked,
    speed:+speed.value,fadeIn:+input.value,fadeOut:+output.value})
  }else{
   const canvas=node('canvas');canvas.width=520;canvas.height=170;form.append(canvas)
   const ctx=canvas.getContext('2d'),points=Array.isArray(frame.ease)?frame.ease:[.42,0,.58,1]
   const controls=points.map((p,i)=>{
    const slider=node('input')
    Object.assign(slider,{type:'range',min:0,max:1,step:.01,value:p})
    slider.oninput=plot;return field(['X1','Y1','X2','Y2'][i],slider)
   })
   function plot(){
    const [a,b,c,d]=controls.map(v=>+v.value)
    ctx.clearRect(0,0,520,170);ctx.beginPath();ctx.moveTo(5,165);ctx.lineTo(5+a*510,165-b*160)
    ctx.moveTo(515,5);ctx.lineTo(5+c*510,165-d*160);ctx.lineWidth=2;ctx.strokeStyle='#889fb9';ctx.stroke()
    ctx.beginPath();ctx.moveTo(5,165);ctx.bezierCurveTo(5+a*510,165-b*160,5+c*510,165-d*160,515,5)
    ctx.lineWidth=5;ctx.strokeStyle='#6befdc';ctx.stroke()
   }
   plot();save=()=>setEase(tl,selection,controls.map(v=>+v.value))
  }
  const buttons=node('div'),cancel=btn('取消',null,close,'取消'),ok=node('button','primary','应用')
  cancel.type='button';ok.type='submit'
  const error=node('p','seq-error')
  buttons.append(cancel,ok);form.append(error,buttons)
  form.onsubmit=e=>{
   e.preventDefault()
   try{const next=save();close();commit(next)}
   catch(err){error.textContent=err.message}
  }
  document.body.append(dialog);dialog.showModal()
 }
 function shortcuts(e){
  if(menu||!section.getClientRects().length||e.target.matches('input,textarea,select,[contenteditable]'))return
  if(e.metaKey||e.ctrlKey){
   const key=e.key.toLowerCase()
   if(key==='c'&&selection.length){e.preventDefault();copy.click()}
   if(key==='v'&&clipboard){e.preventDefault();paste.click()}
  }else if(e.key==='Delete'||e.key==='Backspace'){if(selection.length){e.preventDefault();remove.click()}}
  else if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();step(e.key==='ArrowRight'?1:-1)}
  else if(e.key==='Escape'){selection=[];highlight()}
 }
 magnify(1)
 function context(){
  const entries=all(tl).filter(i=>selection.includes(i.id))
  const tracks=LANES.filter(l=>tl.tracks[l].some(k=>selection.includes(k.id))||
   (l==='body'&&tl.clips.some(c=>selection.includes(c.id))))
  const range=entries.length?[Math.min(...entries.map(i=>i.time??i.start)),Math.max(...entries.map(i=>i.time??i.start+i.duration))]:null
  return {lane,tracks,range}
 }
 return {render,update,choose,context,shortcuts,insert:guard(()=>key())}
}
