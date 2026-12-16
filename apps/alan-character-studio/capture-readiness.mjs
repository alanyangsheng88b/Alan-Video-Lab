import {VISION_ASSETS,VISION_SOURCE} from '../../packages/alan-character-capture/pose.mjs'

const path='/vision/manifest.json'
const maxBytes=8192
const runtimes=['vision_bundle.mjs','vision_wasm_module_internal.js']
const sha=/^[a-f0-9]{64}$/
const unavailable=message=>({status:'unavailable',message})
const invalid=()=>({status:'invalid',message:'本地动作检测资源的版本或清单不匹配，无法开始。请确认预览部署后重试。'})

function supportsLocalCapture(env){
 return env.isSecureContext===true&&typeof env.Worker==='function'&&typeof env.createImageBitmap==='function'&&
  typeof env.OffscreenCanvas==='function'&&!!env.crypto?.subtle&&!!env.WebAssembly&&
  (typeof env.VideoDecoder==='function'||typeof env.VideoFrame==='function'||
   typeof env.HTMLVideoElement?.prototype?.requestVideoFrameCallback==='function')
}

function validManifest(row){
 if(row?.engine!==VISION_SOURCE.engine||row.version!==VISION_SOURCE.version||
    row.modelRevision!==VISION_SOURCE.modelRevision||row.backend!==VISION_SOURCE.backend||
    !Array.isArray(row.files)||row.files.length!==runtimes.length+Object.keys(VISION_ASSETS).length)return false
 const byFile=new Map()
 for(const f of row.files){
  if(typeof f?.file!=='string'||byFile.has(f.file)||typeof f.sha256!=='string'||!sha.test(f.sha256)||
     !Number.isSafeInteger(f.bytes)||f.bytes<1||f.bytes>32*1024*1024)return false
  byFile.set(f.file,f)
 }
 return runtimes.every(name=>byFile.has(name))&&Object.values(VISION_ASSETS).every(expected=>{
  const actual=byFile.get(expected.file)
  return actual?.bytes===expected.bytes&&actual.sha256===expected.sha256
 })
}

async function readManifest(response,signal){
 const declared=response.headers.get('content-length')
 if(declared!==null&&(!/^\d+$/.test(declared)||Number(declared)>maxBytes))throw Error('manifest size')
 const reader=response.body?.getReader()
 if(!reader)throw Error('missing manifest')
 let offset=0,done=false
 const result=new Uint8Array(maxBytes)
 try{
  for(;;){
   signal?.throwIfAborted()
   const row=await reader.read()
   if(row.done){done=true;break}
   if(offset+row.value.length>maxBytes)throw Error('manifest size')
   result.set(row.value,offset);offset+=row.value.length
  }
  signal?.throwIfAborted()
  return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(result.subarray(0,offset)))
 }finally{
  if(!done)void reader.cancel().catch(()=>{})
  reader.releaseLock()
 }
}

/** Check only published readiness metadata; never send file names, frames,
 * project state or browser capability data. The worker still verifies model
 * binaries on each initialization, so a valid catalog is not an inference pass. */
export async function probeCaptureReadiness({env=globalThis,fetcher=globalThis.fetch,signal}={}){
 if(!supportsLocalCapture(env))return {status:'unsupported',
  message:'当前浏览器不能安全地进行本地视频捕捉。请使用新版 Chrome 或 Safari，并从 HTTPS 或本机地址打开。'}
 signal?.throwIfAborted()
 let result
 try{
  result=await fetcher(path,{method:'GET',credentials:'same-origin',mode:'same-origin',redirect:'error',cache:'no-store',signal})
 }catch(error){
  signal?.throwIfAborted()
  return unavailable('无法检查本地捕捉资源。请检查网络或预览访问权限后重试。')
 }
 if(!result.ok||result.redirected||
    !(result.headers.get('content-type')??'').split(';')[0].trim().toLowerCase().match(/^application\/(?:[\w.+-]+\+)?json$/))
  return unavailable('当前预览未提供本地动作检测资源。请选择配置了动捕的私有预览，或联系部署者。')
 try{
  if(!validManifest(await readManifest(result,signal)))return invalid()
 }catch(error){
  signal?.throwIfAborted()
  return invalid()
 }
 return {status:'ready',message:'本地捕捉资源清单已核对。分析时校验模型，视频不会上传。'}
}

/** One abortable preflight per mounted workbench. Only the active request
 * can unlock input, even if an older response arrives after re-entry. */
export function createCaptureReadiness({probe=probeCaptureReadiness,onChange=()=>{},timeout=8000}={}){
 const idle={status:'idle',message:'正在准备本地视频捕捉…'}
 let state=idle,active=null
 const set=next=>{state=next;onChange(state)}
 function leave(){
  if(!active)return
  const pending=active
  active=null
  clearTimeout(pending.timer)
  pending.controller.abort()
  set(idle)
 }
 function check(){
  if(active)return active.promise
  if(state.status==='ready')return Promise.resolve(state)
  const controller=new AbortController(),slot={controller}
  active=slot
  set({status:'checking',message:'正在检查本地视频捕捉资源…'})
  slot.timer=setTimeout(()=>controller.abort(new DOMException('请求超时','TimeoutError')),timeout)
  slot.promise=(async()=>{
   let next
   try{next=await probe({signal:controller.signal})}
   catch(error){
    next=unavailable(controller.signal.reason?.name==='TimeoutError'?
     '检查本地捕捉资源超时，请重试。':'无法检查本地捕捉资源，请重试。')
   }finally{clearTimeout(slot.timer)}
   if(active===slot){
    active=null
    set(next)
   }
   return state
  })()
  return slot.promise
 }
 return {check,leave,get state(){return state},get ready(){return state.status==='ready'},
  runtimeFailed(){set(unavailable('本地检测引擎启动失败。请重试检查资源；参考视频仍只保留在本机。'))}}
}

