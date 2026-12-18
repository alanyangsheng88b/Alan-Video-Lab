// Exercise only shipped controls. Screenshots and downloads stay in owner storage.
import {readFile} from 'node:fs/promises'
import {join} from 'node:path'
import assert from 'node:assert/strict'
import sharp from 'sharp'
import {expect} from '@playwright/test'
import {AnimationMixer,LoopOnce,Vector3} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {sampleState} from '../../packages/alan-character-core/index.mjs'
import {inspectRelease,inspectReleaseZIP} from '../../packages/alan-character-export/index.mjs'
import {stateKey,presetKey} from '../../apps/alan-character-studio/projects.mjs'

const stored=(page,key=stateKey)=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)),key)
const label=(page,name)=>page.getByRole('button',{name,exact:true})
const tab=(page,key)=>page.locator('#tools [data-tab='+key+']')
const frame=async page=>page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))))
const image=async page=>{
 await frame(page)
 const {x,y,width:w,height:h}=await page.locator('#model').boundingBox()
 const png=await page.screenshot({clip:{x:x+w*.23,y:y+h*.25,width:w*.54,height:h*.52},scale:'css'})
 return sharp(png).removeAlpha().raw().toBuffer()
}
function changed(a,b){
 assert.equal(a.length,b.length)
 let n=0
 for(let i=0;i<a.length;i+=3)if(Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2])>50)n++
 assert.ok(n>100,'unchanged character in central viewport crop: '+n)
 return n
}
// Fixed G4 front closeup: a low baseball cap previously hid both eyes in
// the first three beats. Reject a brim-dominated eye band, then inspect the
// private captures. This guard is not an estimate of blink quality.
async function eyeBand(page){
 const {x,y,width:w,height:h}=await page.locator('#model').boundingBox()
 const clip={x:x+w*.355,y:y+h*.476,width:w*.263,height:h*.216}
 const rgb=await sharp(await page.screenshot({clip,scale:'css'})).removeAlpha().raw().toBuffer()
 let dark=0
 for(let i=0;i<rgb.length;i+=3)if(rgb[i]<85&&rgb[i+1]<85&&rgb[i+2]<100)dark++
 return Number((dark*3/rgb.length).toFixed(4))
}
function checkContact(text){
 const points=[...text.matchAll(/PCB · ([左右])手 · 间隙 ([0-9.]+) \/ 穿入 ([0-9.]+) mm/g)]
 assert.deepEqual(points.map(p=>p[1]).sort(),['右','左'])
 assert.ok(points.every(p=>+p[2]<2&&+p[3]<1),'contact warning in two-hand hero frame: '+text)
}
async function review(page,id,source='local'){
 const l=s=>page.locator(s)
 await l('#director-source').selectOption(source)
 await l('#sample-'+id).click()
 await l('#director-preview').click()
 await l('#director-accept, #director-result.failed').first().waitFor()
 const summary=await l('#director-result').innerText()
 assert.equal(await l('#director-result.failed').count(),0,summary)
 assert.match(summary,source==='local'?/离线规则/:/预编排示例/)
 await expect(l('#work')).toHaveAttribute('data-review','after')
 await expect(l('#save')).toBeDisabled()
 await expect(l('#publish')).toBeDisabled()
 await frame(page)
 return {summary,steps:await l('.director-phase').allInnerTexts(),time:+await l('#timebar').inputValue()}
}
async function settle(page,accept){
 const before=await stored(page)
 await page.locator(accept?'#director-accept':'#director-reject').click()
 await expect(page.locator('#work')).toHaveAttribute('data-review','')
 await expect.poll(async()=>(await stored(page))?.collaboration?.log?.length).toBeGreaterThan(before.collaboration.log.length)
 return stored(page)
}
async function A({page,shot}){
 const l=s=>page.locator(s)
 await shot('start')
 const r=await review(page,'A')
 assert.ok(r.steps.length>=3)
 await expect(l('#director-live')).toContainText('PCB')
 const contacts=await l('#director-live').innerText()
 checkContact(contacts)
 console.log('A',JSON.stringify({...r,contacts}))
 const after=await image(page)
 await shot('suggestion')
 const before=await stored(page)
 await l('#compare-before').click()
 await expect(l('#work')).toHaveAttribute('data-review','before')
 const delta=changed(after,await image(page))
 await shot('original')
 await l('#compare-after').click()
 await expect(l('#work')).toHaveAttribute('data-review','after')
 assert.deepEqual(await stored(page),before,'preview leaked into draft')
 const rejected=await settle(page,false)
 assert.deepEqual(rejected.state,before.state)
 assert.deepEqual(rejected.collaboration.scene,before.collaboration.scene)
 assert.equal(rejected.collaboration.log.at(-1).kind,'reject')
 await review(page,'A','authored')
 const rec=await settle(page,true)
 const f=sampleState(rec.state)
 assert.ok(rec.collaboration.scene.objects.pcb)
 assert.ok(rec.collaboration.scene.events.some(e=>e.side==='right'&&e.id==='pcb'))
 assert.ok(f.targets.LeftHand&&f.targets.RightHand&&f.targets.Head)
 assert.ok(f.bones.LeftHandIndex1&&f.bones.RightHandMiddle2)
 assert.ok(f.bones.Spine[0]>0&&f.gaze[1]<0)
 await l('#undo').click()
 await expect.poll(async()=>(await stored(page)).state).toEqual(before.state)
 assert.deepEqual((await stored(page)).collaboration.scene,before.collaboration.scene)
 await l('#redo').click()
 await expect.poll(async()=>(await stored(page)).state).toEqual(rec.state)
 assert.deepEqual((await stored(page)).collaboration.scene,rec.collaboration.scene)
 await shot('approved')
 return {...r,contacts,delta,undoRedo:true,sources:['local-rules','authored']}
}
async function B({page,shot}){
 const l=s=>page.locator(s)
 await l('#lens').click()
 const r=await review(page,'B')
 assert.equal(r.steps.length,3)
 const saved=await settle(page,true)
 const {face,gaze,hands}=saved.state.timeline.tracks
 assert.ok(face.length>=9&&gaze.length>=4)
 assert.equal(hands.length,0)
 const times=[face.find(k=>k.value.faceControls.browDownRight>.5),face.find(k=>k.value.faceControls.eyeBlinkLeft>.95),
  face.find(k=>k.value.expression==='surprised'),face.find(k=>k.value.expression==='happy')]
 assert.ok(times.every((k,i)=>k&&(!i||k.time>times[i-1].time)))
 const changes=[],darkEyeBand=[]
 let previous
 for(const [index,k] of times.entries()){
  await l('#timebar').fill(k.time.toFixed(2))
  const now=await image(page)
  if(previous)changes.push(changed(previous,now))
  previous=now
  darkEyeBand.push(await eyeBand(page))
  await shot(['question','blink','realization','smile'][index])
 }
 assert.ok(darkEyeBand.every(f=>f<.45),'eyes occluded by brim: '+darkEyeBand)
 await l('#play').click()
 await expect(l('#play')).toHaveAttribute('aria-label','暂停')
 await page.waitForFunction(t=>Math.abs(+document.querySelector('#timebar').value-t)>.04,times.at(-1).time)
 await l('#play').click()
 await expect(l('#play')).toHaveAttribute('aria-label','播放')
 return {...r,facialKeys:face.length,gazeKeys:gaze.length,sampledTimes:times.map(k=>k.time),changedPixels:changes,darkEyeBand,played:true}
}
const center=async loc=>{
 await loc.scrollIntoViewIfNeeded()
 const r=await loc.boundingBox()
 assert.ok(r)
 return [r.x+r.width/2,r.y+r.height/2]
}
const distance=(a,b)=>Math.hypot(...a.map((x,i)=>x-b[i]))
const drag=async(page,loc,dx,dy)=>{
 const [x,y]=await center(loc)
 await page.mouse.move(x,y)
 await page.mouse.down()
 await page.mouse.move(x+dx,y+dy,{steps:4})
 await page.mouse.up()
}
// Independent Three.js mixer, not the editor runtime or target tuple. Compare
// the actual exported wrist at every authored display frame, including both ends.
async function offlineWrist(page,out,key){
 await page.locator('#publish').click()
 const bytes=await saveFile(page,label(page,'导出骨骼动画 GLB'),join(out,'C-'+key+'.glb'))
 const receipt=await inspectRelease(bytes)
 assert.equal(receipt.animatedJoints,65)
 assert.equal(receipt.frames,121)
 const gltf=await new GLTFLoader().parseAsync(bytes,'')
 const mixer=new AnimationMixer(gltf.scene)
 const action=mixer.clipAction(gltf.animations[0]).setLoop(LoopOnce,1)
 action.clampWhenFinished=true;action.play()
 const hand=gltf.scene.getObjectByName('mixamorigRightHand')
 assert.ok(hand)
 const result=[]
 for(let i=0;i<receipt.frames;i++){
  mixer.setTime(i/receipt.fps)
  result.push(hand.getWorldPosition(new Vector3()).toArray())
 }
 mixer.stopAllAction()
 mixer.uncacheRoot(gltf.scene)
 await tab(page,'director').click()
 return result
}
async function C({page,shot,out}){
 const l=s=>page.locator(s)
 await review(page,'A')
 const held=await settle(page,true)
 const selectRight=async()=>{
  await tab(page,'rig').click()
  await l('.tree [data-joint=RightHand]').click()
  await expect(l('#joint-handle')).toHaveAttribute('data-joint-name','RightHand')
  await frame(page)
 }
 const point=()=>center(l('#joint-handle .handle-origin'))
 await selectRight()
 const initial=await point()
 await drag(page,l('#joint-handle [data-move=ik]'),-8,-5)
 await expect.poll(async()=>sampleState((await stored(page)).state).targets.RightHand).not.toEqual(sampleState(held.state).targets.RightHand)
 await frame(page)
 const moved=await point(),displacement=distance(initial,moved)
 assert.ok(displacement>4,'manual target failed to move the real bone')
 await shot('manual-hand')
 const wristBefore=await offlineWrist(page,out,'manual')
 await l('#lock-RightHand').click()
 await expect(l('#lock-RightHand')).toHaveAttribute('aria-pressed','true')
 const r=await review(page,'C')
 const locked=await stored(page),manual=sampleState(locked.state)
 assert.ok(locked.collaboration.locks.bones.includes('RightHand'))
 const pins=await l('#director-pins').innerText()
 const contacts=await l('#director-live').innerText()
 const error=Number(pins.match(/右手\s*·\s*([0-9.]+) mm/)?.[1])
 checkContact(contacts)
 console.log('C',JSON.stringify({...r,pins,displacement}))
 await shot('locked')
 assert.ok(error<=2,'solved right hand moved more than 2 mm or measurement missing: '+pins)
 await expect(l('#director-accept')).toBeEnabled()
 const accepted=await settle(page,true),next=sampleState(accepted.state)
 const commands=accepted.collaboration.log.findLast(e=>e.source==='ai'&&e.kind==='commit').commands
 assert.doesNotMatch(JSON.stringify(commands),/RightHand|RightArm/)
 assert.deepEqual(next.targets.RightHand,manual.targets.RightHand)
 assert.deepEqual(next.bones.RightHandMiddle2,manual.bones.RightHandMiddle2)
 assert.notDeepEqual(next.targets.LeftHand,manual.targets.LeftHand)
 assert.notDeepEqual(next.bones.Spine,manual.bones.Spine)
 assert.ok(accepted.state.timeline.tracks.face.length>0)
 assert.deepEqual(accepted.collaboration.scene,locked.collaboration.scene)
 for(let n=0;n<=120;n++)assert.deepEqual(sampleState(accepted.state,n/30).targets.RightHand,sampleState(locked.state,n/30).targets.RightHand)
 await selectRight()
 const retained=await point()
 const projectedError=distance(retained,moved)
 assert.ok(projectedError<1.5,'visible right wrist shifted '+projectedError+' px')
 await shot('locked-final')
 const wristAfter=await offlineWrist(page,out,'accepted')
 const maxBakedWristDriftMm=1000*Math.max(...wristBefore.map((xyz,i)=>distance(xyz,wristAfter[i])))
 assert.ok(maxBakedWristDriftMm<2,'baked locked wrist moved '+maxBakedWristDriftMm+' mm')
 await l('#director-source').selectOption('json')
 await l('#director-prompt').fill(JSON.stringify([{op:'pose.target',target:'RightHand',position:[-.1,.52,.12]}]))
 await l('#director-preview').click()
 await expect(l('#director-result.failed')).toContainText(/锁定|保护|LOCK/)
 assert.deepEqual((await stored(page)).state,accepted.state)
 return {...r,pins,contacts,displacement,projectedError,lockedCurveSamples:121,maxBakedWristDriftMm,blockedLockedJson:true,leftDeltaMm:1000*distance(next.targets.LeftHand,manual.targets.LeftHand)}
}

