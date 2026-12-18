// Operate through the shipped UI. Read only the public save format and exported
// artifacts; never inject an actor, manipulate its state or synthesize shaders.
import {readFile} from 'node:fs/promises'
import {join} from 'node:path'
import assert from 'node:assert/strict'
import sharp from 'sharp'
import {expect} from '@playwright/test'
import {FACE_CONTROLS} from '../../packages/alan-character-core/catalog.mjs'
import {checkVoice} from '../../packages/alan-character-viseme/browser-check.mjs'
import {inspectRelease,inspectReleaseZIP} from '../../packages/alan-character-export/index.mjs'
import {stateKey,presetKey} from '../../apps/alan-character-studio/projects.mjs'

const lanes=['body','hands','face','speech','gaze','wardrobe']
const button=(page,name)=>page.getByRole('button',{name,exact:true})
const tab=(page,k)=>page.locator('#tools [data-tab="'+k+'"]')
const stored=(page,k)=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)),k)
const draft=async page=>(await stored(page,stateKey))?.state
const commit=async(page,action)=>{
  const previous=await draft(page)
  await action()
  await expect.poll(()=>draft(page),{timeout:7000,message:'edit did not change the persisted project'}).not.toEqual(previous)
  return draft(page)
}
const anchor=async locator=>{
  await locator.scrollIntoViewIfNeeded()
  const box=await locator.boundingBox()
  assert.ok(box,'cannot measure '+locator)
  return {x:box.x+box.width/2,y:box.y+box.height/2}
}
const drag=async(page,source,dx,dy)=>{
  const {x,y}=source.boundingBox?await anchor(source):source
  await page.mouse.move(x,y)
  await page.mouse.down()
  await page.mouse.move(x+dx,y+dy,{steps:4})
  await page.mouse.up()
}
const layout=async page=>{
  const info=await page.locator('#model').evaluate(c=>{
    const d=document.documentElement,r=c.getBoundingClientRect()
    return {size:[innerWidth,innerHeight],overflow:d.scrollWidth-d.clientWidth,
      canvas:[Math.round(r.width),Math.round(r.height)],buffer:[c.width,c.height]}
  })
  assert.ok(info.overflow<=1,'document scrolls horizontally')
  assert.ok(info.canvas.every(n=>n>=128),'preview clipped')
  return info
}
const image=async page=>{
  const rect=await page.locator('#model').boundingBox()
  // Crop out fixed toolbar, camera controls and transient status messages.
  const clip={x:rect.x+rect.width*.15,y:rect.y+rect.height*.29,width:rect.width*.7,height:rect.height*.49}
  const png=await page.screenshot({clip,scale:'css'})
  return sharp(png).removeAlpha().raw().toBuffer()
}
function difference(before,after){
  assert.equal(before.length,after.length)
  let count=0
  for(let i=0;i<before.length;i+=3){
    const diff=Math.abs(before[i]-after[i])+Math.abs(before[i+1]-after[i+1])+Math.abs(before[i+2]-after[i+2])
    if(diff>45) count++
  }
  assert.ok(count>100,'no material visual change on the unadorned stage')
  return count
}
async function saveFile(page,control,path){
  const [d]=await Promise.all([page.waitForEvent('download',{timeout:90000}),control.click()])
  await d.saveAs(path)
  console.log("Verified browser download:", d.suggestedFilename())
  assert.equal(await d.failure(),null)
  const b=await readFile(path)
  return b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength)
}

