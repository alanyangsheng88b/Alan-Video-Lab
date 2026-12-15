// Read-only branch of an existing studio performance. No camera footage, credentials,
// runtime mesh cache or actor mutation belongs in the reproducible review file.
import {normalizeState} from '../../packages/alan-character-core/index.mjs'
import {RELEASE} from '../../packages/alan-character-assets/index.mjs'

export const FPS=24
export const materials={
 density:['面密度',.1,.8,.01,1,'kg/m²'],
 thickness:['厚度',.0005,.006,.0001,1000,'mm'],
 friction:['摩擦系数',.05,1,.01,1,''],
 damping:['阻尼',2,35,.5,1,'s⁻¹'],
 bend:['抗弯柔度',.001,.2,.001,1,'m/N']
}
const values={
 mode:['c','b','a'],take:['press','walk','pivot','explain','draft'],
 model:['medium','low','closeup'],physics:['medium','low','high'],render:['auto','economy','detail'],
 overlay:['off','mesh','depth','strain','contacts'],view:['front','quarter','side','back'],zoom:['body','waist','face']
}
const format='alan-cloth-review/1'
const check=v=>{if(!v)throw Error('服装检查文件与当前 G4 版本不兼容，或参数有误。')}
const record=v=>v&&typeof v==='object'&&!Array.isArray(v)
const validFrame=n=>Number.isInteger(n)&&n>=0&&n<=FPS*30
export const frameCount=(p,source)=>p.take==='draft'?Math.round(source.duration*FPS)+1:4*FPS
export const rangeOf=(p,source)=>p.range??[0,frameCount(p,source)-1]
export function settings(search='',mobile=false){
 const q=new URLSearchParams(search)
 const p=Object.fromEntries(Object.entries(values).map(([k,list])=>[k,list.includes(q.get(k))?q.get(k):list[0]]))
 if(mobile)for(const key of ['model','physics'])if(!q.has(key))p[key]='low'
 return {...p,frame:validFrame(Number(q.get('frame')))?Number(q.get('frame')):0,range:null,rate:1,
   roughness:1,fabric:{shirt:{},shorts:{}},skeleton:false}
}
export function readReview(doc){
 const {settings:p,source}=doc??{}
 check(doc?.format===format&&doc.fps===FPS&&record(p))
 for(const [k,list] of Object.entries(values))check(list.includes(p[k]))
 check(doc.modelSha256===RELEASE[p.model]&&validFrame(p.frame)&&[.25,.5,1].includes(p.rate)&&
   typeof p.skeleton==='boolean'&&Number.isFinite(p.roughness)&&p.roughness>=.1&&p.roughness<=2)
 check(record(p.fabric)&&Object.keys(p.fabric).length===2)
 for(const part of ['shirt','shorts']){
  check(record(p.fabric[part]))
  for(const [name,n] of Object.entries(p.fabric[part])){
   check(Object.hasOwn(materials,name)&&Number.isFinite(n)&&n>=materials[name][1]&&n<=materials[name][2])
  }
 }
 if(p.take==='draft')check(record(source)&&['low','medium','closeup'].includes(source.quality)&&doc.sourceSha256===RELEASE[source.quality])
 else check(source===null&&doc.sourceSha256===null)
 const normalized=source?normalizeState(source):null
 const last=frameCount(p,normalized)-1
 if(p.range!==null)check(Array.isArray(p.range)&&p.range.length===2&&p.range.every(validFrame)&&p.range[0]<p.range[1]&&p.range[1]<=last)
 return {source:normalized,settings:{...structuredClone(p),frame:Math.min(p.frame,last)}}
}
export function writeReview(p,source=null){
 const doc={format,fps:FPS,modelSha256:RELEASE[p.model],sourceSha256:source?RELEASE[source.quality]:null,settings:p,source}
 return {...doc,...readReview(doc)}
}
