import test from 'node:test'
import assert from 'node:assert/strict'
import {captureFlags} from './capture-inspector.mjs'

test('confidence jumps translate original PTS and never fabricate the whole gap',()=>{
 const flags=captureFlags({sourceRange:[6,9],sampleCount:31,lowConfidence:[
  {t:5.9,parts:['body']},{t:6,parts:['body','feet']},{t:6.11,parts:['feet']},{t:7.7,parts:['rightHand']},{t:9.2,parts:['face']}
 ]})
 assert.equal(flags.length,2)
 assert.equal(flags[0].start,0)
 assert.ok(Math.abs(flags[0].end-.11)<1e-6)
 assert.deepEqual(flags[0].parts,['body','feet'])
 assert.equal(flags[0].frames,2)
 assert.ok(Math.abs(flags[1].start-1.7)<1e-6)
 assert.deepEqual(flags[1].parts,['rightHand'])
})
test('unavailable or non-numeric evidence never becomes a spurious cue',()=>{
 assert.deepEqual(captureFlags({}),[])
 assert.deepEqual(captureFlags({sourceRange:[1,2],lowConfidence:[{t:NaN,parts:['body']},{t:1.2,parts:['bogus']},{t:1.4}]}),[])
})
