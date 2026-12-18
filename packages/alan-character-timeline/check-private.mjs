// Opt-in CPU Three.js + glTF round-trip. Requires official GLBs outside git.
// No network; no scene exports, private model bytes or screenshots written.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {AnimationMixer,LoopOnce,Vector3} from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import sharp from 'sharp';
import {createManifest} from '../alan-character-assets/stage.mjs';
import {openLocalCatalog, closeLocalCatalog,RELEASE} from '../alan-character-assets/index.mjs';
import {loadCharacter} from '../alan-character-runtime/index.mjs';
import {generateMandarin} from '../alan-character-viseme/index.mjs';
import {exportCharacterGLB,exportAnimationGLB,inspectRelease} from '../alan-character-export/index.mjs';
import {createTimeline,addClip,replaceLane,trimClip} from './index.mjs';

if(!process.argv[2])throw Error('Usage: node packages/alan-character-timeline/check-private.mjs <private directory>');
const files={};
for (const name of Object.keys(RELEASE)) files[name]=await readFile(resolve(process.argv[2],name+'.glb'));
const pinned=await createManifest(files);
const manifest=await openLocalCatalog(Buffer.from(JSON.stringify(pinned)+'\n'),'medium',files.medium);
globalThis.self=globalThis;
const originalFetch=globalThis.fetch;
globalThis.fetch=async(url,...args)=>{
  assert.match(String(url?.url??url),/^blob:/,'unexpected external dependency');
  return originalFetch(url,...args);
};
globalThis.createImageBitmap=async blob=>{
  const {data,info}=await sharp(Buffer.from(await blob.arrayBuffer())).ensureAlpha().raw().toBuffer({resolveWithObject:true});
  return {data,width:info.width,height:info.height,close(){}};
};
let timeline=createTimeline({duration:3,fps:24,speechText:'爸爸，欢迎你。',speechTiming:'text-estimate'});
for (const [lane,keys] of [
  ['body',[{pose:'present',position:[-.1,0,0]},{pose:'board',position:[.1,0,0]}]],
  ['hands',[{bones:{RightHandIndex2:[0,0,0]}},{bones:{RightHandIndex2:[.5,0,0]}}]],
  ['face',[{expression:'smile',faceControls:{eyeBlinkLeft:.05}},{expression:'happy',faceControls:{eyeBlinkLeft:.9}}]],
  ['gaze',[{gaze:[-.6,0],bones:{Head:[0,-.06,0]}},{gaze:[.4,-.2],bones:{Head:[0,.08,0]}}]],
  ['wardrobe',[{wardrobe:{cap:true}},{wardrobe:{cap:false}}]]
]){
  timeline=replaceLane(timeline,lane,keys.map((value,index)=>({time:index*2,value,ease:'linear'})));
}
timeline=replaceLane(timeline,'speech',generateMandarin(timeline.speechText,{duration:3}));
timeline=addClip(timeline,{start:.25,duration:1.5,motion:'greet',loop:true,fadeIn:.25});
timeline=addClip(timeline,{start:1,duration:1.75,motion:'point',fadeOut:.25});
const actor=await loadCharacter({manifest});
actor.setTimeline(timeline);
assert.equal(actor.bones.size,65);
const hand=()=>actor.bones.get('RightHand').getWorldPosition(new Vector3());
const hair=actor.model.getObjectByName('Alan_V113_SweptLocks');
const weights=(root,name)=>{
  let peak=0;
  root.traverse(o=>{
    const k=o.morphTargetDictionary?.[name];
    if(k!=null)peak=Math.max(peak,o.morphTargetInfluences[k]);
  });
  return peak;
};
actor.seek(.75);
const wrist=hand();
actor.setTimeline(trimClip(timeline,timeline.clips[0].id,.375,1.625));
const trimError=hand().distanceTo(wrist);
assert.ok(trimError<1e-7,'trim changed source phase: '+trimError);
actor.setTimeline(timeline);
actor.seek(1.375);
const middle=hand();
assert.equal(actor.getFrame().motionLayers.length,2);
assert.ok(middle.distanceTo(wrist)>.005);
assert.equal(hair.visible,false);
actor.seek(2.25);assert.equal(hair.visible,true);
actor.seek(1.375);
assert.ok(hand().distanceTo(middle)<1e-7,'seek not deterministic');
const before=actor.getState();
actor.setBone('RightHandThumb2',[.1,.1,0]);
assert.deepEqual(actor.getState().timeline.tracks.speech,before.timeline.tracks.speech);
assert.deepEqual(actor.getState().timeline.tracks.face,before.timeline.tracks.face);
assert.equal(actor.getState().timeline.tracks.hands.length,3);
await actor.restoreState(JSON.parse(JSON.stringify(before)));
actor.seek(0);
const blinkStart=weights(actor.root,'eyeBlinkLeft');
actor.seek(2);assert.ok(weights(actor.root,'eyeBlinkLeft')>blinkStart+.2);
const consonant=timeline.tracks.speech.find(k=>k.value.viseme==='mbp');
const vowel=timeline.tracks.speech.find(k=>k.value.viseme==='aa');
actor.seek(consonant.time);
const closed=weights(actor.root,'jawOpen'),smile=weights(actor.root,'mouthSmileLeft');
actor.seek(vowel.time);
const open=weights(actor.root,'jawOpen');
assert.ok(open>closed+.08,'speech did not drive jaw');
assert.ok(smile>.01,'speech erased expression');
actor.seek(.5);
const reference=actor.getState();
const start=performance.now();
const full=await exportCharacterGLB(actor,{fps:24}),motion=await exportAnimationGLB(actor,{fps:24});
const exportMs=Math.round(performance.now()-start);
const [info,clip]=await Promise.all([inspectRelease(full),inspectRelease(motion)]);
assert.equal(info.bones,65);assert.equal(info.morphs,52);assert.equal(clip.animatedJoints,65);
assert.deepEqual(info.state,reference);assert.deepEqual(clip.state,reference);
assert.deepEqual(actor.getState(),reference);
const [loaded,action]=await Promise.all([full,motion].map(b=>new GLTFLoader().parseAsync(b,'')));
assert.equal(loaded.animations.length,1);
assert.equal(action.animations.length,1);
const mixer=new AnimationMixer(loaded.scene);
mixer.clipAction(loaded.animations[0]).setLoop(LoopOnce,1).play().clampWhenFinished=true;
let posePeak=0,morphPeak=0;
// Raw glTF freezes wardrobe at the authored frame. Check animated skeleton
// and face separately; SDK applies the timed cap change, as tested above.
for(const f of [0,6,12,20,24,28,32,33,34,40,42,44,47,50,60,70]){
  actor.seek(f/24);mixer.setTime(f/24);loaded.scene.updateMatrixWorld(true);
  for(const [name,bone] of actor.bones){
    const reloaded=loaded.scene.getObjectByName('mixamorig'+name);
    for (let i=0;i<16;i++)posePeak=Math.max(posePeak,Math.abs(reloaded.matrixWorld.elements[i]-bone.matrixWorld.elements[i]));
  }
  for(const name of ['jawOpen','mouthSmileLeft','eyeBlinkLeft','eyeLookOutLeft'])
    morphPeak=Math.max(morphPeak,Math.abs(weights(actor.root,name)-weights(loaded.scene,name)));
}
assert.ok(posePeak<2e-5,'GLB bone mismatch: '+posePeak);
assert.ok(morphPeak<2e-5,'GLB facial mismatch: '+morphPeak);
actor.dispose();closeLocalCatalog(manifest);
console.log(JSON.stringify({source:'V11.3 G4 medium',fps:24,frames:info.frames,bones:info.bones,morphs:info.morphs,
  bodyClipCount:timeline.clips.length,speechKeys:timeline.tracks.speech.length,trimError,closed,open,smile,posePeak,morphPeak,
  fullBytes:full.byteLength,actionBytes:motion.byteLength,exportMs},null,2));
