import test from 'node:test'
import assert from 'node:assert/strict'
import {captureWindow, frameSampler, adjacentTimestamp, openVideo, sampleVideo} from './video.mjs'

test('VB-1 trim on the absolute video clock, reject invalid or unbounded settings',()=>{
  assert.deepEqual(captureWindow(63,{start:3.4,end:7.1,fps:12,maxWidth:960}),
    {start:3.4,end:7.1,fps:12,maxWidth:960})
  for(const item of [{fps:0},{fps:191},{start:NaN},{start:-1},{end:66},{end:0},{maxWidth:Infinity},{start:4,end:4}]){
    assert.throws(()=>captureWindow(60,item),RangeError)
  }
})

test('VB-2 VFR sampling keeps PTS, never fills dropped frames or repeats timestamp',()=>{
  const clock=frameSampler({start:1,end:2,fps:10})
  const source=[.9,1.016,1.055,1.116,1.116,1.429,1.398,1.48,1.513,1.941,2]
  assert.deepEqual(source.filter(clock),[1.016,1.116,1.429,1.513,1.941])
  const real=frameSampler({start:0,end:3,fps:30})
  assert.equal(Array.from({length:90},(_,i)=>Math.round(i/30*1000)/1000).filter(real).length,90)
})

test('VB-3 step by presentation-order packet time through large gaps, never fps or decode order',async()=>{
  const stamps=[0,.033,.074,.108,.65,1.1,1.119,2.253]
  const sink={getPacket:async t=>{
    const timestamp=stamps.filter(s=>s<=t).pop()
    return timestamp==null?null:{timestamp,duration:.033}
  }}
  for(const [index,t] of stamps.entries()) for(const direction of [-1,1]){
    assert.equal(await adjacentTimestamp(sink,t,direction,3),stamps[index+direction]??t)
  }
  assert.equal(await adjacentTimestamp(sink,.0329993,+1,3),.074)
  assert.equal(await adjacentTimestamp(sink,.22,-1,3),.074)
  assert.equal(await adjacentTimestamp(sink,.2,1,3),.65)
})

test('VB-4 reject URLs, empty input, missing and cancelled sources before accessing any video',async()=>{
  await assert.rejects(openVideo('https://example.invalid/myprivate.mp4'),/视频/)
  await assert.rejects(openVideo(new Blob()),/视频/)
  const ctrl=new AbortController(); ctrl.abort()
  await assert.rejects(openVideo(new Blob(['file']),{signal:ctrl.signal}),{name:'AbortError'})
  await assert.rejects(sampleVideo({disposed:true}).next(),/关闭/)
})
