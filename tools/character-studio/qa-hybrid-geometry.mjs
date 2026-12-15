// Owner-only. Run: node tools/character-studio/qa-hybrid-geometry.mjs ABS_PRIVATE_DIR [high|medium|low] [medium|closeup|low]
// Independent CPU witness: no solver contacts, proxy samples or strain masks
// are used to calculate clearance. Test the final indexed triangle surfaces.
import assert from 'node:assert/strict'
import {join,isAbsolute} from 'node:path'
import {readFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import {Triangle,Vector3} from 'three'
import sharp from 'sharp'
import {loadCharacter} from '../../packages/alan-character-runtime/index.mjs'
import {inspectGLB,openLocalCatalog,closeLocalCatalog,RELEASE} from '../../packages/alan-character-assets/index.mjs'
import {partitionAlanWardrobe} from '../../src/alan-wardrobe.mjs'
import {contactPose} from '../../packages/alan-cloth/contact-take.mjs'
import {createG4Cloth} from '../../packages/alan-cloth/g4.mjs'

const [dir,quality='high',tier='medium']=process.argv.slice(2)
assert.ok(isAbsolute(dir)&&['medium','closeup','low'].includes(tier)&&['medium','low','high'].includes(quality))
globalThis.self=globalThis
globalThis.createImageBitmap=async blob=>{
  const {data,info}=await sharp(Buffer.from(await blob.arrayBuffer())).ensureAlpha().raw().toBuffer({resolveWithObject:true})
  return {data,width:info.width,height:info.height,close(){}}
}
const source=await readFile(join(dir,RELEASE[tier]+'.glb'))
const manifest=await openLocalCatalog(await readFile(join(dir,'manifest.json')),tier,source)
const {triangles,bones,morphs}=inspectGLB(source)
assert.deepEqual([bones,morphs],[65,52])
const SHA=()=>createHash('sha256')
const pose=i=>({...contactPose(i),quality:tier,time:i/24})
const actor=await loadCharacter({manifest,quality:tier,state:pose(0)})
const mesh=actor.model.getObjectByName('tripo_mesh_af9a3f0f')
const {slots}=partitionAlanWardrobe(mesh.geometry)
const flats=[...slots.shirt.flat(),...slots.shorts.flat()]
const active=[...new Set(flats)]
const raw=Array.from({length:mesh.geometry.attributes.position.count},()=>new Vector3())
const current=raw.map(()=>new Vector3())
const tri=new Triangle(),near=new Vector3()
function depth(vertices,idx,wrists) {
  let min=.018**2
  for (let i=0;i<idx.length;i+=3){
    tri.set(vertices[idx[i]],vertices[idx[i+1]],vertices[idx[i+2]])
    for(const wrist of wrists)min=Math.min(min,tri.closestPointToPoint(wrist,near).distanceToSquared(wrist))
  }
  return (.018-Math.sqrt(min))*1000
}
const fixed=n=>+n.toFixed(5)
const centers=()=>['LeftHand','RightHand'].map(j=>actor.bones.get(j).getWorldPosition(new Vector3()))
const skeleton=()=>new Float64Array([...actor.bones.values()].flatMap(node=>node.matrixWorld.elements))
const fields={actor:'G4',asset:RELEASE[tier],tier,quality,bones,morphs,triangles,
  method:'4 s authored squat press, not video capture. 24 Hz. Metre-scale G4; max(0,18mm - unsigned wrist center to closest triangle distance) for both wrists over every shirt and shorts triangle; not whole-hand or whole-body penetration.'}
const cloth=createG4Cloth(actor,{quality})
async function run(){
  const motion=SHA(),surface=SHA()
  const stats=[]
  await actor.restoreState(pose(0))
  cloth.setMode('xpbd')
  cloth.reset()
  const garments=['shirt','shorts'].map(name=>actor.root.getObjectByName('G4Cloth_'+name))
  assert.ok(garments.every(g=>g?.isMesh&&g.visible&&!g.isSkinnedMesh))
  for(let i=0;i<96;i++){
    await actor.restoreState(pose(i))
    actor.root.updateMatrixWorld(true)
    const frozen=skeleton(),wrists=centers()
    motion.update(frozen)
    for(const j of active)mesh.getVertexPosition(j,raw[j]).applyMatrix4(mesh.matrixWorld)
    const before=depth(raw,flats,wrists)
    const start=performance.now()
    const reading=cloth.step(1/24)
    const elapsedMs=performance.now()-start
    actor.root.updateMatrixWorld(true)
    assert.deepEqual(skeleton(),frozen,'Cloth moved the rig')
    let after=0
    for(const garment of garments){
      const {index,attributes:{position:p}}=garment.geometry
      assert.ok(index?.count>0&&p.array.every(Number.isFinite))
      surface.update(p.array)
      for(let j=0;j<p.count;j++)current[j].fromBufferAttribute(p,j).applyMatrix4(garment.matrixWorld)
      after=Math.max(after,depth(current,index.array,wrists))
    }
    stats.push({frame:i,beforeMm:fixed(before),afterMm:fixed(after),solveMs:fixed(elapsedMs),
      reportedMm:fixed(reading.maxWristPenetrationMm),maxDisplacementMm:fixed(reading.maxDisplacementMm)})
  }
  const max=key=>Math.max(...stats.map(f=>f[key]))
  const times=stats.map(f=>f.solveMs).sort((a,b)=>a-b)
  return {frames:stats.length,rawMaxMm:max('beforeMm'),solvedMaxMm:max('afterMm'),
    rawContactFrames:stats.filter(f=>f.beforeMm>0).length,over2mmFrames:stats.filter(f=>f.afterMm>2).length,
    maxReportedDifferenceMm:fixed(Math.max(...stats.map(f=>Math.abs(f.afterMm-f.reportedMm)))),
    maxDisplacementMm:max('maxDisplacementMm'),solverMedianMs:times[48],solverP95Ms:times[91],
    peakPress:stats[48],jointMatricesSHA256:motion.digest('hex'),meshPlaybackSHA256:surface.digest('hex')}
}
try{
  const a=await run()
  const b=await run()
  const deterministic=a.meshPlaybackSHA256===b.meshPlaybackSHA256&&a.jointMatricesSHA256===b.jointMatricesSHA256
  console.log(JSON.stringify({...fields,...a,deterministic},null,2))
  assert.ok(a.rawMaxMm>1&&a.solvedMaxMm<a.rawMaxMm&&a.maxDisplacementMm>0,'Fixture did not exhibit pressure relief')
  assert.ok(deterministic,'Mesh or joint sequence changed on reset + replay')
}finally{
  cloth.dispose()
  actor.dispose()
  closeLocalCatalog(manifest)
}
