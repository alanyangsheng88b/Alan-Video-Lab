import assert from 'node:assert/strict'
import test from 'node:test'
import {createCloth,MATERIALS} from './solver.js'

function patch(n=11) {
  const positions=[],indices=[],anchors=[]
  for(let y=0;y<n;y++) for(let x=0;x<n;x++) {
    let i=y*n+x
    positions.push((x-5)*.02,(y-5)*.02,0)
    if(!x || !y || x===n-1 || y===n-1) anchors.push(i)
    if(x&&y) indices.push(i-n-1,i-n,i,i-n-1,i,i-1)
  }
  return {positions,indices,anchors}
}
const palm=Object.freeze({id:'press',a:Object.freeze([0,0,.024]),radius:.04})
test('immutable hand indents unpinned cloth, then cloth relaxes',()=>{
  const source=patch(), snapshot=structuredClone(source)
  const c=createCloth({...source,material:'shorts',quality:'high'})
  for(let i=0;i<15;i++) c.step(1/60,{colliders:[palm]})
  assert.ok(c.positions[60*3+2]<-.016 && c.positions[60*3+2]>-.04)
  assert.ok(c.positions[59*3+2]<-.009)
  assert.ok(c.metrics.contacts>0 && c.metrics.maxPenetrationMm<.01)
  assert.ok(c.strain[60]>0 && c.contact[60])
  for(const i of source.anchors) assert.equal(c.positions[3*i+2],0)
  assert.deepEqual(source,snapshot)
  for(let i=0;i<40;i++) c.step(1/60)
  assert.ok(Math.abs(c.positions[60*3+2])<.003)
})
test('a collision at a pin is reported, never erased',()=>{
  const c=createCloth(patch())
  const m=c.step(1/60,{colliders:[{a:[-.1,-.1,.01],b:[.1,-.1,.01],radius:.02}]})
  assert.ok(m.maxPenetrationMm>=9.99 && m.pinnedContacts>0)
  assert.ok(c.penetrationMm[0]>=9.99)
})
test('pose changes do not write into input data, reset and replay are deterministic',()=>{
  const src=patch(), c=createCloth({...src,material:'shirt'})
  const targets=Float32Array.from(src.positions,(x,i)=>i%3===0?x+.005:x)
  const saved=targets.slice()
  const run=()=>{
    c.reset()
    for (let quality of ['low','medium','high']) {
      c.setQuality(quality)
      c.step(1/30,{targets,colliders:[palm]})
    }
    assert.deepEqual(targets,saved)
    assert.ok(Math.abs(c.positions[0]-targets[0])<1e-6)
    assert.ok(c.positions.every(Number.isFinite))
    return c.positions.slice()
  }
  assert.deepEqual(run(),run())
})
test('overlapping separate layers are separated without mutating the other layer',()=>{
  const c=createCloth({...patch(),quality:'high'})
  const other={positions:[0,0,.0007],thickness:.004}
  const m=c.step(1/60,{layers:[other]})
  assert.ok(m.layerContacts>0 && c.positions[60*3+2]<-.001)
  assert.deepEqual(other.positions,[0,0,.0007])
})
test('finite constraints, bounded time and defensive input checks',()=>{
  const c=createCloth(patch())
  assert.ok(c.constraints.stretch>0 && c.constraints.shear>0 && c.constraints.bend>0)
  assert.ok(c.step(10).droppedSeconds>9)
  assert.throws(()=>c.step(1/60,{targets:[1,2]}))
  assert.throws(()=>c.step(1/60,{colliders:[{a:[0,NaN,0],radius:1}]}))
  assert.throws(()=>c.setQuality('impossible'))
  assert.throws(()=>c.setMaterial('shirt',{density:0}))
  assert.throws(()=>createCloth({...patch(),indices:[0,2,130]}))
  assert.ok(MATERIALS.shirt.bend>MATERIALS.shorts.bend)
})
test('swept high tier catches a sphere crossing the panel within a single substep',()=>{
  const c=createCloth({...patch(),quality:'high',gravity:[0,0,0]})
  c.step(1/120,{colliders:[{a:[0,0,.065],radius:.035}]})
  c.step(1/120,{colliders:[{a:[0,0,-.065],radius:.035}]})
  assert.ok(c.positions[182]<-.09)
})
test('two separated panels fold into self-contact; adjacent vertices are never separated',()=>{
  const c=createCloth({positions:[0,0,0,.02,0,0,0,.02,0,0,0,.1,.02,0,.1,0,.02,.1],
    indices:[0,1,2,3,4,5],quality:'high',gravity:[0,0,0]})
  const t=c.rest.slice()
  for(let i=11;i<18;i+=3)t[i]=.0001
  c.reset(t)
  c.step(1/120,{targets:t})
  assert.equal(c.metrics.selfContacts,3)
  assert.ok(Math.abs(c.positions[11]-c.positions[2]-c.material.thickness)<1e-6)
})
test('moving hand friction drags the garment tangentially',()=>{
  const run=friction=>{
    const c=createCloth({...patch(),quality:'high',gravity:[0,0,0],overrides:{friction}})
    c.step(1/60,{colliders:[{a:[0,0,.037],radius:.04}]})
    for(let i=1;i<=4;i++) c.step(1/60,{colliders:[{a:[i*.002,0,.037-i*.003],radius:.04}]})
    return c.positions[180]
  }
  assert.ok(run(.8)>run(0)+1e-5)
})
test('rest-space proxy exclusions leave other colliders and pinned diagnostics intact',()=>{
  const src=patch(),c=createCloth(src)
  const radii=new Float32Array(121).fill(-1)
  radii[0]=.012
  const closure={a:[-.1,-.1,.01],b:[.1,-.1,.01],radius:.04,radii}
  let m=c.step(1/60,{colliders:[closure]})
  assert.ok(m.maxPenetrationMm>2 && m.maxPenetrationMm<3)
  assert.equal(m.pinnedContacts,1)
  m=c.step(1/60,{colliders:[closure,{a:[.1,-.1,.01],radius:.018}]})
  assert.ok(m.maxPenetrationMm>8 && m.maxPenetrationMm<9)
  assert.equal(m.pinnedContacts,2)
  radii[1]=-.25
  assert.throws(()=>c.step(1/60,{colliders:[closure]}))
})
