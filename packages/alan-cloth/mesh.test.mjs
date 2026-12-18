import assert from 'node:assert/strict'
import test from 'node:test'
import {BufferGeometry,Float32BufferAttribute} from 'three'
import {garmentLayout, wristDepth, projectContact} from './mesh.mjs'
function fixture(){
  const geom=new BufferGeometry()
  geom.setAttribute('position',new Float32BufferAttribute([
    0,0,0,1,0,0,0,1,0, 1,0,0,1,1,0,0,1,0
  ],3))
  geom.setAttribute('uv',new Float32BufferAttribute([
    0,0, .5,0, 0,.5, .75,.5, 1,1, .5,1
  ],2))
  return geom
}
test('weld deformation across UV seams, preserve two independent charts and split true edges at high quality',()=>{
  const original=fixture(),indices=[0,1,2,3,4,5]
  for (const [fine,n,drawN,faces] of [[false,4,6,2],[true,9,12,8]]){
    const {particle,uv,triangles,indices:draw}=garmentLayout(original,indices,fine)
    assert.equal(new Set(particle).size,n)
    assert.equal(particle.length,drawN)
    assert.equal(uv.length,drawN*2)
    assert.equal(triangles.length,3*faces)
    assert.deepEqual(Array.from(draw,i=>particle[i]),Array.from(triangles))
    assert.equal(particle[1],particle[3])
    assert.notEqual(uv[2],uv[6])
  }
})
test('surface contact catches a wrist in the middle of a wide triangle missed by particle checks',()=>{
  const p=Float32Array.of(0,0,0, .08,0,0, 0,.08,0), ids=[0,1,2]
  const center=[.02,.02,.009],saved=[...center]
  assert.ok(Math.abs(wristDepth(p,ids,center,.018)-9)<.001)
  const fixed=[true,false,false]
  for(let i=0;i<4;i++) projectContact(p,ids,center,.018,fixed)
  assert.ok(wristDepth(p,ids,center,.018)<.05)
  assert.deepEqual([...p.slice(0,3)],[0,0,0])
  assert.deepEqual(center,saved)
})
