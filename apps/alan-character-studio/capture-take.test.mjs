import test from 'node:test'
import assert from 'node:assert/strict'
import {normalizeTakes} from './capture-take.mjs'
const take={schema:1,version:'1.3.0',id:'source-local-123',angle:'front',mode:'faithful',part:'hands',timing:'webcodecs-pts',sourceRange:[.3,7.711],geometry:[1920,1080],fps:12,frames:88,vision:{pose:'a'.repeat(64)}}
test('capture provenance round trips exact source timestamps without source files or facial landmarks',()=>{
 const actual=normalizeTakes([{...take,fileName:'private.mov',faces:[1,2,3],localURL:'blob:secret'}])
 assert.deepEqual(actual,[take])
 assert.notEqual(actual[0],take)
 assert.deepEqual(normalizeTakes(actual),[take])
})
test('invalid capture provenance cannot be carried through project JSON',()=>{
 assert.deepEqual(normalizeTakes([{...take,sourceRange:[0,200]},{...take,fps:Infinity},{...take,timing:'nominal_fps'}]),[])
 assert.equal(normalizeTakes(Array(60).fill(take)).length,32)
})

test('Chinese repair shortcut only accepts one precise part/range and fails closed on contradictions',async()=>{
 const {parseCaptureRepair}=await import('./capture-take.mjs')
 assert.deepEqual(parseCaptureRepair('只优化 3–5 秒的右手动作，保留眼睛和头部',8),{part:'rightHand',start:3,end:5})
 assert.throws(()=>parseCaptureRepair('优化 3 至 5 秒右手动作，保留右手',8))
 assert.throws(()=>parseCaptureRepair('优化 1–3 秒身体动作，保留头部',8))
 assert.throws(()=>parseCaptureRepair('优化 1–3 秒身体动作，删除工程',8))
 assert.throws(()=>parseCaptureRepair('优化 3–5 秒左手动作',4))
})

test('retain verified native fallback timestamps as well as older indexed packet metadata',()=>{
 for(const timing of ['native-pts','packet-pts'])assert.equal(normalizeTakes([{...take,timing}])[0]?.timing,timing)
})
