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

test('V1.0 projects import by exact source hash; newer or unknown authoring versions fail closed',()=>{
 const legacy=project(createState({quality:'medium',expression:'laugh'}),manifest)
 delete legacy.editorVersion
 assert.equal(readProject(legacy,manifest).state.expression,'laugh')
 assert.throws(()=>readProject({...legacy,editorVersion:'2.0.0'},manifest),/工程来自/)
 assert.throws(()=>readProject({...legacy,sourceSha256:'f'.repeat(64)},manifest),/模型校验码/)
})

test('Six-lane project survives a JSON round trip with the selected model, clips, lighting and editable keys',async()=>{
 const {LANES,createTimeline,insertKey,keyValue,addClip}=await import('../../packages/alan-character-timeline/index.mjs')
 const source=createState({quality:'medium',expression:'smile',wardrobe:{cap:false},
  targets:{LeftHand:[.18,.49,.07]},bones:{RightHandIndex1:[.25,0,.1]},gaze:[-.3,.12]})
 let timeline=createTimeline()
 for(const lane of LANES)timeline=insertKey(timeline,lane,0,keyValue(lane,source))
 timeline=addClip(timeline,{start:.5,duration:2,motion:'walk',fadeIn:.2,fadeOut:.15})
 timeline=insertKey(timeline,'face',2,keyValue('face',{...source,expression:'laugh'}))
 const current=project({...source,timeline,playing:true},manifest,{preset:'soft',exposure:.92})
 const restored=readProject(JSON.parse(JSON.stringify(current)),manifest)
 assert.equal(restored.editorVersion,'1.1.0')
 assert.equal(restored.state.playing,false)
 assert.deepEqual(restored.state.timeline,timeline)
 assert.equal(restored.light.preset,'soft')
 const mid=sampleState(restored.state,1)
 assert.equal(mid.motion,'walk')
 assert.equal(mid.wardrobe.cap,false)
 assert.equal(mid.expressionBlend.id,'laugh')
 assert.deepEqual(mid.targets.LeftHand,[.18,.49,.07])
 assert.deepEqual(mid.bones.RightHandIndex1,[.25,0,.1])
 const corrupt=structuredClone(current)
 corrupt.state.timeline.version=9
 assert.throws(()=>readProject(corrupt,manifest),/timeline version/)
})
