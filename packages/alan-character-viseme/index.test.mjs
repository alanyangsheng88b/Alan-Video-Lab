import test from 'node:test'
import assert from 'node:assert/strict'
import {CHANNELS} from '../alan-character-core/index.mjs'
import {generateMandarin, phonemesFor, editSpeechKey, visemeControls} from './index.mjs'

test('Mandarin initials, vowels, rounded finals, bilabial closure and tone digits',()=>{
  assert.deepEqual(phonemesFor('ma1'),['mbp','aa'])
  assert.deepEqual(phonemesFor('fei'),['fv','ee'])
  assert.deepEqual(phonemesFor('lü4'),['l','ou'])
  assert.deepEqual(phonemesFor('xue'),['s','ou','ee'])
  assert.deepEqual(phonemesFor('huā'),['ou','aa'])
  assert.deepEqual(phonemesFor('shi4'),['s','ee'])
  assert.deepEqual(phonemesFor('bao'),['mbp','aa','oh'])
  assert.deepEqual(phonemesFor('yuan'),['ou','aa'])
  assert.deepEqual(phonemesFor('？'),['silence'])
})

test('contextual pinyin, only real speech channels and editable independent values',()=>{
  const keys = generateMandarin('大家好，我是大A。银行！',{offset:.5,duration:5,intensity:.79})
  assert.equal(keys[0].time,.5)
  assert.equal(keys.at(-1).time,5.5)
  assert.equal(keys.at(-1).value.viseme,'silence')
  assert.ok(keys.some(k=>k.value.syllable==='hang'&&k.value.character==='行'))
  assert.ok(keys.some(k=>k.value.character==='A'&&k.value.syllable==='ei'))
  assert.ok(keys.some(k=>k.value.character==='，'&&k.value.viseme==='silence'))
  for(const [i,{time,value}] of keys.entries()){
    if(i)assert.ok(time>keys[i-1].time)
    assert.equal(value.intensity,.79)
    for(const [id,w] of Object.entries(value.faceControls)){
      assert.ok(CHANNELS.includes(id)&&/^(mouth|jaw|tongue)/.test(id)&&!/(Smile|Frown)/.test(id))
      assert.ok(w>=0&&w<=1)
    }
  }
  const mbp = visemeControls('mbp')
  mbp.mouthClose = 0
  assert.equal(visemeControls('mbp').mouthClose,1)
})

test('intervals use supplied offsets without interpolating across long silent gaps',()=>{
  const keys=generateMandarin('',{duration:5,offset:1,intervals:[
    {text:'大',start:.4,end:1},{text:'家',start:3,end:4}
  ]})
  const between=keys.filter(k=>k.time>=2&&k.time<=4)
  assert.equal(between[0].time,2)
  assert.equal(between.at(-1).time,4)
  assert.ok(between.every(k=>k.value.viseme==='silence'))
  assert.throws(()=>generateMandarin('',{duration:4,intervals:[{text:'啊',start:1,end:2},{text:'啊',start:1.5,end:3}]}))
})

test('manual retiming, intensity and lip editing do not mutate source keys or overwrite neighbours',()=>{
  const keys=generateMandarin('八',{duration:2}), clone=structuredClone(keys)
  const edited=editSpeechKey(keys,1,{time:.25,intensity:.32,viseme:'oh'},2)
  assert.deepEqual(keys,clone)
  assert.equal(edited[1].time,.25)
  assert.equal(edited[1].value.intensity,.32)
  assert.equal(edited[1].value.character,'八')
  assert.deepEqual(edited[1].value.faceControls,visemeControls('oh'))
  for(const patch of [{time:2},{time:2.1},{intensity:NaN},{intensity:1.2},{viseme:'__proto__'}])
    assert.throws(()=>editSpeechKey(keys,1,patch,2))
})

test('reject malformed or unpronounceable input; do not silently discard speech',()=>{
  for(const [text,options] of [['。？！',{}],['你'.repeat(121),{}],['嗯',{duration:Infinity}],['你好',{intensity:-1}],['你',{duration:1,offset:30}],['你好',{intervals:[]}]]){
    assert.throws(()=>generateMandarin(text,options))
  }
})

test('speech lane roundtrip preserves asymmetric expression, gaze, body and audio identity', async()=>{
  const {createTimeline,normalizeTimeline}=await import('../alan-character-timeline/schema.mjs')
  const {insertKey,replaceLane}=await import('../alan-character-timeline/edit.mjs')
  let tl=createTimeline({duration:4,speechText:'你好',speechTiming:'audio-duration-estimate',
    audio:{name:'voice.wav',offset:.5,duration:2,sha256:'a'.repeat(64),url:'not serialized'}})
  tl=insertKey(tl,'face',0,{expression:'smile',faceControls:{mouthSmileRight:.4,browDownLeft:.2}})
  tl=insertKey(tl,'gaze',0,{gaze:[.2,.3]})
  tl=insertKey(tl,'body',1,{pose:'present'})
  const speech=generateMandarin(tl.speechText,{offset:tl.audio.offset,duration:tl.audio.duration})
  const withKeys=replaceLane(tl,'speech',speech)
  const updated=editSpeechKey(withKeys.tracks.speech,1,{intensity:.63,viseme:'ou'},tl.duration)
  const restored=normalizeTimeline(JSON.parse(JSON.stringify(replaceLane(withKeys,'speech',updated))))
  assert.deepEqual(restored.tracks.face,tl.tracks.face)
  assert.deepEqual(restored.tracks.gaze,tl.tracks.gaze)
  assert.deepEqual(restored.tracks.body,tl.tracks.body)
  assert.equal(restored.tracks.speech[1].value.syllable,'ni')
  assert.equal(restored.tracks.speech[1].value.intensity,.63)
  assert.equal(restored.tracks.speech[1].id,withKeys.tracks.speech[1].id)
  assert.equal(restored.tracks.speech[1].value.viseme,'ou')
  assert.deepEqual(restored.audio,tl.audio)
  assert.ok(!('url' in restored.audio))
})
