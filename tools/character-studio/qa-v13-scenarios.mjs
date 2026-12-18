// Private, real video acceptance. No raw frames, URLs, landmarks or downloadable
// GLBs belong in a report or source control. The input dir must contain licensed,
// consented A–D.webm sources. "combined" runs all three detectors on C, not a
// substitute for the separate electronics interaction acceptance target.
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {join} from 'node:path'
import {createHash} from 'node:crypto'
import {expect} from '@playwright/test'
import sharp from 'sharp'
import {AnimationMixer,LoopOnce,Vector3} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {inspectRelease,inspectReleaseZIP} from '../../packages/alan-character-export/index.mjs'
import {stateKey,presetKey} from '../../apps/alan-character-studio/projects.mjs'

export const suites={
 A:{part:'body',angle:'front',t:3.5,lane:'body'},
 B:{part:'face',calibrate:true,t:1.75,lane:'face'},
 B2:{part:'face',t:1.2,lane:'face'},
 C:{part:'hands',t:2,lane:'hands'},
 D:{part:'hands',t:4,lane:'hands'},
 combined:{part:'all',source:'C',t:1.4,lane:'hands',exports:true}
}
const stored=(page,key=stateKey)=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)),key)
const frame=page=>page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))))
const digest=b=>createHash('sha256').update(b).digest('hex')
const saveFile=async(page,control,path)=>{
 const [d]=await Promise.all([page.waitForEvent('download',{timeout:100000}),control.click()])
 await d.saveAs(path)
 assert.equal(await d.failure(),null)
 const b=await readFile(path)
 console.log('Saved browser output',d.suggestedFilename(),b.length)
 return b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength)
}
async function actorPixels(page){
 await frame(page)
 const {x,y,width:w,height:h}=await page.locator('#model').boundingBox()
 const png=await page.screenshot({clip:{x:x+w*.18,y:y+h*.14,width:w*.64,height:h*.72},scale:'css'})
 return sharp(png).removeAlpha().raw().toBuffer()
}
function difference(a,b){
 assert.equal(a.length,b.length)
 let n=0
 for(let i=0;i<a.length;i+=3)if(Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2])>50)n++
 return n
}
function describeRaw(raw){
 const f=raw.frames
 assert.equal(f.length,raw.report.sampleCount)
 assert.ok(f.length>5 && f.every((v,i)=>Number.isFinite(v.t)&&(!i||v.t>f[i-1].t)),'non-monotone source PTS')
 const n=pred=>f.filter(pred).length
 return {samples:f.length,seconds:raw.sourceRange,elapsedMs:raw.report.elapsedMs,
   pose33:n(v=>v.pose?.landmarks?.length===33),face478:n(v=>v.face?.landmarks?.length===478),
   oneOrBothHands21:n(v=>v.hands?.some(h=>h.landmarks?.length===21)),bothHands21:n(v=>v.hands?.filter(h=>h.landmarks?.length===21).length===2)}
}
export async function captureScenario({name,page,shot,ready,out,inputs,result}){
 const suite=suites[name],source=suite.source??name,l=s=>page.locator(s)
 const heap=()=>page.evaluate(()=>performance.memory?.usedJSHeapSize??null)
 result.documentJsHeapBytes=[await heap()]
 const file=join(inputs,source+'.webm')
 result.source=source
 result.sha256=digest(await readFile(file))
 result.scope=suite.part
 await l('#capture-input').setInputFiles(file)
 await l('#capture-analyze,.capture-error').first().waitFor({state:'visible'})
 if(await l('.capture-error').count())throw Error(await l('.capture-error').first().innerText())
 await l('#capture-part').selectOption(suite.part)
 if(suite.angle)await l('#capture-angle').selectOption(suite.angle)
 if(suite.calibrate){
  await l('details:has(#capture-neutral)>summary').click()
  await l('#capture-neutral').check()
 }
 await expect.poll(()=>l('#capture-reference').evaluate(v=>v.readyState)).toBeGreaterThanOrEqual(2)
 // Some WebM streams have a nonzero first packet. Verify the actual two
 // adjacent packet steps against each other, never a nominal 1/fps increment.
 const pts=()=>l('#capture-reference').evaluate(v=>v.currentTime)
 const initialPts=await pts()
 await l('#capture-frame-next').click()
 await expect.poll(pts).toBeGreaterThan(initialPts)
 const firstStep=await pts()
 await l('#capture-frame-next').click()
 await expect.poll(pts).toBeGreaterThan(firstStep)
 const secondStep=await pts()
 await l('#capture-frame-prev').click()
 await expect.poll(async()=>Math.abs(await pts()-firstStep)).toBeLessThan(.001)
 result.steppedPts=[initialPts,firstStep,secondStep,await pts()]
 const before=await stored(page)
 const started=performance.now()
 await l('#capture-analyze').click()
 await l('#capture-accept,.capture-error').first().waitFor({state:'visible',timeout:150000})
 result.wallMs=Math.round(performance.now()-started)
 if(await l('.capture-error').count())throw Error(await l('.capture-error').first().innerText())
 await expect(l('#work')).toHaveAttribute('data-review','after')
 await expect(l('#save')).toBeDisabled()
 await expect(l('#publish')).toBeDisabled()
 const saved=await stored(page)
 if(before)assert.deepEqual(saved.state.timeline,before.state.timeline)
 result.documentJsHeapBytes.push(await heap())
 const sourceClock=()=>l('#capture-reference').evaluate(v=>({time:v.currentTime,paused:v.paused,seeking:v.seeking,rate:v.playbackRate}))
 const seek=async t=>{
  await l('#timebar').fill(String(t))
  await expect.poll(async()=>{const x=await sourceClock();return x.seeking?Infinity:Math.abs(x.time-t)},{timeout:12000}).toBeLessThan(.04)
  await frame(page)
 }
 await seek(.25)
 await l('#capture-speed').selectOption('0.5')
 await l('#play').click()
 await expect.poll(async()=>{const x=await sourceClock();return !x.paused&&x.rate===.5&&x.time>.34&&+await l('#timebar').inputValue()>.30},{timeout:15000}).toBe(true)
 await l('#play').click()
 await expect.poll(async()=>(await sourceClock()).paused).toBe(true)
 await expect.poll(async()=>Math.abs((await sourceClock()).time-Number(await l('#timebar').inputValue()))).toBeLessThan(.06)
 result.pause=await sourceClock()
 await l('#capture-speed').selectOption('1')
 await seek(suite.t)
 result.atFrame=await sourceClock()
 await shot('after')
 await l('#model').screenshot({path:join(out,name+'-actor.png'),timeout:60000})
 const after=await actorPixels(page)
 await l('#capture-ab-a').click()
 await expect(l('#work')).toHaveAttribute('data-review','before')
 const baseline=await actorPixels(page)
 result.actorChangedPixels=difference(after,baseline)
 await expect.poll(async()=>Math.abs((await sourceClock()).time-suite.t)).toBeLessThan(.04)
 await shot('before')
 await l('#capture-ab-b').click()
 await expect(l('#work')).toHaveAttribute('data-review','after')
 const raw=JSON.parse(new TextDecoder().decode(await saveFile(page,l('#capture-raw-export'),join(out,name+'-raw.json'))))
 result.detections=describeRaw(raw)
 console.log(name,JSON.stringify(result))
 const overlay=await l('#capture-points').evaluate(c=>c.getContext('2d').getImageData(0,0,c.width,c.height).data.some(x=>x!==0))
 result.overlay=overlay
 await l('#capture-accept').click()
 await expect(l('#work')).toHaveAttribute('data-review','')
 await expect.poll(async()=>(await stored(page))?.takes?.length).toEqual(1)
 const edited=await stored(page)
 assert.ok(!/blob:|landmarks|\.webm|data:video\//i.test(JSON.stringify(edited)),'project retained source data')
 result.keys=Object.fromEntries(Object.entries(edited.state.timeline.tracks).map(([k,v])=>[k,v.length]))
 assert.ok(result.keys[suite.lane]>1,'no editable keys in expected lane')
 await shot('accepted')
 await l('#undo').click()
 await expect.poll(async()=>JSON.stringify((await stored(page)).state.timeline)).toEqual(JSON.stringify(saved.state.timeline))
 await l('#redo').click()
 await expect.poll(async()=>JSON.stringify((await stored(page)).state.timeline)).toEqual(JSON.stringify(edited.state.timeline))
 await l('#save').click()
 await l('#presetName').fill('V1.3 捕捉 '+name)
 await l('#save-dialog button[type=submit]').click()
 await expect.poll(async()=>(await stored(page,presetKey))?.length).toBeGreaterThan(0)
 const preset=(await stored(page,presetKey))[0]
 assert.deepEqual(preset.state,edited.state)
 await page.reload()
 await ready('medium')
 await expect(l('#stored')).toContainText('已恢复本机草稿')
 const restored=await stored(page)
 assert.deepEqual(restored.state,edited.state)
 assert.deepEqual(restored.takes,edited.takes)
 result.documentJsHeapBytes.push(await heap())
 result.undoRedoReopen=true
 await shot('reopened')
 if(suite.exports)await checkExports({page,out,ready,name,restored,result,shot})
 assert.ok(result.actorChangedPixels>20,'rendered actor did not visibly change between A/B')
 assert.ok(overlay,'missing keypoint overlay at marked test time')
}

async function checkExports({page,out,ready,name,restored,result,shot}){
 const l=s=>page.locator(s),button=name=>page.getByRole('button',{name,exact:true})
 const files=Object.fromEntries(['project.json','full.glb','motion.glb','performance.zip'].map(path=>[path.split('.')[0],join(out,name+'-'+path)]))
 const get=(title,k)=>saveFile(page,button(title),files[k])
 const s=restored.state
 assert.ok(s.time>0,'need a nonzero import marker')
 await l('#publish').click()
 const project=JSON.parse(new TextDecoder().decode(await get('导出方案 JSON','project')))
 assert.deepEqual(project.state,s)
 assert.deepEqual(project.takes,restored.takes)
 const fullBytes=await get('导出完整角色 GLB','full')
 const full=await inspectRelease(fullBytes)
 assert.deepEqual([full.bones,full.morphs,full.clips],[65,52,1])
 assert.deepEqual(full.state,s)
 const motionBytes=await get('导出骨骼动画 GLB','motion')
 const motion=await inspectRelease(motionBytes)
 assert.equal(motion.animatedJoints,65)
 assert.equal(motion.triangles,0)
 assert.equal(motion.frames,full.frames)
 assert.deepEqual(motion.state,s)
 const zipBytes=await saveFile(page,l('#release-zip'),files.performance)
 const zip=await inspectReleaseZIP(zipBytes)
 assert.equal(zip.manifest.version,'1.3.0')
 assert.deepEqual(zip.manifest.state,s)
 // Validate animation independently, not just by trusting project metadata.
 const gltf=await new GLTFLoader().parseAsync(motionBytes,'')
 const mixer=new AnimationMixer(gltf.scene)
 const action=mixer.clipAction(gltf.animations[0]).setLoop(LoopOnce,1)
 action.clampWhenFinished=true;action.play()
 const wr=['mixamorigLeftHand','mixamorigRightHand'].map(k=>gltf.scene.getObjectByName(k))
 assert.ok(wr.every(v=>v?.isBone||v?.isObject3D),'missing wrist joints')
 const drift=wr.map(()=>0),start=wr.map(v=>v.getWorldPosition(new Vector3()))
 for(let i=0;i<motion.frames;i++){
  mixer.setTime(i/motion.fps)
  wr.forEach((v,j)=>{
   const p=v.getWorldPosition(new Vector3())
   assert.ok(p.toArray().every(Number.isFinite))
   if(i===0)start[j]=p
   else drift[j]=Math.max(drift[j],start[j].distanceTo(p))
  })
 }
 assert.ok(Math.max(...drift)>.001,'no moving wrist in exported animation')
 mixer.stopAllAction();mixer.uncacheRoot(gltf.scene)
 result.exports={bones:full.bones,morphs:full.morphs,frames:motion.frames,fps:motion.fps,wristDisplacementFromFrameZero:drift,bytes:{full:fullBytes.byteLength,motion:motionBytes.byteLength,zip:zipBytes.byteLength},reopened:[]}
 for(const kind of ['motion','full','project','performance']){
  await l('#rewind').click()
  await expect.poll(async()=>(await stored(page)).state.time).toEqual(0)
  await l('#file').setInputFiles(files[kind])
  await expect.poll(async()=>(await stored(page)).state.time,{timeout:60000}).toEqual(s.time)
  await ready('medium')
  const loaded=await stored(page)
  if(kind==='motion'){
   assert.deepEqual(loaded.state.timeline.tracks.hands,s.timeline.tracks.hands)
   assert.equal(loaded.state.timeline.tracks.wardrobe.length,0)
  }else assert.deepEqual(loaded.state,s)
  if(kind==='project')assert.deepEqual(loaded.takes,restored.takes)
  result.exports.reopened.push(kind)
 }
 await shot('zip-restored')
}
