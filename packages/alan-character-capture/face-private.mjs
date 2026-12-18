// Private owner verification; runs directly on exact SHA-pinned G4 bytes.
// Only aggregate test results are printed. The detector scores below are
// synthetic one-hot probes of the binding, not a human video test.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {Quaternion, Euler, Matrix4} from 'three';
import sharp from 'sharp';
import {openLocalCatalog,closeLocalCatalog,RELEASE} from '../alan-character-assets/index.mjs';
import {loadCharacter} from '../alan-character-runtime/index.mjs';
import {createTimeline} from '../alan-character-timeline/index.mjs';
import {CAPTURED_FACE_NAMES,retargetFaces} from './face.mjs';
const path=process.argv[2];
if(!path)throw Error('Expected owner-only private/ directory with approved manifest and GLBs');
const mode='medium';
const manifest=await openLocalCatalog(await readFile(resolve(path,'manifest.json')),mode,await readFile(resolve(path,RELEASE[mode]+'.glb')));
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
const actor=await loadCharacter({manifest,state:{pose:'attention',quality:mode}});
try {
  const weight=name=>{
    let w=0;
    actor.model.traverse(node=>{
      const i=node.morphTargetDictionary?.[name];
      if(i!=null)w=Math.max(w,node.morphTargetInfluences[i]);
    });
    return w;
  };
  const probe=(blendshapes,angles=[0,0,0])=>{
    const matrix=new Matrix4().makeRotationFromEuler(new Euler(...angles)).toArray();
    const [s]=retargetFaces([{t:0,face:{matrix,blendshapes}}],{mode:'faithful'});
    const timeline=createTimeline({tracks:{body:[],hands:[],wardrobe:[],...Object.fromEntries(
      ['speech','face','gaze'].map(l=>[l,[{time:0,value:s[l]}]]))}});
    actor.setTimeline(timeline);
    actor.seek(0);
    return actor.bones.get('Head').getWorldQuaternion(new Quaternion()).normalize();
  };
  const origin=probe({jawOpen:0});
  const errors=[];
  for(const angles of [[.34,0,0],[0,.42,0],[0,0,-.32],[-.3,.5,-.2]]){
    const actual=probe({jawOpen:0},angles).multiply(origin.clone().invert());
    errors.push(180/Math.PI*actual.angleTo(new Quaternion().setFromEuler(new Euler(...angles))));
  }
  console.log('G4 medium orientation errors (degrees)',errors);
  const missing=[];
  for(const name of CAPTURED_FACE_NAMES){
    probe({[name]:.82});
    if(weight(name)<.3)missing.push(name);
  }
  console.log('G4 medium measured bindings:',CAPTURED_FACE_NAMES.length-missing.length,'missing',missing);
  assert.deepEqual(missing,[]);
  assert.ok(Math.max(...errors)<1,'G4 head axis mismatch');
} finally {
  actor.dispose();
  closeLocalCatalog(manifest);
}
