// Numerical, owner-local skinned contact test; no rendered assets or mesh data saved.
// node tools/alan-v11/check-gait.mjs IN.glb [--legacy]
import {readFileSync,statSync} from 'node:fs';
import assert from 'node:assert/strict';
import {LoadingManager} from 'three';
import sharp from 'sharp';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {checkGlb} from '../../server/stage-private-sample.mjs';
import {createPresenter} from '../../src/presenter.js';
import {characterTake} from '../../src/character-take.mjs';

// The legacy atlas marker requires its real embedded texture even for IK.
globalThis.self=globalThis;
globalThis.createImageBitmap=async blob=>{
 const {data,info}=await sharp(Buffer.from(await blob.arrayBuffer()),{limitInputPixels:8192*8192})
  .ensureAlpha().raw().toBuffer({resolveWithObject:true});
 return {data,width:info.width,height:info.height,close:()=>{}};
};
globalThis.ProgressEvent??=class extends Event {
 constructor(type,properties){super(type);Object.assign(this,properties)}
};
async function readRig(file){
 const stat=statSync(file);
 assert.ok(stat.isFile()&&stat.size<=20*1024*1024,'Expected standalone Alan GLB up to 20 MiB');
 const b=readFileSync(file);checkGlb(b);
 const manager=new LoadingManager().setURLModifier(url=>{
  assert.ok(url.startsWith('blob:'),'Expected embedded assets only');
  return url;
 });
 const asset=await new GLTFLoader(manager).parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.length),'');
 return createPresenter(asset);
}
import {Vector3} from 'three';
import {partitionAlanWardrobe} from '../../src/alan-wardrobe.mjs';
import {motionLibraryIR} from '../../src/motion-library-take.mjs';
import {validateScene} from '../../src/scene-ir.mjs';

const sides=['Left','Right'];
function shoeProbe(mesh,side){
 const p=mesh.geometry.attributes.position;
 const shells=partitionAlanWardrobe(mesh.geometry).slots[side.toLowerCase()+'Shoe'];
 const ids=[...new Set(shells.flat())].filter(i=>p.getY(i)<.0001);
 assert.ok(ids.length>50,'No flat sole vertices');
 const heel=Math.min(...ids.map(i=>p.getZ(i))),toe=Math.max(...ids.map(i=>p.getZ(i)));
 return ids.map(i=>({index:i,z:p.getZ(i),heel:p.getZ(i)===heel,toe:p.getZ(i)===toe,point:new Vector3()}));
}
function probe(actor,scene,legacy=false){
 const mesh=actor.skins.find(o=>o.material?.name==='tripo_mat_af9a3f0f');
 const p=scene.presenter,target=scene.objects.find(o=>o.id===p.target).position;
 const probes=Object.fromEntries(sides.map(side=>[side,shoeProbe(mesh,side)]));
 const stats={flat:{n:0,peakSpeed:0},toe:{n:0,peakSpeed:0},heel:{n:0,peakSpeed:0}};
 const phaseCounts={heel:0,flat:0,toe:0,swing:0};
 let minY=Infinity,maxPlantGap=0,maxAnkleError=0,swingClearance=0,airGap=0;
 let previous,first,maxJointTravel=0,maxFrameTipSpeed=0;
 const dt=1/60,v=new Vector3();
 const at=t=>actor.pose(p,t,target);
 for(let i=0;i<=60*scene.duration;i++){
  const f=at(i*dt);
  if(i===0)first=f;
  let minGap=Infinity;
  for(const side of sides){
   const c=f.contacts[side],old=previous?.contacts[side];
   const support=legacy?c.locked?'flat':'swing':c.phase;
   phaseCounts[support]++;
   const oldPhase=legacy?old?.locked?'flat':'swing':old?.phase;
   let bottom=Infinity;
   const transition=oldPhase==='flat'?support:oldPhase;
   for(const row of probes[side]){
    mesh.getVertexPosition(row.index,v).applyMatrix4(mesh.matrixWorld);
    bottom=Math.min(bottom,v.y);
    // Compare the same vertex, including the join from heel→flat and
    // flat→toe. The free end of a boot should move during a rocker.
    if(old?.locked&&c.locked&&(transition==='flat'||row[transition])){
     const speed=Math.hypot(v.x-row.point.x,v.z-row.point.z)/dt;
     const sample=stats[transition];sample.n++;sample.peakSpeed=Math.max(sample.peakSpeed,speed);
    }
    row.point.copy(v);
   }
   if(old){
    const foot=side+'Foot';
    const delta=f.controls[foot].map((v,i)=>v-previous.controls[foot][i]);
    maxFrameTipSpeed=Math.max(maxFrameTipSpeed,Math.hypot(...delta)/dt);
   }
   minY=Math.min(minY,bottom);
   minGap=Math.min(minGap,bottom);
   maxAnkleError=Math.max(maxAnkleError,c.error);
   if(c.locked)maxPlantGap=Math.max(maxPlantGap,Math.abs(bottom));
   else swingClearance=Math.max(swingClearance,bottom);
  }
  airGap=Math.max(airGap,minGap);
  previous=f;
 }
 for(const [i,b] of previous.bones.entries()){
  const a=first.bones[i],displacement=b.position.map((v,k)=>v-a.position[k]-previous.rootPosition[k]+first.rootPosition[k]);
  maxJointTravel=Math.max(maxJointTravel,Math.hypot(...displacement));
 }
 const report={meters:false,height:p.height,rootTravel:previous.rootPosition[2]-first.rootPosition[2],
   phaseCounts,stats,minY,maxPlantGap,swingClearance,airGap,maxAnkleError,maxFrameTipSpeed,cutRelativeJointDelta:maxJointTravel};
 console.log(JSON.stringify(report));
 if(!legacy){
  assert.ok(minY>-.00005&&maxPlantGap<.00005&&airGap<.00005,'Outsole floor contact');
  for(const sample of Object.values(stats))assert.ok(sample.n>0&&sample.peakSpeed<.001,'Skinned support slip');
  assert.ok(swingClearance>.04&&maxAnkleError<.00005,'Clearance / reach');
  const before=at(1.33);at(.38);
  assert.deepEqual(at(1.33).bones,before.bones,'Non-deterministic seek');
 }
}
const actor=await readRig(process.argv[2]);
try{
 assert.equal(actor.faceCapabilities.reconstructedV11,true);
 if(process.argv[3]==='--legacy')probe(actor,motionLibraryIR({action:'walk'}),true);
 else for(const [duration,speed,stride] of [[4,1,1],[4,2,1.2],[4,.5,.65]]){
  const clip=characterTake({acting:{action:'walk'},duration,speed,stride,wardrobe:{},shot:'wide'});
  probe(actor,validateScene(JSON.parse(JSON.stringify(clip))));
 }
}finally{actor.dispose()}