export async function qaRig({page,shot,ready}){
  const L=s=>page.locator(s),B=n=>button(page,n)
  await shot('start')
  const stage=await layout(page),before=await image(page)
  await tab(page,'rig').click()
  await expect(L('.tree [data-joint]')).toHaveCount(65)
  await expect(L('#joint-handle')).toHaveAttribute('data-joint-name','LeftHand')
  const handle=L('#joint-handle .handle-origin')
  const left=await anchor(handle)
  // Pick the hand again through its projected bone on the canvas, not the tree.
  await L('[data-joint=RightHand]').click()
  await expect(L('#joint-handle')).toHaveAttribute('data-joint-name','RightHand')
  await page.mouse.click(left.x,left.y)
  await expect(L('#joint-handle')).toHaveAttribute('data-joint-name','LeftHand')
  const ik=L('#joint-handle [data-move=ik]')
  const target=await commit(page,()=>drag(page,ik,-33,22))
  assert.equal(target.targets.LeftHand.length,3)
  const moved=await anchor(handle)
  const reachPx=Math.hypot(left.x-moved.x,left.y-moved.y)
  assert.ok(reachPx>8,'real end effector did not move')
  await L('#inspector .constraint').waitFor()
  await shot('hand-ik')
  const pole=await commit(page,()=>drag(page,L('#joint-handle [data-move=pole]'),-14,12))
  assert.deepEqual(pole.targets.LeftHand,target.targets.LeftHand)
  assert.equal(pole.targets.LeftArmPole.length,3)
  const fk=await commit(page,()=>drag(page,L('#joint-handle [data-axis=X]'),22,-4))
  assert.ok(fk.bones.LeftHand[0]>.1)
  await L('#undo').click()
  await expect.poll(()=>draft(page)).toEqual(pole)
  await L('#redo').click()
  await expect.poll(()=>draft(page)).toEqual(fk)
  const grip=await commit(page,()=>page.getByLabel('整手抓握',{exact:true}).fill('0.72'))
  const fingers=Object.keys(grip.bones).filter(b=>/^LeftHand.+[123]$/.test(b))
  assert.ok(fingers.length>=10,'hand grip did not articulate the fingers')
  assert.ok(!Object.keys(grip.bones).some(b=>b.startsWith('RightHand')))
  await L('[data-section="独立手指"] summary').click()
  const finger=await commit(page,()=>page.getByLabel('食指',{exact:true}).fill('0.25'))
  assert.notDeepEqual(finger.bones.LeftHandIndex2,grip.bones.LeftHandIndex2)
  assert.deepEqual(finger.bones.LeftHandMiddle2,grip.bones.LeftHandMiddle2)
  await B('复制').click()
  const mirrored=await commit(page,()=>B('镜像').click())
  assert.equal(mirrored.targets.RightHand[0],-finger.targets.LeftHand[0])
  assert.ok(!mirrored.targets.LeftHand)
  const pasted=await commit(page,()=>B('粘贴').click())
  assert.deepEqual(pasted.targets,finger.targets)
  assert.deepEqual(pasted.bones,finger.bones)
  await B('隐藏骨骼').click()
  await expect(L('#joint-handle')).toBeHidden()
  const changedPixels=difference(before,await image(page))
  await shot('edited')
  await B('显示骨骼').click()
  await commit(page,()=>page.getByLabel('X 目标',{exact:true}).fill('1.5'))
  await expect(L('#inspector .constraint.warning')).toContainText('约束限制')
  await shot('restricted')
  await L('#undo').click()
  await expect.poll(()=>draft(page)).toEqual(pasted)
  await L('[data-joint=LeftFoot]').click()
  await expect(L("#add-key")).toHaveText("＋身体帧")
  const grounded=await commit(page,()=>B('脚底贴地').click())
  assert.ok(grounded.targets.LeftFoot[1]>0&&grounded.targets.LeftFoot[1]<.15)
  await shot('foot')
  const t=await commit(page,()=>B('T 姿').click())
  const a=await commit(page,()=>B('A 姿').click())
  assert.notDeepEqual(t.bones,a.bones)
  const reset=await commit(page,()=>B('默认').click())
  assert.deepEqual(reset.targets,{})
  assert.deepEqual(reset.bones,{})
  await B('粘贴').click()
  await expect.poll(async()=>(await draft(page)).bones).toEqual(pasted.bones)
  await tab(page,'model').click()
  const tiers=[]
  for(const tier of ['low','closeup','v112','medium']){
    const at=performance.now()
    if(tier==='v112') await B('对照 V11.2').click()
    else await L('[data-quality='+tier+']').click()
    await ready(tier)
    const saved=await draft(page)
    assert.deepEqual(saved.targets,pasted.targets)
    assert.deepEqual(saved.bones,pasted.bones)
    tiers.push({tier,ms:Math.round(performance.now()-at)})
  }
  return {stage,reachPx,changedPixels,independentLeftFingerJoints:fingers.length,groundY:grounded.targets.LeftFoot[1],tiers}
}

