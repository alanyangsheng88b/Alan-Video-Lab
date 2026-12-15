// No DOM/audio dependency. Authored controls are unscaled; the speech sampler
// applies intensity once. Do not key the smile, frown, cheek, eye or brow layer.
import {pinyin} from 'pinyin-pro'

const pair = (name, n) => ({[name+'Left']:n, [name+'Right']:n})
const targets = {
  silence:{},
  aa:{jawOpen:.63, ...pair('mouthLowerDown',.16), ...pair('mouthUpperUp',.08)},
  ee:{jawOpen:.2, ...pair('mouthStretch',.36), ...pair('mouthUpperUp',.12)},
  oh:{jawOpen:.43, mouthFunnel:.55, mouthPucker:.13},
  ou:{jawOpen:.17, mouthPucker:.58, mouthFunnel:.25},
  mbp:{jawOpen:0, mouthClose:1, ...pair('mouthPress',.36)},
  fv:{jawOpen:.09, mouthRollLower:.46, ...pair('mouthUpperUp',.19)},
  l:{jawOpen:.2, tongueOut:.09, ...pair('mouthUpperUp',.06)},
  s:{jawOpen:.085, ...pair('mouthStretch',.14), mouthFunnel:.08}
}
export const MANDARIN_SHAPES = Object.freeze(Object.keys(targets))
export function visemeControls(shape){
  if(typeof shape!=='string'||!Object.hasOwn(targets,shape))throw TypeError('未知口型')
  return {...targets[shape]}
}

// Opening → glide → vowel → optional rounding. Distinguish b/p/m closure,
// f lip/teeth contact, and j/q/x/y + u (ü) from a spread i. Tone is prosodic.
export function phonemesFor(syllable){
  const s=String(syllable).toLowerCase().replace(/[ǖǘǚǜü]|u:/g,'v')
    .normalize('NFD').replace(/\p{M}/gu,'').replace(/[1-5]$/,'')
  if(!/^[a-z]+$/.test(s))return ['silence']
  const first=s.match(/^(zh|ch|sh|[bpmfdtnlgkhjqxrzcsyw])/)?.[0]??''
  let final=s.slice(first.length)
  const result=[]
  if(/^[bmp]$/.test(first))result.push('mbp')
  else if(first==='f')result.push('fv')
  else if(first==='l')result.push('l')
  else if(/^(zh|ch|sh|[zcxsjq])$/.test(first))result.push('s')
  if(!final)return result.length?result:['silence']
  if(/^[jqxy]$/.test(first))final=final.replace(/^u/,'v')
  if(first==='w'&&!final.startsWith('u'))final='u'+final
  if(/^[uv][aoe]/.test(final))result.push('ou')
  if(final.includes('a')){
    result.push('aa')
    if(final.endsWith('ao'))result.push('oh')
    else if(final.endsWith('ai'))result.push('ee')
  }else if(/(ou|ong|iu)$/.test(final)||/^[uv](n|eng)?$/.test(final))result.push('ou')
  else if(final.endsWith('o'))result.push('oh')
  else result.push('ee')
  return result
}

const numberNames='ling yi er san si wu liu qi ba jiu'.split(' ')
// Letter names are only single-syllable approximations, not English G2P.
const letters='ei bi xi di yi ai ji ei ai jie kei ai ai en ou pi qiu a ai ti you wei da ai wai zei'.split(' ')
function tokenize(text){
  if(typeof text!=='string'||text.length>120)throw TypeError('台词最多 120 字，请分段处理')
  const units=[]
  for(const {origin:character,isZh,pinyin:initial} of pinyin(text,{type:'all',toneType:'none',nonZh:'spaced'})){
    if(!character.trim())continue
    let syllable=isZh?initial:''
    if(/^[0-9]$/.test(character))syllable=numberNames[Number(character)]
    else if(/^[a-z]$/i.test(character))syllable=letters[character.toUpperCase().charCodeAt(0)-65]
    if(!syllable){
      if(/[，、,。；;！!？?：:…\.]/.test(character))
        units.push({character,syllable:'',weight:/[，、,:：]/.test(character)?.65:1.15,shapes:['silence']})
      continue
    }
    const shapes=phonemesFor(syllable)
    units.push({character,syllable,shapes,weight:1+.11*(shapes.length-1)})
  }
  if(!units.some(u=>u.syllable))throw TypeError('请输入可读的普通话台词')
  return units
}

function bounded(value,min,max,field){
  if(!Number.isFinite(value)||value<min||value>max)throw RangeError(field+'超出范围')
  return value
}

/**
 * Seconds relative to the same clock as all other tracks. Optional intervals
 * are supplied word boundaries, never obtained by analysing the waveform.
 * Syllable and phoneme placement within each interval is always estimated.
 */
export function generateMandarin(text,{duration=4,offset=0,intensity=1,intervals}={}){
  bounded(duration,.02,30,'时长')
  bounded(offset,0,30-duration,'起始时间')
  bounded(intensity,0,1,'口型强度')
  const rows=intervals??[{text,start:0,end:duration}]
  if(!Array.isArray(rows)||!rows.length||rows.length>120)throw TypeError('需要 1 至 120 段台词')
  const keys=[]
  const emit=(time,viseme='silence',character='',syllable='')=>{
    const at=time+offset
    if(keys.length && at-keys.at(-1).time<1e-6){
      if(viseme==='silence' && keys.at(-1).value.viseme==='silence')return
      throw RangeError('口型过密，请延长时间或缩短台词')
    }
    keys.push({time:at,ease:'smooth',value:{character,syllable,viseme,intensity,faceControls:visemeControls(viseme)}})
  }
  emit(0)
  let previous=0,count=0
  for(const [i,{start,end,text:word}] of rows.entries()){
    bounded(start,previous,duration,'词起点')
    bounded(end,start+.005,duration,'词终点')
    if((count+=word?.length??0)>120)throw RangeError('台词总计最多 120 字')
    const units=tokenize(word)
    const step=(end-start)/units.reduce((n,u)=>n+u.weight,0)
    if(start>previous)emit(start)
    let t=start
    for(const {character,syllable,shapes,weight} of units){
      const span=step*weight
      // Short onsets and longer sustained vowels. A word boundary without
      // a silent gap carries directly into the following consonant.
      const fractions=shapes.length===1?[.5]:shapes.length===2?[.17,.65]:[.12,.46,.8]
      for(const [j,id] of shapes.entries())emit(t+span*fractions[j],id,character,syllable)
      t+=span
    }
    if(end<(rows[i+1]?.start??duration))emit(end)
    previous=end
  }
  emit(duration)
  return keys
}

// Keep an authored key's stable id, interpolation and character annotation.
export function editSpeechKey(keys,index,patch,duration){
  if(!Array.isArray(keys)||!Number.isInteger(index)||!keys[index])throw TypeError('未选择口型帧')
  const key=keys[index],next={...key,value:{...key.value}}
  if(Object.hasOwn(patch,'time')){
    next.time=bounded(patch.time,0,bounded(duration,.02,30,'时长'),'时间')
    if(keys.some((k,i)=>i!==index&&Math.abs(k.time-next.time)<1e-6))throw Error('目标时间已有口型帧，请选择不同时间')
  }
  if(Object.hasOwn(patch,'intensity'))next.value.intensity=bounded(patch.intensity,0,1,'口型强度')
  if(Object.hasOwn(patch,'viseme')){
    next.value.faceControls=visemeControls(patch.viseme)
    next.value.viseme=patch.viseme
  }
  return keys.map((k,i)=>i===index?next:k).sort((a,b)=>a.time-b.time)
}
