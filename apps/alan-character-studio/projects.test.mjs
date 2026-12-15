import test from 'node:test'
import assert from 'node:assert/strict'
import {createState, sampleState} from '../../packages/alan-character-core/index.mjs'
import {project, readProject, readPresets, history, withFrame} from './projects.mjs'
const manifest={models:{medium:{sha256:'a'.repeat(64)}}}
test('Replay checks asset identity; incompatible autosaves never replace the working actor',()=>{
 const data=project(createState({expression:'wink',playing:true}),manifest)
 assert.equal(readProject(data,manifest).state.playing,false)
 const wrong={...data,sourceSha256:'b'.repeat(64)}
 assert.throws(()=>readProject(wrong,manifest))
 const records=[wrong,{...data,kind:'expression',name:'眨眼'}]
 assert.equal(readPresets(records,manifest).length,1)
})
test('Timeline keys coalesce at the same frame, preserve old curves and interpolate',()=>{
 let s=withFrame(createState(),{intensity:0})
 s=withFrame({...s,time:2},{intensity:1})
 assert.equal(sampleState(s,1).intensity,.5)
 s=withFrame(s,{intensity:.5})
 assert.deepEqual(s.keyframes.map(k=>k.time),[0,2])
 assert.equal(sampleState(s,1).intensity,.25)
})
test('Failed model restoration preserves both sides of uncommitted history',async()=>{
 const h=history();h.remember({a:1})
 await assert.rejects(h.apply(true,{a:2},()=>{throw Error('network')}))
 assert.equal(h.canUndo,true);assert.equal(h.canRedo,false)
 await h.apply(true,{a:2},o=>assert.equal(o.a,1))
 await h.apply(false,{a:1},o=>assert.equal(o.a,2))
})
