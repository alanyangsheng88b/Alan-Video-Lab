import test from 'node:test'
import assert from 'node:assert/strict'
import {audioClock} from './clock.mjs'

test('audio only plays the bound file; reschedules on rate, drift, wrap and seek; stops on mismatch/close',()=>{
  const starts=[],events=[]
  const ctx={currentTime:8,destination:{},close:async()=>events.push('close'),
    createBufferSource(){return {playbackRate:{},connect(){},start(at,t){starts.push([at,t,this.playbackRate.value])},
      stop(){events.push('stop')},disconnect(){events.push('disconnect')}}}}
  const a=audioClock(ctx,{},'verified')
  const audio={sha256:'verified',offset:.5,duration:2}
  const sync=(time,speed=1,playing=true)=>a.sync({time,playing,speed,timeline:{audio}})
  sync(0);ctx.currentTime+=.4;sync(.4);ctx.currentTime+=.3;sync(.7)
  assert.deepEqual(starts,[[8.5,0,1]])
  sync(1.25,2)
  assert.deepEqual(starts.at(-1),[ctx.currentTime,.75,2])
  sync(1.25,2);sync(.25,2)
  assert.equal(starts.length,3)
  assert.equal(starts[2][0],ctx.currentTime+.125)
  sync(.25,2,false);sync(2.6)
  audio.sha256='different';sync(0)
  assert.equal(starts.length,3)
  audio.sha256='verified';sync(0)
  ctx.currentTime+=.25;sync(0)
  assert.equal(starts.length,5)
  a.dispose();sync(1)
  assert.equal(events.filter(x=>x==='stop').length,5)
  assert.equal(events.filter(x=>x==='disconnect').length,5)
  assert.equal(events.at(-1),'close')
})
