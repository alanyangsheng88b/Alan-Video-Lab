import assert from 'node:assert/strict';
import { readFile,writeFile } from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {dirname,join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import sharp from 'sharp';
import { openLocalCatalog,closeLocalCatalog,RELEASE } from '../../../packages/alan-character-assets/index.mjs';
import {loadCharacter} from '../../../packages/alan-character-sdk/index.mjs';
import {contactPose} from '../../../packages/alan-cloth/contact-take.mjs';
import {fitKnee} from './fit.mjs';
import {countCrossings} from './intersections.mjs';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'../../..');
const [catalog,outArg]=process.argv.slice(2);
if(!catalog||!outArg)throw Error('Usage: node tools/alan-v11/knee-review/check.mjs OWNER_CATALOG_FOLDER REPORT_JSON_OUTSIDE_GIT');
const out=resolve(outArg);
assert.ok(!out.startsWith(root+'/'),'Owner study reports are local only');
assert.throws(()=>fitKnee({manifest:{revision:'other'}}),/verified owner G4/);
const proper=Float32Array.from([-1,-1,0,1,-1,0,0,1,0,0,0,-1,0,0,1,.8,.4,.1]);
assert.equal(countCrossings(proper,[0,1,2,3,4,5]),1,'positive triangle crossing calibration');
assert.equal(countCrossings(proper,[0,1,2,0,4,5]),0,'shared-corner calibration');
globalThis.self=globalThis;
globalThis.createImageBitmap=async blob=>{const {data,info}=await sharp(Buffer.from(await blob.arrayBuffer()),{limitInputPixels:8192**2}).ensureAlpha().raw().toBuffer({resolveWithObject:true});return {data,width:info.width,height:info.height,close(){}}};
globalThis.ProgressEvent??=class extends Event{constructor(type,data){super(type);Object.assign(this,data)}};
const report=[],orig=await readFile(join(catalog,'manifest.json'));
for(const q of ['medium','low','closeup']){
 const path=join(catalog,RELEASE[q]+'.glb'),source=await readFile(path);
 const m=await openLocalCatalog(orig,q,source);
 const corrupted=new Uint8Array(source);corrupted[corrupted.length-1]^=1;
 await assert.rejects(openLocalCatalog(orig,q,corrupted),/SHA-256/);
 const actor=await loadCharacter({manifest:m,quality:q});
 const fit=fitKnee(actor), topo=fit.topology;
 assert.equal(topo.weldedBoundaryEdges,64,'two pairs of original 16-edge rings');
 assert.equal(topo.weldNonManifoldEdges,0);
 assert.equal(topo.repeatedCornerFaces,0);
 assert.equal(topo.outsideSourceUVSimplex,0);
 assert.ok(topo.uvInterpolationMaxError<1e-6);
 const frames=[];
 try{
  for(const frame of [0,12,24,36,48,60,72,84,95]){
   await actor.restoreState({...contactPose(frame,24),quality:q,playing:false,time:frame/24});
   const rig=actor.getRig(),state=actor.getState();
   const data=fit.apply(true);
   assert.deepEqual(actor.getRig(),rig,'Knee candidate modified bones');
   assert.deepEqual(actor.getState(),state,'Knee candidate modified editable project state');
   assert.equal(fit.boundaryErrorMm,0);
   assert.ok(data.every(d=>Number.isFinite(d.frontAfterMm)));
   assert.equal(actor.bones.size,65);
   const g=fit.geometry;
   const ownCrossings=countCrossings(g.attributes.position.array,g.index.array);
   frames.push({frame,metrics:data,ownCrossings});
  }
  fit.apply(false);
  const signature=bytes=>createHash('sha256').update(new Uint8Array(bytes)).digest('hex');
  assert.equal(signature(await readFile(path)),RELEASE[q],'Source file changed');
  assert.equal(signature(actor.getSourceBytes()),RELEASE[q],'Readback content changed');
 }finally{fit.dispose();actor.dispose();closeLocalCatalog(m)}
 console.log(q,JSON.stringify({topology:topo,crossingFrames:frames.filter(f=>f.ownCrossings).map(f=>[f.frame,f.ownCrossings]),beforeAfter48:frames.find(x=>x.frame===48)}));
 report.push({q,frames,topology:topo,sourceSha256:RELEASE[q],candidateTriangles:fit.movedTriangles,originalTriangles:fit.replaces});
}
await writeFile(out,JSON.stringify(report,null,2),{mode:0o600,flag:'wx'});