export async function qaVoice({page,shot}){
  const summary=await checkVoice(page)
  await expect(page.locator('.voice-panel')).toContainText('非音频强制对齐')
  await expect(page.locator('#library .card canvas[data-rendered=true]')).toHaveCount(12,{timeout:60000})
  await expect(page.locator('#sequence [data-lane=speech] .seq-key')).toHaveCount(summary.mouthKeys)
  const state=await draft(page)
  assert.equal(state.timeline.speechTiming,'manual')
  const keys=state.timeline.tracks.speech
  assert.equal(keys[1].value.viseme,'oh')
  assert.equal(keys[1].value.intensity,.64)
  const voice=page.locator('.voice-panel')
  const labels=await page.locator('#inspector input[type=range]').evaluateAll(inputs=>inputs.map(input=>input.getAttribute('aria-label')))
  assert.equal(FACE_CONTROLS.length,52)
  for(const {id,label} of FACE_CONTROLS){
    assert.ok(labels.includes(id==='jawOpen'?'下颌开合':label),'control missing '+id)
  }
  // Hold the same scene, clock, expression and camera. Change only a viseme.
  await voice.locator('select').first().selectOption('2')
  await expect(voice.getByLabel('发音形状')).toHaveValue('aa')
  const opening=await image(page)
  await shot('aa')
  await voice.getByLabel('发音形状').selectOption('mbp')
  const closed=await commit(page,()=>voice.getByRole('button',{name:'应用到这一帧'}).click())
  assert.equal(closed.time,keys[2].time)
  assert.equal(closed.timeline.tracks.speech[2].value.viseme,'mbp')
  const mouthPixels=difference(opening,await image(page))
  await shot('mbp')
  await voice.getByLabel('时间（秒）',{exact:true}).fill('0.245')
  const retimed=await commit(page,()=>voice.getByRole('button',{name:'应用到这一帧'}).click())
  assert.equal(retimed.timeline.tracks.speech[2].time,.245)
  assert.equal(retimed.timeline.tracks.speech[2].id,keys[2].id)
  await page.locator('#undo').click()
  await expect.poll(()=>draft(page)).toEqual(closed)
  await page.locator('#undo').click()
  await expect.poll(async()=>(await draft(page)).timeline.tracks.speech).toEqual(keys)
  await shot('speech')
  const old=await image(page)
  const smile=await commit(page,()=>page.locator('[data-expression=happy]').click())
  assert.deepEqual(smile.timeline.tracks.speech,keys)
  assert.equal(smile.expression,'happy')
  const changedPixels=difference(old,await image(page))
  await shot('expression')
  return {...summary,changedPixels,mouthPixels,exposedFaceControls:52,retimed:true}
}

