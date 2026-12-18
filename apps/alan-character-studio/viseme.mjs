import {generateMandarin, editSpeechKey, MANDARIN_SHAPES} from '../../packages/alan-character-viseme/index.mjs'
import {audioClock} from '../../packages/alan-character-viseme/clock.mjs'
import {createTimeline, replaceLane, resizeTimeline, normalizeTimeline} from '../../packages/alan-character-timeline/index.mjs'
import {sha256} from '../../packages/alan-character-assets/index.mjs'
import {icon} from './icons.mjs'
import './viseme.css'

// One local, hash-bound preview track. Never put bytes, file paths, blob URLs or
// context objects into history, JSON, SDK state or exported GLBs.
let voice, revision=0, draft, pending, draftBase
function visibility(){if(document.hidden)voice?.stop()}
export function syncVoice(state){
  if(!voice)return
  if(document.hidden)voice.stop()
  else voice.sync(state)
}
export function disposeVoice(){
  revision++;voice?.dispose();voice=undefined
  if(pending){void pending.close().catch(()=>{});pending=undefined}
  document.removeEventListener('visibilitychange',visibility)
}
const names={silence:'停顿',aa:'啊 · 大开',ee:'衣 · 展唇',oh:'哦 · 拢唇',ou:'乌 · 圆唇',
  mbp:'b / p / m · 闭唇',fv:'f · 唇齿',l:'l · 舌尖',s:'s / sh · 齿音'}
const node=(tag,text,cls='')=>{
  const n=document.createElement(tag)
  if(text)n.textContent=text
  n.className=cls
  return n
}
const label=(name,control)=>{
  const box=node('label',name)
  control.setAttribute('aria-label',name)
  box.append(control)
  return box
}
const number=(n,max,step=.001)=>{
  const input=node('input')
  Object.assign(input,{type:'number',min:0,max,step,value:n,inputMode:'decimal'})
  return input
}
const button=(text,fn,svg)=>{
  const b=node('button',text)
  b.type='button';b.onclick=fn
  if(svg)b.prepend(icon(svg))
  return b
}

