import {test} from 'node:test'
import assert from 'node:assert/strict'
import {openSession} from './studio-session.mjs'
import {createState} from '../../packages/alan-character-core/index.mjs'
import {project,readProject,history} from './projects.mjs'
const manifest={models:{medium:{sha256:'c'.repeat(64)}}}
const record=session=>project(session.document.state,manifest,{},session.metadata())
const hand={op:'pose.target',target:'RightHand',position:[-.18,.49,.1]}
const left={op:'pose.target',target:'LeftHand',position:[.2,.5,.1]}
const pcb={op:'scene.add',id:'pcb',position:[0,.42,.12]}
const plan={commands:[left,pcb],summary:'左手靠近 PCB'}
const context=s=>({version:s.document.version,hash:s.document.hash,scope:{}})
test('human IK, lock and staged AI share a single project, scene and undo history',async()=>{
 const session=openSession(createState()),stack=history()
 session.human([hand],'手动调整右手')
 session.setLocks({bones:['RightHand']})
 const start=record(session)
 const review=session.begin(plan,context(session),start)
 assert.equal(session.scene.objects.pcb.id,'pcb')
 assert.deepEqual(record(session),start)
 review.mode='before'
 assert.equal(session.scene.objects.pcb,undefined)
 assert.throws(()=>session.human([left],'抢写'))
 session.settle(false)
 assert.equal(session.scene.objects.pcb,undefined)
 const before=record(session)
 session.begin(plan,context(session),before)
 session.settle(true);stack.remember(before)
 const after=record(session)
 assert.deepEqual(after.state.targets.RightHand,hand.position)
 assert.deepEqual(after.state.targets.LeftHand,left.position)
 const back=p=>session.restore(p.state,p.collaboration)
 await stack.apply(true,after,back)
 assert.deepEqual(record(session).state,before.state)
 assert.deepEqual(session.scene,before.collaboration.scene)
 await stack.apply(false,record(session),back)
 assert.deepEqual(record(session).state,after.state)
 const save=JSON.parse(JSON.stringify(record(session)))
 const p=readProject(save,manifest)
 assert.equal(p.editorVersion,'1.2.0')
 const reopened=openSession(p.state,p.collaboration)
 assert.deepEqual(reopened.scene,session.scene)
 assert.equal(reopened.document.version,session.document.version)
 assert.throws(()=>reopened.check([hand]),e=>e.code==='LOCKED')
 assert.ok(reopened.document.log.some(e=>e.source==='ai'&&e.kind==='commit'))
})
test('late responses, injected invalid events and invalid project versions cannot replace a newer edit',()=>{
 const session=openSession(createState()),base=context(session)
 session.human([hand],'手动调整')
 assert.throws(()=>session.begin(plan,base,record(session)),e=>e.code==='CONFLICT')
 assert.equal(session.review,null)
 assert.throws(()=>openSession(createState(),{scene:{events:[{op:'scene.grasp',id:'pcb',side:'left',time:1}]}}))
 assert.throws(()=>openSession(createState(),{version:-1}))
 assert.throws(()=>readProject({...record(session),collaboration:undefined},manifest))
})
