// Controlled swatch instrumentation. Real Blender Cloth and real XPBD keep the
// same trajectory. Report vertex-to-sphere residuals, not hand mesh intersections.
import assert from 'node:assert/strict'
import {readFile,writeFile} from 'node:fs/promises'
import {performance} from 'node:perf_hooks'
import {createCloth} from '../../packages/alan-cloth/solver.js'
const [file,out]=process.argv.slice(2)
assert.ok(file&&out,'blender swatch JSON and report filename required')
const ref=JSON.parse(await readFile(file,'utf8'))
assert.equal(ref.schema,'alan/cloth-reference/1')
assert.equal(ref.units,'m')
assert.equal(ref.fps,60)
const original=ref.frames[0].positions
const flat=(p)=>p.flat()
const positions=Array.isArray(original[0])?flat(original):original
assert.equal(positions.length,363)
assert.equal(ref.frames.length,60)
const results={}
const q=(v,p)=>[...v].sort((a,b)=>a-b)[Math.max(0,Math.ceil(v.length*p)-1)]
const stats=v=>({mean:v.reduce((sum,x)=>sum+x,0)/v.length,p95:q(v,.95),max:Math.max(...v)})
function check(points,z,refPositions){
 assert.equal(points.length,positions.length)
 const depths=[],deltas=[],strain=[]
 for(let i=0;i<points.length;i+=3){
  const gap=Math.hypot(points[i],points[i+1],points[i+2]-z)
  depths.push(Math.max(0,(ref.probeRadius+ref.thickness*.5-gap)*1000))
  deltas.push(Math.hypot(points[i]-refPositions[i],points[i+1]-refPositions[i+1],points[i+2]-refPositions[i+2])*1000)
  for(const d of [3,33]){
   if(d===3?(i/3)%11===10:i/3>=110)continue
   strain.push(Math.abs(Math.hypot(points[i]-points[i+d],points[i+1]-points[i+d+1],points[i+2]-points[i+d+2])/.02-1))
  }
 }
 return {depths,deltas,peakStrain:Math.max(...strain),centerZmm:points[182]*1000}
}
for(const name of ['off','low','medium','high','Blender']){
 const x=name==='off'||name==='Blender'?null:createCloth({positions,indices:ref.triangles,anchors:ref.pinned,material:'shorts',quality:name})
 const depth=[],errors=[],strain=[],timings=[]
 let peakDisp=null,violatingFrames=0
 const clock=[]
 for(const row of ref.frames){
  assert.equal(row.frame,clock.length+1)
  const z=row.probeZmm/1000
  // The authored collider path is exact and read from the native reference.
  assert.ok(Math.abs(z-(.055-.031*Math.max(0,1-Math.abs(row.frame-21)/20)))<1e-6)
  clock.push(z)
  if(x&&row.frame>1){
   const t=performance.now()
   x.step(1/ref.fps,{colliders:[{a:[0,0,z],radius:ref.probeRadius}]})
   timings.push(performance.now()-t)
  }
  const rp=Array.isArray(row.positions[0])?flat(row.positions):row.positions
  const d=check(name==='Blender'?rp:x?x.positions:positions,z,rp)
  depth.push(...d.depths);errors.push(...d.deltas);strain.push(d.peakStrain)
  if(Math.max(...d.depths)>2)violatingFrames++
  if(row.frame===21)peakDisp=d.centerZmm
 }
 results[name]={penetrationMm:stats(depth),verticesVsBlenderMm:stats(errors),framesAbove2mm:violatingFrames,centerAtPeakPressMm:peakDisp,
   peakEdgeStrainRatio:Math.max(...strain),measuredStepMs:timings.length?stats(timings):null}
}
const report={fixture:'20 cm pinned swatch, 121 vertices, fixed scripted sphere; not full G4, cloth surface continuum, literal hand or real-world fabric',units:'metres / reported mm',fps:60,samples:60*121,
 clearanceThicknessMm:ref.thickness*500,blenderSolver:ref.source,blenderSolveSeconds:ref.solveSeconds,measurement:'sampled signed vertex–sphere depth after solving; 2 mm count is per frame. P95 across all frame vertices; no triangle edge or garment self-intersection theorem.',results}
await writeFile(out,JSON.stringify(report,null,2)+'\n')
console.log(JSON.stringify(results))
