import {test} from 'node:test'
import assert from 'node:assert/strict'
import { VISION_ASSETS, VISION_SOURCE } from '../../packages/alan-character-capture/pose.mjs'
import { createCaptureReadiness, probeCaptureReadiness } from './capture-readiness.mjs'

const caps={
 isSecureContext:true, Worker:class{}, OffscreenCanvas:class{}, VideoFrame:class{},
 createImageBitmap(){}, WebAssembly:{}, crypto:{subtle:{}}
}
const manifest=()=>({...VISION_SOURCE,files:[
 ...['vision_bundle.mjs','vision_wasm_module_internal.js'].map(file=>({file,bytes:42,sha256:'a'.repeat(64)})),
 ...Object.values(VISION_ASSETS).map(({file,sha256,bytes})=>({file,sha256,bytes}))
]})
const response=body=>Response.json(body)
const probe=(answer,env=caps)=>probeCaptureReadiness({env,fetcher:async()=>answer})

test('manifest preflight is a same-origin GET with no media or uploads',async()=>{
 const receipt=await probeCaptureReadiness({env:caps,fetcher:async(path,opts)=>{
   assert.equal(path,'/vision/manifest.json')
   assert.deepEqual({...opts,signal:undefined},{method:'GET',cache:'no-store',credentials:'same-origin',mode:'same-origin',redirect:'error',signal:undefined})
   return response(manifest())
 }})
 assert.equal(receipt.status,'ready')
 assert.match(receipt.message,/清单已核对/)
 assert.match(receipt.message,/分析时/)
})

test('empty deployment, static fallback, stale revision and truncated weights fail closed',async()=>{
 assert.equal((await probe(new Response(null,{status:404}))).status,'unavailable')
 assert.equal((await probe(new Response('<!doctype html>',{headers:{'content-type':'text/html'}}))).status,'unavailable')
 const stale=manifest();stale.modelRevision='float16/0'
 assert.equal((await probe(response(stale))).status,'invalid')
 const corrupt=manifest();corrupt.files[2].sha256='b'.repeat(64)
 assert.equal((await probe(response(corrupt))).status,'invalid')
 const truncated=manifest();truncated.files[2].bytes--
 assert.equal((await probe(response(truncated))).status,'invalid')
 const noWeight=manifest();noWeight.files.pop()
 assert.equal((await probe(response(noWeight))).status,'invalid')
 const duplicate=manifest();duplicate.files[0]=duplicate.files[1]
 assert.equal((await probe(response(duplicate))).status,'invalid')
 assert.equal((await probe(new Response(' '.repeat(8193),{headers:{'content-type':'application/json'}}))).status,'invalid')
})

test('missing Worker or timestamp APIs does not contact the server',async()=>{
 let requested=0
 for(const env of [{...caps,isSecureContext:false},{...caps,Worker:undefined},
   {...caps,VideoFrame:undefined,VideoDecoder:undefined}]) {
   const r=await probeCaptureReadiness({env,fetcher:async()=>{requested++;return response(manifest())}})
   assert.equal(r.status,'unsupported')
 }
 assert.equal(requested,0)
 const Safari={...caps,VideoFrame:undefined,HTMLVideoElement:class{requestVideoFrameCallback(){}}}
 assert.equal((await probe(response(manifest()),Safari)).status,'ready')
})

test('transport errors are recoverable, failure does not auto-enable selection',async()=>{
 let calls=0,states=[]
 const machine=createCaptureReadiness({probe:async({signal})=>probeCaptureReadiness({
   signal,env:caps,fetcher:async()=>{if(++calls===1)throw Error('offline');return response(manifest())}}),
   onChange:s=>states.push(s.status)})
 assert.equal(machine.ready,false)
 await machine.check()
 assert.equal(machine.state.status,'unavailable')
 assert.equal(machine.ready,false)
 await machine.check()
 assert.equal(machine.ready,true)
 machine.runtimeFailed()
 assert.equal(machine.ready,false)
 assert.equal(machine.state.status,'unavailable')
 await machine.check()
 assert.equal(machine.ready,true)
 assert.deepEqual(states,['checking','unavailable','checking','ready','unavailable','checking','ready'])
})

test('concurrent checks share one request; old navigation cannot reopen capture',async()=>{
 let release,calls=0
 const machine=createCaptureReadiness({probe:async()=>{calls++;return await new Promise(r=>{release=r})}})
 const prior=machine.check(),duplicate=machine.check()
 assert.equal(calls,1)
 machine.leave()
 release({status:'ready',message:'ignored stale check'})
 await Promise.all([prior,duplicate])
 assert.equal(machine.state.status,'idle')
 assert.equal(machine.ready,false)
 const next=machine.check()
 release({status:'ready',message:'fresh check'})
 await next
 assert.equal(machine.ready,true)
 assert.equal(calls,2)
})

test('a hung resource fetch times out and subsequent retry can succeed',async()=>{
 let calls=0
 const machine=createCaptureReadiness({timeout:20,probe:({signal})=>{
  if(++calls>1)return Promise.resolve({status:'ready',message:'fresh manifest'})
  return new Promise((_,fail)=>signal.addEventListener('abort',()=>fail(signal.reason),{once:true}))
 }})
 await machine.check()
 assert.equal(machine.ready,false)
 assert.match(machine.state.message,/超时/)
 await machine.check()
 assert.equal(machine.ready,true)
})

