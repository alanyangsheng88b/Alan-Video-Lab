// Private preset/project provenance, not a media cache. Deliberately excludes
// the filename, bytes, facial landmarks and local file URL.
const modes=['faithful','natural','cartoon']
const angles=['front','side','back','quarter']
const parts=['performance','all','body','upper','hands','face','leftHand','rightHand','gaze','speech']
const timings=['webcodecs-pts','packet-pts','native-pts']
const number=(n,min,max)=>typeof n==='number'&&Number.isFinite(n)&&n>=min&&n<=max
function digest(v){return typeof v==='string'&&/^[a-f0-9]{64}$/.test(v)}
function pick(input){
 if(input===null||typeof input!=='object'||Array.isArray(input)||input.schema!==1)return null
 const {version,id,angle,mode,part,timing,sourceRange,vision,geometry,fps,frames,localRange}=input
 if(version!=='1.3.0'||typeof id!=='string'||!/^[a-zA-Z0-9-]{8,64}$/.test(id)||!modes.includes(mode)||!angles.includes(angle)||!parts.includes(part)||!timings.includes(timing))return null
 const range=(v,max)=>Array.isArray(v)&&v.length===2&&number(v[0],0,max)&&number(v[1],v[0],max)&&v[1]>v[0]
 if(!range(sourceRange,86400)||sourceRange[1]-sourceRange[0]>30.001||!Array.isArray(geometry)||geometry.length!==2||!geometry.every(x=>number(x,1,16384))||
    !Number.isInteger(frames)||!number(frames,2,1600)||!number(fps,1,120)||localRange!==undefined&&!range(localRange,120))return null
 const provenance=Object.fromEntries(Object.entries(vision??{}).filter(([k,v])=>['face','pose','hands','wasm'].includes(k)&&digest(v)))
 return {schema:1,version,id,angle,mode,part,timing,sourceRange:[...sourceRange],...(localRange&&{localRange:[...localRange]}),vision:provenance,geometry:[...geometry],fps,frames}
}
export function normalizeTakes(v){
 if(!Array.isArray(v))return []
 return v.slice(-32).flatMap(t=>{const a=pick(t);return a?[a]:[]})
}

/** Local constrained shortcut, not generative inference. Text can describe one
 * allowed edit and optional preservation targets, but cannot change locks. */
export function parseCaptureRepair(value,duration){
 if(typeof value!=='string'||!value.length||value.length>100)throw Error('请填写一条简短的局部修复指令。')
 const text=value.normalize('NFKC').trim()
 const [request,...tail]=text.split(/[，,。;；]+/).filter(Boolean)
 if(tail.some(t=>!/^\s*(保留|不改|不要改)/.test(t)))throw Error('每次只支持修改一个部位，其余描述只能要求保留。')
 const m=request.match(/^\s*只?\s*(优化|修复|清理|平滑)\s*(\d+(?:\.\d+)?)\s*(?:-|–|—|到|至)\s*(\d+(?:\.\d+)?)\s*秒\s*(?:的)?\s*(右手|左手|双手|手部|身体|表情|面部|视线|头部)(?:动作|表情|关键帧)?\s*$/)
 if(!m)throw Error('请指定一个时间段和一个部位，例如「只优化 3–5 秒的右手动作，保留眼睛和头部」。')
 const start=+m[2],end=+m[3],target=m[4]
 if(!Number.isFinite(duration)||start<0||end<=start||end>duration)throw Error('指令时间超出当前视频和工程的重合范围。')
 const part=({'右手':'rightHand','左手':'leftHand','双手':'hands','手部':'hands','身体':'body','表情':'face','面部':'face','视线':'gaze','头部':'gaze'})[target]
 const keep=tail.join(' ')
 // Body has implicit hand and gaze dependencies even when those tracks
 // remain byte-identical. Fail closed on explicitly preserved dependents.
 if(part==='body'&&/眼|头|手|视线|脸|表情/.test(keep))throw Error('身体调整可能联动其他部位；请选更小范围或先保留当前工程。')
 if(part==='gaze'&&/眼|头|视线/.test(keep)||
    part==='face'&&/眼|眉|嘴|脸|表情/.test(keep)||
    part==='hands'&&/手/.test(keep)||
    part==='leftHand'&&/左手|双手/.test(keep)||
    part==='rightHand'&&/右手|双手/.test(keep))throw Error('修改与保留指令冲突，未创建建议。')
 return {part,start,end}
}