export async function qaTimeline({page,shot,ready,out}){
  const L=s=>page.locator(s),B=n=>button(page,n)
  await expect(L('#sequence [data-record]')).toHaveCount(6)
  await L('#toggle-sequence').click()
  await expect(L('#sequence')).toBeHidden()
  await L('#toggle-sequence').click()
  await expect(L('#sequence')).toBeVisible()
  await L('#timebar').fill('1')
  for(const lane of lanes) await L('[data-record='+lane+']').click()
  await expect(L('.seq-key')).toHaveCount(6)
  await expect.poll(async()=>Object.keys((await draft(page))?.timeline?.tracks??{}).length).toBe(6)
  await expect.poll(async()=>(await draft(page)).timeline.tracks.wardrobe.length).toBe(1)
  const original=await draft(page)
  const {tracks}=original.timeline
  for(const lane of lanes) assert.equal(tracks[lane][0].time,1,lane)
  console.log('Six lanes recorded; editing frames')
  await B('下一帧').click()
  await expect(L('.seq-corner')).toHaveText('31f · 30')
  await B('上一帧').click()
  await expect(L('.seq-corner')).toHaveText('30f · 30')
  const first=L('.seq-lane.face .seq-key')
  const grid=await L('.seq-grid').boundingBox()
  await drag(page,first,grid.width/8,0)
  await expect(L('.seq-corner')).toHaveText('45f · 30')
  await expect.poll(async()=>(await draft(page)).timeline.tracks.face[0].time).toBe(1.5)
  await L('[aria-label="关键帧缓动"]').selectOption('hold')
  await expect(first).toHaveAttribute('data-ease','hold')
  await L('#edit-selection').click()
  await L('.seq-dialog input[type=range]').first().fill('0.22')
  await L('.seq-dialog button[type=submit]').click()
  await expect(first).toHaveAttribute('data-ease','custom')
  await expect.poll(async()=>(await draft(page)).timeline.tracks.face[0].ease).toEqual([.22,0,.58,1])
  // Marquee select three untouched lanes, copy, paste, delete and travel history.
  const low=await anchor(L('.seq-lane.wardrobe .seq-key'))
  const high=await anchor(L('.seq-lane.speech .seq-key'))
  await drag(page,{x:high.x-30,y:high.y},60,low.y-high.y)
  await expect(L('.seq-key[aria-pressed=true]')).toHaveCount(3)
  await B('复制所选 (⌘/Ctrl C)').click()
  await L('#timebar').fill('2.5')
  await B('粘贴到当前帧 (⌘/Ctrl V)').click()
  await expect(L('.seq-key')).toHaveCount(9)
  await B('删除所选 (Delete)').click()
  await expect(L('.seq-key')).toHaveCount(6)
  await L('#undo').click()
  await expect(L('.seq-key')).toHaveCount(9)
  await L('#redo').click()
  await expect(L('.seq-key')).toHaveCount(6)
  await B('放大时间轴').click()
  await expect(L('.seq-bar output').first()).toHaveText('2×')
  await B('缩小时间轴').click()
  await L('#timebar').fill('0.5')
  await L('[aria-label="选择要插入的动作"]').selectOption('greet')
  console.log('Frames and marquee pass; editing clip')
  await L('#add-clip').click()
  await expect(L('.seq-clip')).toHaveCount(1)
  await L('#edit-selection').click()
  await L('.seq-dialog [aria-label="片段速度"]').fill('1.25')
  await L('.seq-dialog [aria-label="淡入"]').fill('0.2')
  await L('.seq-dialog [aria-label="淡出"]').fill('0.3')
  await L('.seq-dialog input[type=checkbox]').uncheck()
  await L('.seq-dialog button[type=submit]').click()
  await expect.poll(async()=>(await draft(page)).timeline.clips[0]?.speed).toBe(1.25)
  const clip=L('.seq-clip')
  await commit(page,()=>drag(page,clip,grid.width/8,0))
  const trimmed=await commit(page,()=>drag(page,L('.seq-clip [data-edge=left]'),grid.width/8,0))
  const c=trimmed.timeline.clips[0]
  assert.equal(c.start,1.5)
  assert.equal(c.duration,1.5)
  assert.equal(c.offset,.625)
  assert.equal(c.loop,false)
  assert.equal(c.fadeIn,.2)
  assert.equal(c.fadeOut,.3)
  console.log('Clip and source phase pass; adding simultaneous edits')
  await L('#timebar').fill('2.2')
  await tab(page,'rig').click()
  const hand=await commit(page,()=>drag(page,L('#joint-handle [data-axis=X]'),25,-4))
  assert.equal(hand.timeline.tracks.hands.length,2)
  assert.equal(hand.timeline.tracks.hands[1].time,2.2)
  assert.ok(hand.timeline.tracks.hands[1].value.bones.LeftHand[0]>.1)
  assert.deepEqual(hand.timeline.tracks.body,tracks.body)
  await tab(page,'wardrobe').click()
  const custom=await commit(page,()=>L('[data-slot=cap]').click())
  assert.equal(custom.timeline.tracks.wardrobe[1].value.wardrobe.cap,false)
  await tab(page,'face').click()
  const acting=await commit(page,()=>L('[data-expression=laugh]').click())
  assert.equal(acting.timeline.tracks.face[1].value.expression,'laugh')
  assert.equal(acting.timeline.tracks.speech.length,1)
  await expect(L('#library .card canvas[data-rendered=true]')).toHaveCount(12,{timeout:60000})
  await shot('six-tracks')
  console.log('Studio FK + wardrobe + emotion on clip; reopening')
  await L('#save').click()
  await L('#presetName').fill('骨骼和表情联调')
  await L('#save-dialog button[type=submit]').click()
  assert.deepEqual((await stored(page,presetKey))[0].state,acting)
  await page.reload()
  await ready('medium')
  await expect(L('#stored')).toContainText('已恢复本机草稿')
  await expect(L('.seq-key')).toHaveCount(9)
  await expect(L('.seq-clip')).toHaveCount(1)
  await L('#publish').click()
  await shot('assets')
  const project=join(out,'project.json'),full=join(out,'performance.glb'),motion=join(out,'motion.glb'),offline=join(out,'offline.zip')
  const json=JSON.parse(new TextDecoder().decode(await saveFile(page,B('导出方案 JSON'),project)))
  assert.deepEqual(json.state,acting)
  const actor=await inspectRelease(await saveFile(page,B('导出完整角色 GLB'),full))
  assert.equal(actor.bones,65)
  assert.equal(actor.morphs,52)
  assert.equal(actor.clips,1)
  assert.deepEqual(actor.state,acting)
  const clipOnly=await inspectRelease(await saveFile(page,B('导出骨骼动画 GLB'),motion))
  assert.equal(clipOnly.animatedJoints,65)
  assert.equal(clipOnly.triangles,0)
  assert.deepEqual(clipOnly.state,acting)
  await L('#release-version').fill('1.1.5')
  const archive=await inspectReleaseZIP(await saveFile(page,L('#release-zip'),offline))
  assert.equal(archive.manifest.version,'1.1.5')
  assert.deepEqual(archive.manifest.state,acting)
  console.log('All four downloads validated; reimporting')
  for(const file of [project,motion,full,offline]){
    await L('#rewind').click()
    assert.equal((await draft(page)).time,0)
    await L('#file').setInputFiles(file)
    await ready('medium')
    await expect.poll(async()=>(await draft(page)).time).toBe(2.2)
    const loaded=await draft(page)
    if(file===motion){
      assert.deepEqual(loaded.timeline.clips,acting.timeline.clips)
      assert.deepEqual(loaded.timeline.tracks.hands,acting.timeline.tracks.hands)
      assert.equal(loaded.timeline.tracks.wardrobe.length,0)
    } else assert.deepEqual(loaded,acting)
  }
  const invalid={...json,sourceSha256:'0'.repeat(64)}
  await L('#file').setInputFiles({name:'invalid.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(invalid))})
  await expect(L('#message.error')).toContainText('校验码不一致')
  assert.deepEqual(await draft(page),acting)
  return {lanes,keys:9,clip:c,reopened:true,rejectedMismatch:true,
    characterBytes:actor.bytes,animatedJoints:clipOnly.animatedJoints,motionBytes:clipOnly.bytes,
    version:archive.manifest.version,reimported:['project','motion','character','offline']}
}

// This private, synthetic Chromium context has no access to a personal browser.
// Dispatch touch contacts in CSS pixels (including multi-pointer pinching) via
// the browser's native test protocol rather than replacing application handlers.
export async function qaMobile({page,shot}){
  const L=s=>page.locator(s)
  const cdp=await page.context().newCDPSession(page)
  async function touch(paths){
    const dispatch=(type,touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints})
    const at=f=>paths.map(({x,y,dx,dy},id)=>({x:x+dx*f,y:y+dy*f,id:id+1}))
    await dispatch('touchStart',at(0))
    for(let i=1;i<=5;i++) await dispatch('touchMove',at(i/5))
    await dispatch('touchEnd',[])
  }
  const portrait=await layout(page)
  const center=await anchor(L('#model'))
  await shot('portrait')
  const initial=await image(page)
  await touch([{...center,dx:58,dy:-8}])
  const rotated=await image(page)
  const rotatedPixels=difference(initial,rotated)
  await touch([-1,1].map(d=>({x:center.x+d*50,y:center.y,dx:d*18,dy:0})))
  const zoom=await image(page)
  const zoomPixels=difference(rotated,zoom)
  await touch([-1,1].map(d=>({x:center.x+d*50,y:center.y,dx:15,dy:12})))
  const panPixels=difference(zoom,await image(page))
  await L('#reset').tap()
  await tab(page,'rig').tap()
  await expect(L('#joint-handle[data-joint-name=LeftHand]')).toBeVisible()
  const hand=await anchor(L('#joint-handle [data-move=ik]'))
  const edited=await commit(page,()=>touch([{...hand,dx:-24,dy:18}]))
  assert.equal(edited.targets.LeftHand.length,3)
  await shot('rig')
  await L('#drawer [data-side=sequence]').tap()
  await L('[data-record=hands]').tap()
  await expect(L('.seq-lane.hands .seq-key')).toHaveCount(1)
  await page.setViewportSize({width:844,height:390})
  await expect(L('#sequence')).toBeVisible()
  const landscape=await layout(page)
  await shot('landscape')
  const key=L('.seq-lane.hands .seq-key')
  const first=await anchor(key)
  const grid=await L('.seq-grid').boundingBox()
  const state=await commit(page,()=>touch([{...first,dx:grid.width*.25,dy:0}]))
  const after=state.timeline.tracks.hands[0]
  assert.equal(Math.round(after.time*30),56)
  assert.deepEqual(after.value.targets.LeftHand,edited.targets.LeftHand)
  await L('#undo').tap()
  await expect.poll(async()=>Math.round((await draft(page)).timeline.tracks.hands[0].time*30)).toBe(26)
  await L('#redo').tap()
  await expect.poll(async()=>Math.round((await draft(page)).timeline.tracks.hands[0].time*30)).toBe(56)
  await tab(page,'wardrobe').tap()
  await L('[data-slot=cap]').tap()
  await expect(L('[data-slot=cap]')).toHaveAttribute('aria-pressed','false')
  await L('#publish').tap()
  await expect(L('#release-zip')).toBeVisible()
  await shot('publish')
  await cdp.detach()
  return {portrait,landscape,rotatedPixels,zoomPixels,panPixels,dragFrames:[26,56],mode:'Chromium emulation, touch input, DPR 2; not Safari or a physical phone'}
}