async function saveFile(page,control,path){
 const [d]=await Promise.all([page.waitForEvent('download',{timeout:100000}),control.click()])
 await d.saveAs(path)
 assert.equal(await d.failure(),null)
 const b=await readFile(path)
 console.log('Saved browser output',d.suggestedFilename(),b.length)
 return b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength)
}
async function D({page,shot,out,ready}){
 const l=s=>page.locator(s)
 const r=await review(page,'D')
 assert.equal(r.steps.length,5)
 assert.equal(await l('#timebar').getAttribute('max'),'10')
 const beats=[]
 let prior
 for(const t of [1.5,3.35,5.25,6.47,7.6,9.6]){
  await l('#timebar').fill(String(t))
  const now=await image(page)
  const measured=await l('#director-live').innerText()
  if(t>2.8)assert.match(measured,/PCB/)
  if(t>=5&&t<=6.6)checkContact(measured)
  beats.push({time:t,measured,changedPixels:prior?changed(now,prior):undefined})
  await shot('beat-'+t)
  prior=now
 }
 console.log('D beats',JSON.stringify(beats))
 const saved=await settle(page,true)
 const {state:s,collaboration:{scene}}=saved
 assert.equal(s.duration,10)
 assert.equal(s.timeline.fps,30)
 assert.equal(s.timeline.speechTiming,'text-estimate')
 const lengths=Object.fromEntries(Object.entries(s.timeline.tracks).map(([k,v])=>[k,v.length]))
 assert.equal(Object.keys(lengths).length,6)
 assert.ok(Object.values(lengths).every(n=>n>0))
 assert.ok(scene.objects.pcb&&scene.events.some(e=>e.id==='pcb'&&e.side==='right'))
 await l('#check-performance').click()
 const report=l('#inspector details[data-section^="采样报告"]')
 await report.waitFor({timeout:75000})
 const metrics=JSON.parse(await report.locator('pre').innerText())
 assert.equal(metrics.samples,81)
 assert.ok(metrics.eyeSamples>0&&metrics.gripSamples>0&&metrics.pointSamples>0)
 await shot('validation')
 const keys=l('.seq-lane.gaze .seq-key')
 const grid=await l('.seq-grid').boundingBox()
 await drag(page,keys.nth(1),grid.width/32,0)
 await expect.poll(async()=>(await stored(page)).state.timeline.tracks.gaze[1].time).not.toEqual(s.timeline.tracks.gaze[1].time)
 const edited=await stored(page)
 for(const lane of Object.keys(lengths))if(lane!=='gaze')assert.deepEqual(edited.state.timeline.tracks[lane],s.timeline.tracks[lane])
 assert.deepEqual(edited.collaboration.scene,scene)
 console.log('D manual key',s.timeline.tracks.gaze[1].time,edited.state.timeline.tracks.gaze[1].time)
 await l('#save').click()
 await l('#presetName').fill('V1.2 讲解 · 手调视线')
 await l('#save-dialog button[type=submit]').click()
 const preset=(await stored(page,presetKey))[0]
 assert.deepEqual(preset.state,edited.state)
 assert.deepEqual(preset.collaboration.scene,scene)
 await page.reload()
 await ready('medium')
 await expect(l('#stored')).toContainText('已恢复本机草稿')
 assert.deepEqual(await stored(page),edited)
 await expect(l('#sequence .seq-key')).toHaveCount(Object.values(lengths).reduce((a,b)=>a+b))
 await shot('reopened')
 await l('#publish').click()
 const files=Object.fromEntries(['project.json','full.glb','motion.glb','performance.zip'].map(name=>[name.split('.')[0],join(out,'D-'+name)]))
 const project=JSON.parse(new TextDecoder().decode(await saveFile(page,label(page,'导出方案 JSON'),files.project)))
 assert.deepEqual(project.state,edited.state)
 assert.deepEqual(project.collaboration.scene,scene)
 const full=await inspectRelease(await saveFile(page,label(page,'导出完整角色 GLB'),files.full))
 assert.equal(full.frames,301)
 assert.deepEqual([full.bones,full.morphs,full.clips],[65,52,1])
 assert.deepEqual(full.sceneData,scene)
 assert.deepEqual(full.state,edited.state)
 const motion=await inspectRelease(await saveFile(page,label(page,'导出骨骼动画 GLB'),files.motion))
 assert.equal(motion.animatedJoints,65)
 assert.equal(motion.triangles,0)
 assert.deepEqual(motion.state,edited.state)
 const zip=await inspectReleaseZIP(await saveFile(page,l('#release-zip'),files.performance))
 assert.equal(zip.manifest.version,'1.2.0')
 assert.deepEqual(zip.manifest.state,edited.state)
 assert.deepEqual(zip.manifest.sceneData,scene)
 for(const kind of ['motion','full','project','performance']){
  await l('#rewind').click()
  assert.equal((await stored(page)).state.time,0)
  await l('#file').setInputFiles(files[kind])
  await expect.poll(async()=>(await stored(page)).state.time,{timeout:60000}).toEqual(edited.state.time)
  await ready('medium')
  const loaded=await stored(page)
  if(kind==='motion'){
   assert.deepEqual(loaded.state.timeline.tracks.hands,edited.state.timeline.tracks.hands)
   assert.equal(loaded.state.timeline.tracks.wardrobe.length,0)
   assert.deepEqual(loaded.collaboration.scene.objects,{})
  }else{
   assert.deepEqual(loaded.state,edited.state)
   assert.deepEqual(loaded.collaboration.scene,scene)
  }
 }
 await tab(page,'director').click()
 await l('#timebar').fill('5.25')
 await frame(page)
 await shot('zip-restored')
 return {...r,beats,metrics,lengths,editedGazeTime:edited.state.timeline.tracks.gaze[1].time,
  reopened:true,frames:full.frames,bones:full.bones,morphs:full.morphs,characterBytes:full.bytes,clipBytes:motion.bytes,
  zipSha:zip.sha256,reimported:Object.keys(files)}
}