export function visemePanel({actor,apply,seek,notice}){
  const get=()=>{const state=actor.getState();return state.timeline??createTimeline({duration:state.duration})}
  const commit=(timeline,time=actor.getState().time)=>apply({
    timeline:normalizeTimeline(timeline),time,duration:timeline.duration,playing:false
  })
  const run=fn=>async()=>{try{await fn()}catch(e){notice(e.message||'请检查台词或录音。',true)}}
  const tl=get(),keys=tl.tracks.speech,audio=tl.audio
  const panel=node('section','','voice-panel')
  panel.append(node('h3','中文口型'))
  const box=node('textarea')
  if(draftBase!==tl.speechText){draftBase=tl.speechText;draft=undefined}
  box.setAttribute('aria-label','普通话台词')
  box.placeholder='输入普通话台词，最多 120 字'
  box.rows=2;box.maxLength=120
  box.value=draft??tl.speechText??'大家好，我是大A。'
  box.oninput=()=>{draft=box.value}
  const file=node('input')
  Object.assign(file,{type:'file',accept:'audio/*',hidden:true})
  file.setAttribute('aria-label','本地配音文件')
  const choose=button(audio?'重新关联配音':'关联本地配音',()=>file.click(),'publish')
  file.onchange=run(async()=>{
    const f=file.files[0];file.value=''
    if(!f)return
    if(!f.size||f.size>16*1024*1024)throw Error('请使用 16 MB 以内的本地配音。')
    const Context=window.AudioContext||window.webkitAudioContext
    if(!Context)throw Error('当前浏览器不支持本地音频解码。')
    const token=++revision
    if(pending)void pending.close().catch(()=>{})
    const ctx=pending=new Context()
    try{
      const bytes=await f.arrayBuffer(),hash=await sha256(bytes)
      if(token!==revision)return
      if(audio&&audio.sha256!==hash)throw Error('配音与工程记录不同。要换新录音，请先移除原配音。')
      const buffer=await ctx.decodeAudioData(bytes).catch(()=>{throw Error('无法解码该录音，建议使用 WAV 或 MP3。')})
      if(token!==revision)return
      const current=get()
      if(current.audio?.sha256!==audio?.sha256)throw Error('工程已改变，请重新选择录音。')
      const duration=buffer.duration,offset=current.audio?.offset??0
      if(duration<.02||offset<0||offset+duration>30)throw Error('配音须在 30 秒内结束，请裁短后再关联。')
      const next=resizeTimeline(current,Math.max(current.duration,offset+duration))
      const metadata={name:f.name,offset,duration,sha256:hash}
      const clean=normalizeTimeline({...next,audio:metadata})
      voice?.dispose()
      voice=audioClock(ctx,buffer,hash,notice);pending=undefined
      document.addEventListener('visibilitychange',visibility)
      commit(clean,offset)
      notice('配音已关联，播放时跟随时间轴。'+(keys.length?'原口型帧未改动。':''))
    }finally{
      if(pending===ctx){pending=undefined;void ctx.close().catch(()=>{})}
    }
  })
  panel.append(box,file,choose)
  if(audio){
    const connected=!!voice&&voice.sha256===audio.sha256
    const status=node('p',(connected?'已连接':'请重选原文件')+' · '+audio.name+' · '+audio.duration.toFixed(2)+' 秒')
    status.title='SHA-256 '+audio.sha256
    const offset=number(audio.offset,30-audio.duration,.01)
    offset.onchange=run(()=>{
      const t=offset.valueAsNumber,source=get()
      if(!Number.isFinite(t)||t<0||t+audio.duration>30)throw Error('配音需在第 0 至 30 秒内。')
      const next=resizeTimeline(source,Math.max(source.duration,t+audio.duration))
      commit({...next,audio:{...audio,offset:t}},t)
      notice('已调整配音起点，口型关键帧保持不动。')
    })
    const clear=button('移除配音',run(()=>{
      const next=get()
      delete next.audio
      disposeVoice()
      commit(next)
    }),'cross')
    const row=node('div','','voice-row')
    row.append(label('音频起点（秒）',offset),clear)
    panel.append(status,row,node('small','录音只在本机播放，不随工程导出。重开需关联同一文件。'))
  }
  const generate=button(keys.length?'重新生成口型帧':'生成口型关键帧',run(()=>{
    const current=get(),source=current.audio
    const text=box.value.trim(),offset=source?.offset??0,duration=source?.duration??current.duration
    const out=generateMandarin(text,{offset,duration})
    const full=resizeTimeline(current,Math.max(current.duration,offset+duration))
    const next=replaceLane(full,'speech',out)
    draft=undefined
    commit({...next,speechText:text,speechTiming:source?'audio-duration-estimate':'text-estimate'},offset)
    notice('已写入 '+out.length+' 个口型帧。点播放试听，或在下方逐帧调整。')
  }),'key')
  generate.className='emphasis'
  panel.append(generate,node('small',(audio?'按录音总时长分配':'按工程时长分配')+'，拼音规则估时，非音频强制对齐。'+
    (keys.length?'重新生成仅替换口型轨，可撤销。':'')))
  if(!keys.length)return panel

  const at=actor.getState().time
  const nearest=keys.reduce((best,k,i)=>Math.abs(k.time-at)<Math.abs(keys[best].time-at)?i:best,0)
  const select=node('select')
  for(const [i,k] of keys.entries()){
    const {viseme,character,syllable}=k.value
    select.add(new Option(k.time.toFixed(3)+' s · '+[character,syllable,names[viseme]??'手动'].filter(Boolean).join(' '),String(i)))
  }
  select.value=String(nearest)
  select.onchange=()=>seek(keys[+select.value].time)
  const key=keys[nearest],shape=node('select')
  if(!MANDARIN_SHAPES.includes(key.value.viseme))shape.add(new Option('原手动形状',''))
  for(const id of MANDARIN_SHAPES)shape.add(new Option(names[id],id))
  shape.value=key.value.viseme??''
  const time=number(key.time.toFixed(4),tl.duration),intensity=number(Math.round(100*key.value.intensity),100,1)
  const row=node('div','','voice-row')
  row.append(label('时间（秒）',time),label('强度（%）',intensity))
  const update=button('应用到这一帧',run(()=>{
    const current=get(),lane=current.tracks.speech
    const i=lane.findIndex(k=>k.id===key.id)
    const patch={}
    if(time.value!==key.time.toFixed(4))patch.time=time.valueAsNumber
    if(intensity.valueAsNumber!==Math.round(100*key.value.intensity))patch.intensity=intensity.valueAsNumber/100
    if(shape.value&&shape.value!==key.value.viseme)patch.viseme=shape.value
    const edited=editSpeechKey(lane,i,patch,current.duration)
    const next=replaceLane(current,'speech',edited)
    commit({...next,speechTiming:'manual'},patch.time??key.time)
  }),'check')
  const timing={'text-estimate':'文字估时','audio-duration-estimate':'录音总时长估时',manual:'手动调整'}
  panel.append(label('口型帧 · '+keys.length+' · '+(timing[tl.speechTiming]??'手动'),select),label('发音形状',shape),row,update)
  return panel
}
