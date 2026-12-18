// Shared open numerical fixture, independent of any private garment or motion.
import {createCloth} from './solver.js'
import {writeFileSync} from 'node:fs'
const positions=[],indices=[],anchors=[],frames=[]
for(let y=0;y<11;y++) for(let x=0;x<11;x++) {
  let i=y*11+x
  positions.push((x-5)*.02,(y-5)*.02,0)
  if(!x || !y || x===10 || y===10) anchors.push(i)
  if(x&&y) indices.push(i-12,i-11,i,i-12,i,i-1)
}
const cloth=createCloth({positions,indices,anchors,material:'shorts',quality:'high'})
for(let frame=1;frame<=60;frame++) {
  const z=.055-.031*Math.max(0,1-Math.abs(frame-21)/20)
  if(frame>1) cloth.step(1/60,{colliders:[{a:[0,0,z],radius:.04}]})
  const p=cloth.positions
  let peakStrain=0,minGapMm=Infinity
  for(let i=0;i<121;i++) {
    const j=i*3
    minGapMm=Math.min(minGapMm,Math.hypot(p[j],p[j+1],p[j+2]-z)*1000-40)
    for(const d of [3,33]) {
      if(d===3?i%11===10:i>=110) continue
      peakStrain=Math.max(peakStrain,Math.abs(Math.hypot(p[j]-p[j+d],p[j+1]-p[j+d+1],p[j+2]-p[j+d+2])/.02-1))
    }
  }
  frames.push({frame,positions:Array.from(p),peakStrain,minGapMm,maxPenetrationMm:Math.max(0,1-minGapMm),centerZmm:p[182]*1000})
}
if(process.argv[2]) writeFileSync(process.argv[2],JSON.stringify({frames}))
console.log({n:frames.length,maxPenetrationMm:Math.max(...frames.map(f=>f.maxPenetrationMm)),
  peakStrain:Math.max(...frames.map(f=>f.peakStrain)),centerZmm:frames[20].centerZmm,finalZmm:frames[59].centerZmm})