async function mobile({page,shot}){
 const l=s=>page.locator(s)
 async function layout(){
  await frame(page)
  const metrics=await page.locator('#model').evaluate(c=>{
   const d=document.documentElement,b=c.getBoundingClientRect()
   return {size:[innerWidth,innerHeight],overflow:d.scrollWidth-d.clientWidth,
    viewport:[b.width,b.height],backing:[c.width,c.height],dpr:devicePixelRatio}
  })
  assert.ok(metrics.overflow<=1&&metrics.viewport.every(v=>v>150),'drawer obscures stage')
  return metrics
 }
 const portrait=await layout()
 await expect(l('#director-preview')).toBeInViewport()
 await shot('portrait')
 await l('#sample-A').tap()
 await l('#director-preview').tap()
 await expect(l('#work')).toHaveAttribute('data-review','after')
 await expect(l('#director-accept')).toBeInViewport()
 await shot('proposal')
 await l('#drawer button[data-side=library]').tap()
 await expect(l('#director-live')).toContainText('PCB')
 const diagnostics=await l('#director-live').innerText()
 await l('#drawer button[data-side=inspector]').tap()
 await l('#compare-before').tap()
 await expect(l('#work')).toHaveAttribute('data-review','before')
 await l('#compare-after').tap()
 await expect(l('#work')).toHaveAttribute('data-review','after')
 await l('#director-accept').tap()
 await expect.poll(async()=>(await stored(page))?.collaboration.scene.objects.pcb).toBeDefined()
 await l('#drawer button[data-side=library]').tap()
 await l('#lock-RightHand').tap()
 await expect(l('#lock-RightHand')).toHaveAttribute('aria-pressed','true')
 await page.setViewportSize({width:844,height:390})
 await l('#drawer button[data-side=inspector]').tap()
 const landscape=await layout()
 await shot('landscape')
 await l('#sample-C').tap()
 await l('#director-preview').tap()
 await expect(l('#work')).toHaveAttribute('data-review','after')
 await expect(l('#director-accept')).toBeEnabled()
 await l('#director-accept').tap()
 await l('#drawer button[data-side=sequence]').tap()
 await expect(l('#sequence .seq-lane.face .seq-key').first()).toBeVisible()
 await shot('sequence')
 return {portrait,landscape,diagnostics,mode:'Chromium touch simulation, not an iPhone or physical Safari'}
}
async function scope({page,shot,out}){
 const l=s=>page.locator(s)
 await l('#director-scope').selectOption('face')
 await l('#director-timed').check()
 await l('#director-from').fill('1')
 await l('#director-to').fill('3')
 const r=await review(page,'B')
 await shot('limited')
 const reviewed=JSON.parse(new TextDecoder().decode(await saveFile(page,l('#director-export'),join(out,'scope-review.json'))))
 assert.ok(reviewed.commands.length>4&&reviewed.commands.every(c=>c.op==='motion.key'&&c.lane==='face'&&c.time>=1&&c.time<=3))
 const declined=await settle(page,false)
 await l('#director-source').selectOption('json')
 await l('#director-prompt').fill(JSON.stringify(reviewed))
 await l('#director-preview').click()
 await expect(l('#work')).toHaveAttribute('data-review','after')
 const rec=await settle(page,true)
 const tracks=rec.state.timeline.tracks
 assert.ok(tracks.face.length>=5&&Object.keys(tracks).filter(k=>k!=='face').every(k=>tracks[k].length===0))
 assert.deepEqual(rec.collaboration.scene,declined.collaboration.scene)
 await l('#director-preview').click()
 await expect(l('#director-result.failed')).toContainText(/版本|工程已变化/)
 assert.deepEqual((await stored(page)).state,rec.state)
 await l('#inspector [data-section^=表演模板] > summary').click()
 page.once('dialog',d=>d.accept('限定 1 到 3 秒'))
 await l('#template-save').click()
 const row=l('#inspector .director-template')
 await expect(row).toContainText('限定 1 到 3 秒')
 await row.locator('button').first().click()
 await expect(l('#work')).toHaveAttribute('data-review','after')
 await settle(page,false)
 await l('#director-source').selectOption('loopback')
 page.once('dialog',d=>d.dismiss())
 await l('#director-preview').click()
 await expect(l('#director-preview')).toBeEnabled()
 await expect(l('#work')).toHaveAttribute('data-review','')
 return {...r,limitedFaceKeys:tracks.face.length,revisionRejected:true,templateReplayed:true,loopbackCancelled:true}
}

export const suites={A,B,C,D,mobile,scope}
