// This view deliberately reports observations rather than "accuracy":
// hand scores are only handedness probabilities and are not confidence values.
const node=(tag,txt,cls)=>{
 const n=document.createElement(tag)
 if(txt!==undefined)n.textContent=txt
 if(cls)n.className=cls
 return n
}
const parts={body:'身体',feet:'脚部',leftHand:'左手',rightHand:'右手',face:'面部'}
const fmt=t=>t.toFixed(2)
const percent=n=>Math.round(Math.max(0,Math.min(1,n))*100)+'%'

export function sourceClock(time,frame,tracking){
 const label=document.querySelector('#capture-source .capture-source-badge')
 if(!label||!Number.isFinite(time))return
 const fresh=tracking&&Number.isFinite(frame?.t)&&Math.abs(frame.t-time)<=.22
 const weak=fresh&&Number.isFinite(frame?.pose?.confidence)&&frame.pose.confidence<.5
 const clock='原片 '+fmt(time)+' s'
 if(label.textContent!==clock)label.textContent=clock
 const key=weak?'weak':fresh?'sample':'video'
 if(label.dataset.state!==key)label.dataset.state=key
 const details=fresh?'检测帧 '+fmt(frame.t)+' s'+(Number.isFinite(frame.pose?.confidence)?
  ' · 躯干可见度 '+percent(frame.pose.confidence):''):'原始视频时钟'
 if(label.title!==details)label.title=details
}

// Input t is the presentation time of the source frame, *not* timeline
// seconds. Keep a short gap sparse instead of claiming an entire occlusion.
export function captureFlags(report){
 const [start,end]=report?.sourceRange??[]
 if(!Number.isFinite(start)||!Number.isFinite(end)||end<=start)return []
 const span=Math.max(.025,Math.min(.3,(end-start)/Math.max(1,(report.samples||report.sampleCount||1)-1)*1.55))
 const flags=[]
 for(const entry of report?.lowConfidence??[]){
  if(!Number.isFinite(entry?.t)||entry.t<start-.000001||entry.t>end+.000001||!Array.isArray(entry.parts))continue
  const t=Math.max(0,entry.t-start),names=entry.parts.filter(k=>Object.hasOwn(parts,k))
  if(!names.length)continue
  let last=flags.at(-1)
  if(!last||t-last.end>span||t<last.end){
   last={start:t,end:t,parts:[],frames:0}
   flags.push(last)
  }
  last.end=t
  last.frames++
  for(const p of names)if(!last.parts.includes(p))last.parts.push(p)
 }
 return flags
}

export function showCaptureEvidence(report,{part='all',canSeek=false,onSeek}={}){
 const view=node('section',undefined,'capture-evidence')
 view.id='capture-evidence'
 view.setAttribute('aria-label','重定向检查')
 const flags=captureFlags(report),requested=part==='hands'?['leftHand','rightHand']:
  part==='face'?['face']:part==='body'||part==='upper'?['body']:['body','leftHand','rightHand','face']
 const title=node('h3','检测覆盖率')
 if(Number.isFinite(report.keyCount))title.append(node('small',report.keyCount+' 个关键帧'))
 const dl=node('dl')
 for(const k of requested){
  const v=report.coverage?.[k]
  if(!Number.isFinite(v))continue
  const item=node('div')
  item.append(node('dt',parts[k]),node('dd',percent(v)))
  if(v<.5)item.dataset.low='true'
  dl.append(item)
 }
 if(dl.childElementCount)view.append(title,dl)
 if(report.budgetLimited)view.append(node('p','已优先保留动作峰值。需要更密的帧，请缩短片段。','capture-caution'))
 if(flags.length){
  const heading=node('h3','请核对 '+flags.length+' 段遮挡或弱信号')
  const rows=node('div',undefined,'capture-jumps')
  for(const f of flags){
   const span=fmt(f.start)+(f.end!==f.start?'–'+fmt(f.end):'')+' s'
   const label=f.parts.map(k=>parts[k]).join(' · ')
   const ready=canSeek&&typeof onSeek==='function'
   const jump=node(ready?'button':'div',undefined,'capture-jump')
   jump.append(node('span',label),node('time',span))
   if(ready){
    jump.type='button'
    jump.setAttribute('aria-label','暂停并定位到角色时间 '+fmt(f.start)+' 秒，检查'+label)
    jump.onclick=()=>onSeek(f.start)
   }
   rows.append(jump)
  }
  view.append(heading,rows)
 }else view.append(node('p','未标记低置信帧。请对照原片复核。','capture-muted'))
 return view
}
