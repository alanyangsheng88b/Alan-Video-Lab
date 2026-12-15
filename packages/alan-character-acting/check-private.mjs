// Owner-only proof. No network calls or writes; the catalogue pins all four hashes.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {Vector3} from 'three';
import sharp from 'sharp';
import {createManifest} from '../alan-character-assets/stage.mjs';
import {openLocalCatalog,closeLocalCatalog,RELEASE} from '../alan-character-assets/index.mjs';
import {loadCharacter} from '../alan-character-runtime/index.mjs';
import {generateMandarin,visemeControls} from '../alan-character-viseme/index.mjs';
import {createTimeline,replaceLane} from '../alan-character-timeline/index.mjs';

if (!process.argv[2]) throw Error('Expected the authorized G4 asset directory');
const files={};
for (const q of Object.keys(RELEASE)) files[q]=await readFile(resolve(process.argv[2],q+'.glb'));
const pinned=await createManifest(files);
const manifest=await openLocalCatalog(Buffer.from(JSON.stringify(pinned)+'\n'),'medium',files.medium);
globalThis.self=globalThis;
const original=fetch;
globalThis.fetch=async(resource,...args)=>{
  assert.match(String(resource?.url??resource),/^blob:/);
  return original(resource,...args);
};
globalThis.createImageBitmap=async blob=>{
  const {data,info}=await sharp(Buffer.from(await blob.arrayBuffer())).ensureAlpha().raw().toBuffer({resolveWithObject:true});
  return {data,width:info.width,height:info.height,close(){}};
};
const actor=await loadCharacter({manifest});
const lining=actor.model.getObjectByName('tripo_mesh_af9a3f0f_1');
assert.equal(lining.material.name,'Alan_OralInterior');
// These two vertices are the coincident centre banks of the *pinned* Medium
// oral seam at rest. Evaluate skin + morphs in SDK world metres, not ARKit values.
const lip=i=>lining.getVertexPosition(i,new Vector3()).applyMatrix4(lining.matrixWorld);
const gap=()=>1000*lip(241).distanceTo(lip(255));
const weight=name=>{
  let w=0;
  actor.model.traverse(node=>{
    const i=node.morphTargetDictionary?.[name];
    if(i!=null)w=Math.max(w,node.morphTargetInfluences[i]);
  });
  return w;
};
let tl=createTimeline({duration:3,speechText:'爸爸，欢迎你。',speechTiming:'text-estimate'});
tl=replaceLane(tl,'face',[{time:0,value:{expression:'smile',faceControls:{mouthSmileLeft:.78,mouthSmileRight:.72}}}]);
tl=replaceLane(tl,'speech',generateMandarin(tl.speechText,{duration:3}));
actor.setTimeline(tl);
const speech={};
for (const shape of ['mbp','aa']) {
  actor.seek(tl.tracks.speech.find(k=>k.value.viseme===shape).time);
  speech[shape]={gapMm:gap(),jaw:weight('jawOpen'),smile:weight('mouthSmileLeft'),viseme:weight('viseme_'+shape)};
}
console.log({speech});
assert.ok(speech.aa.gapMm>speech.mbp.gapMm+8,'Opening on /aa/ too small vs /mbp/');
assert.ok(speech.aa.jaw>speech.mbp.jaw+.08 && speech.mbp.smile>.01,'Jaw or emotion lost');
const shapes=['aa','ee','oh','ou','mbp','fv'];
tl=replaceLane(tl,'speech',shapes.map((viseme,i)=>({time:i/2,value:{viseme,faceControls:visemeControls(viseme)}})));
actor.setTimeline(tl);
for (const [i,id] of shapes.entries()) {
  actor.seek(i/2);
  assert.ok(weight('viseme_'+id)>.4,id);
  if(i>0){
    actor.seek(i/2-.25);
    assert.ok(weight('viseme_'+id)>.2 && weight('viseme_'+shapes[i-1])>.2,'coarticulation');
  }
}
const {revelationKeys}=await import('./index.mjs');
const keys=revelationKeys({start:0,end:3});
for(const lane of ['face','gaze']) tl=replaceLane(tl,lane,keys.filter(k=>k.lane===lane));
tl=replaceLane(tl,'speech',[]);
actor.setTimeline(tl);
const frames=[];
for (let f=0;f<=90;f++){
  actor.seek(f/30);
  frames.push(Object.fromEntries(['browDownRight','eyeBlinkLeft','eyeLookDownLeft','eyeWideLeft','cheekSquintLeft','mouthSmileLeft','jawOpen'].map(k=>[k,weight(k)])));
}
for (const k of Object.keys(frames[0])) assert.ok(Math.max(...frames.map(p=>p[k]))>.14,k);
assert.ok(frames[20].browDownRight>frames[78].browDownRight);
assert.ok(frames[78].mouthSmileLeft>frames[20].mouthSmileLeft+.38);
actor.dispose();
closeLocalCatalog(manifest);
console.log('Real Medium G4: six speech shapes, blink, gaze and graduated expression OK');
