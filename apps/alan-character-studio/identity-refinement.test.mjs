import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {refineIdentity} from './identity-refinement.mjs';
import {analyzeIdentity} from './identity-profile.mjs';
import sharp from 'sharp';
import {buildIdentityAvatar} from './identity-rig.mjs';

// Independent 2D cutout; the target isn't a projection of our generator.
function reference() {
 const width=128,height=192,mask=new Uint8Array(width*height);
 for(let y=8;y<184;y++)for(let x=0;x<width;x++){
  const dx=Math.abs(x-64);
  if(((y-40)/32)**2+(dx/30)**2<=1||y>=70&&(y<115?dx<29:dx>3&&dx<23))
   mask[y*width+x]=1;
 }
 return {width,height,mask,bounds:{x:34,y:8,width:60,height:176},
  trusted:true,alignment:'frontal',pose:{category:'lowered-arms',confidence:.93},
  features:{head:{x:34,y:8,width:60,height:64},eyes:[{x:45,y:40,w:12,h:9},{x:71,y:40,w:12,h:9}]}};
}
function subject(){
 const proportions={headHeight:.32,legLength:.37,hipWidth:.19,shoulderWidth:.24,armLength:.23};
 return {style:'chibi',framing:'full',proportions,profile:{style:'chibi',proportions,
  face:{widthHeight:.74,eyeSpacing:.33,eyeY:.66,eyeWidth:.16,eyeOpen:.59,jawWidth:.7},
  hair:{fringe:.4,volume:.38},clothing:{top:'hoodie',bottom:'jeans'}}};
}
test('same-camera triangle raster improves independent silhouette and eye measurements; no private buffers in report',async()=>{
 const a=subject(),obs=reference(),snapshot=structuredClone(a);
 const progress=[],models=[];
 const {analysis,report:r}=await refineIdentity(THREE,a,{observation:obs,quality:'low',
   build:p=>{const m=buildIdentityAvatar(THREE,p,{quality:'low'});models.push(m);return m},
   onProgress:s=>progress.push(s),iterations:3});
 assert.equal(r.supported,true);
 assert.ok(r.after>r.before,JSON.stringify(r));
 assert.ok(r.metrics.after.headIoU>r.metrics.before.headIoU);
 assert.ok(r.metrics.after.eyeErrorPx<r.metrics.before.eyeErrorPx);
 assert.ok(r.metrics.after.foregroundPixels>200&&r.metrics.after.triangles>500);
 assert.ok(r.rounds.length>=1&&r.rounds.length<=3);
 assert.equal(models.length,r.rounds.length+1);
 assert.equal(r.after,Math.max(r.before,...r.rounds.map(x=>x.score)));
 assert.equal(progress.at(-1).best,r.after);
 assert.equal(r.camera.projection,'orthographic');
 assert.ok(models.every(m=>m.stats.bones===65&&m.stats.morphs===52));
 assert.notDeepEqual(analysis.profile.face,a.profile.face);
 assert.deepEqual(a,snapshot);
 assert.ok(!/"mask"|base64|ArrayBuffer|data:|imageUrl/.test(JSON.stringify(r)));
});
test('locked profile sections never change; a poorer render is rejected',async()=>{
 const a=subject(),observation=reference();
 const {analysis}=await refineIdentity(THREE,a,{observation,quality:'low',locks:{face:true,hair:true},iterations:1});
 assert.deepEqual(analysis.profile.face,a.profile.face);
 assert.deepEqual(analysis.profile.hair,a.profile.hair);
 assert.deepEqual(analysis.proportions,a.proportions);
 let attempts=0;
 const result=await refineIdentity(THREE,a,{observation,iterations:1,build:p=>{
  const model=buildIdentityAvatar(THREE,p,{quality:'low'});
  if(attempts++)model.root.scale.setScalar(.52);
  return model;
 }});
 assert.equal(result.report.bestRound,0);
 assert.deepEqual(result.analysis,a);
 assert.equal(result.report.after,result.report.before);
});
test('aborts, unusable masks and ambiguous views never yield an invented score',async()=>{
 const a=subject(),obs=reference();
 for(const observation of [null,{...obs,trusted:false},{...obs,alignment:'ambiguous'},{...obs,mask:new Uint8Array(128*192)}]){
  const {analysis,report}=await refineIdentity(THREE,a,{observation,build:()=>assert.fail('unusable evidence must skip build')});
  assert.equal(report.supported,false);
  assert.equal(report.before,null);assert.equal(report.after,null);assert.deepEqual(analysis,a);
 }
 const abort=new AbortController();
 await assert.rejects(()=>refineIdentity(THREE,a,{quality:'low',observation:obs,signal:abort.signal,onProgress:()=>abort.abort()}),{name:'AbortError'});
});
test('actual WebP foreground and parts improve in a shared frontal camera; side remains unscored',async()=>{
 for(const name of ['hood','short','profile']){
  const path=new URL('../../tools/character-studio/fixtures/identity/synthetic-'+name+'.svg',import.meta.url);
  const webp=await sharp(path.pathname).resize({width:480}).webp({quality:88}).toBuffer();
  const {data,info}=await sharp(webp).ensureAlpha().raw().toBuffer({resolveWithObject:true});
  let observation;
  const a=analyzeIdentity({...info,data},{style:'auto',framing:'full',onObservation:o=>observation=o});
  const {report:r}=await refineIdentity(THREE,a,{observation,quality:'low',settings:{mode:'animation'},iterations:2});
  if(name==='profile'){assert.equal(r.after,null);assert.equal(r.supported,false);continue}
  assert.ok(r.after>r.before,JSON.stringify(r));
  assert.ok(r.metrics.after.headIoU>r.metrics.before.headIoU);
  assert.ok(r.metrics.after.silhouetteIoU>r.metrics.before.silhouetteIoU);
  assert.ok(r.metrics.after.mouthErrorPx<r.metrics.before.mouthErrorPx);
 }
});
test('hidden or uncertain body excluded; hidden hair is not mislabeled as a measurable full head',async()=>{
 const a=subject(),observation=reference();
 const {report}=await refineIdentity(THREE,a,{observation,quality:'low',visibility:{pants:false},iterations:1});
 assert.equal(report.camera.pose,'head-only');
 assert.equal(report.metrics.before.headIoU,report.metrics.before.silhouetteIoU);
 const hidden=await refineIdentity(THREE,a,{observation,visibility:{hair:false}});
 assert.equal(hidden.report.supported,false);assert.equal(hidden.report.after,null);
});
test('changing locked mesh vertices despite unchanged parameter keys rejects the candidate',async()=>{
 let n=0;
 const {report}=await refineIdentity(THREE,subject(),{observation:reference(),locks:{outfit:true},iterations:1,
  build:p=>{const model=buildIdentityAvatar(THREE,p,{quality:'low'});
   if(n++)model.parts.shirt[0].geometry.attributes.position.array[0]+=.002;
   return model;
  }});
 assert.equal(report.rounds[0].lockMismatch,true);
 assert.equal(report.bestRound,0);
});
