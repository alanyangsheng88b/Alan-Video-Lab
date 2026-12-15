import {normalizeTakes} from './capture-take.mjs'
import {createPreset, normalizeState, sampleState, makeKeyframe} from '../../packages/alan-character-core/index.mjs'

const copy=s=>structuredClone(s)
export const stateKey='alan.character.studio.v1'
export const presetKey=stateKey+'.presets'
export const project=(state,manifest,light,collaboration,takes)=>({
 format:'alan-character-project/1',editorVersion:takes?.length?'1.3.0':collaboration?'1.2.0':'1.1.0',
 ...(collaboration?{collaboration:copy(collaboration)}:{}),
 ...(takes?.length?{takes:normalizeTakes(takes)}:{}),
 sourceSha256:manifest.models[state.quality].sha256,
 state:normalizeState({...state,playing:false}),light
})
export function readProject(rec,manifest){
 if(rec?.format!=='alan-character-project/1'||!rec.state) throw Error('这不是工作室的角色方案文件。')
 if(rec.editorVersion!==undefined&&!/^1\.[0123]\.\d+$/.test(rec.editorVersion))throw Error('工程来自不兼容的工作室版本，未替换当前角色。')
 if(/^1\.[23]\./.test(rec.editorVersion??'')&&(!rec.collaboration||typeof rec.collaboration!=='object'||Array.isArray(rec.collaboration)))throw Error('协作工程信息缺失，请选择完整的协作工程文件。')
 const state=normalizeState(rec.state)
 if(!rec.sourceSha256||manifest.models[state.quality].sha256!==rec.sourceSha256)throw Error('角色版本与模型校验码不一致，未替换当前角色。')
 return {...rec,...(rec.takes!==undefined&&{takes:normalizeTakes(rec.takes)}),state:{...state,playing:false}}
}
export function readPresets(records,manifest){
 if(!Array.isArray(records))return []
 return records.slice(0,100).flatMap(rec=>{
  try{
   const p=readProject(rec,manifest)
   return [{...p,...createPreset(rec.kind,rec.name,p.state)}]
  }catch{return []}
 })
}
export function history(){
 const back=[],next=[]
 const push=(stack,record)=>{
  stack.push(copy(record));if(stack.length>60)stack.shift()
 }
 return {
  get canUndo(){return !!back.length},get canRedo(){return !!next.length},
  remember(s){push(back,s);next.length=0},
  async apply(undo,now,restore){
   const [from,to]=undo?[back,next]:[next,back]
   if(!from.length)return
   await restore(copy(from.at(-1)))
   from.pop();push(to,now)
  }
 }
}
// At a scrubbed position, edits to keyed channels automatically update that
// point. Editing the blend layer is disallowed while animation owns it.
export const atKey=(s,k)=>Math.abs(s.time-k.time)<.0051
export function withFrame(source,patch={}){
 const state=sampleState(source)
 const time=Math.min(source.duration,Math.round(state.time*100)/100)
 const key=makeKeyframe({...state,...patch},time)
 const keyframes=[...source.keyframes.filter(k=>!atKey({time},k)),key].sort((a,b)=>a.time-b.time)
 return normalizeState({...source,keyframes,time,playing:false})
}
