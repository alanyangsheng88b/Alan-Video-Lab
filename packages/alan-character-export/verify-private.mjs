// Usage: node packages/alan-character-export/verify-private.mjs <official.glb> [...]
// No files unless --examples OUT is passed for the authorised Medium source.
// Decode with the real Three.js loader,
// checking the actual skin, tongue/eyelid targets and mixer output after bake.
import assert from 'node:assert/strict';
import {readFile,stat,writeFile,realpath,mkdir} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {resolve,join,dirname,sep} from 'node:path';
import sharp from 'sharp';
import {AnimationMixer, Group, LoadingManager, Vector3} from 'three';
import {unzipSync,zipSync} from 'three/addons/libs/fflate.module.js';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {preparePresenterSurface} from '../../src/presenter-finish.mjs';
import {createState} from '../alan-character-core/index.mjs';
import {RELEASE, sha256} from '../alan-character-assets/index.mjs';
import {createManifest} from '../alan-character-assets/stage.mjs';
import {loadModelBytes} from '../alan-character-assets/index.mjs';
import {bindRig, STAGE} from '../alan-character-runtime/rig.mjs';
import {exportCharacterGLB,exportAnimationGLB,exportReleaseZIP,inspectRelease,restoreRelease,inspectReleaseZIP,loadCharacterPackage,restoreReleaseZIP} from './index.mjs';

globalThis.self=globalThis;
globalThis.createImageBitmap=async blob=>{
  const {data,info}=await sharp(Buffer.from(await blob.arrayBuffer()),{limitInputPixels:8192*8192})
    .ensureAlpha().raw().toBuffer({resolveWithObject:true});
  return {data,width:info.width,height:info.height,close(){}};
};
const loader=new GLTFLoader(new LoadingManager().setURLModifier(uri=>{
  assert.match(uri,/^blob:/);
  return uri;
}));
const at=(root,name)=>{const o=root.getObjectByName(name);assert.ok(o,name);return o};
function compare(a,b){
  a.updateMatrixWorld(true);b.updateMatrixWorld(true);
  let peak=0;
  for(const name of ['mixamorigHead','mixamorigLeftHand','mixamorigRightToeBase','mixamorigRightHandIndex3']){
    const x=at(a,name).matrixWorld.elements, y=at(b,name).matrixWorld.elements;
    for(let i=0;i<x.length;i++)peak=Math.max(peak,Math.abs(x[i]-y[i]));
  }
  assert.ok(peak<2e-5,'Mismatch in animated world coordinates: '+peak);
  for(const name of ['tripo_mesh_af9a3f0f','Alan_Tongue','Alan_LidUpper_L','Alan_Iris_R']){
    const x=at(a,name).morphTargetInfluences,y=at(b,name).morphTargetInfluences;
    assert.equal(x.length,y.length);
    assert.ok(x.every((v,i)=>Math.abs(v-y[i])<2e-5),name+' weight mismatch');
  }
  for(const name of ['tripo_mesh_af9a3f0f','Alan_Tongue']){
    const x=at(a,name),y=at(b,name);
    for(const index of [0,7,37,74,99,123]){
      const p=x.getVertexPosition(index,new Vector3()).applyMatrix4(x.matrixWorld);
      const q=y.getVertexPosition(index,new Vector3()).applyMatrix4(y.matrixWorld);
      assert.ok(p.distanceTo(q)<2e-5,'Skinned point deviation '+p.distanceTo(q));
    }
  }
  return peak;
}

// Export with the hat OFF at the snapshot, then scrub across a hat ON key.
// The generic glTF garment cut is static. Only the SDK can replay the full outfit.
async function wardrobeRoundTrip(actor){
  const previous=actor.getState();
  const tracks={body:[],hands:[],face:[],speech:[],gaze:[],wardrobe:[]};
  tracks.body=[{time:0,value:{motion:'greet',position:[.25,0,0]}}];
  tracks.wardrobe=[{time:0,value:{wardrobe:{cap:true}}},{time:1,value:{wardrobe:{cap:false}}}];
  await actor.restoreState({quality:'medium',duration:2,time:1.5,
    timeline:{version:1,duration:2,fps:24,clips:[],tracks}});
  const before=actor.getState();
  const full=await exportCharacterGLB(actor,{fps:24});
  const motion=await exportAnimationGLB(actor,{fps:24});
  assert.deepEqual(actor.getState(),before);
  const loaded=await loader.parseAsync(full,'');
  const hair=at(loaded.scene,'Alan_V113_SweptLocks');
  const mixer=new AnimationMixer(loaded.scene);
  mixer.clipAction(loaded.animations[0]).play();
  for(const t of [0,.5,1,1.5]){
    mixer.setTime(t);
    assert.equal(hair.morphTargetInfluences[0],0,'bare-head snapshot collapsed during hat key');
    actor.seek(t);
    assert.equal(at(actor.model,hair.name).visible,t>=1);
  }
  mixer.stopAllAction();
  await actor.restoreState(previous);
  const report=await restoreRelease(actor,motion);
  assert.deepEqual(report.state,before,'motion import rewrote the publication receipt');
  assert.equal(actor.getState().timeline.tracks.wardrobe.length,0);
  assert.deepEqual(actor.getFrame().position,previous.position);
  assert.deepEqual(actor.getFrame().wardrobe,previous.wardrobe);
  await actor.restoreState(previous);
}

async function run(file,examples){
  assert.ok((await stat(file)).size<=20*1024*1024);
  const bytes=(await readFile(file)).slice();
  const digest=await sha256(bytes), quality=Object.keys(RELEASE).find(k=>RELEASE[k]===digest);
  assert.ok(quality,'Supply the official, owner-only release');
  const buffer=bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length);
  const gltf=preparePresenterSurface(await loader.parseAsync(buffer,''));
  const rig=bindRig({gltf,bytes:buffer,release(){}});
  const root=new Group(),stage=new Group();
  stage.scale.setScalar(1/STAGE);stage.add(rig.rigRoot);root.add(stage);
  const state=createState(examples?{quality,expression:'smile',intensity:.82,motion:'greet',time:.6}:
    {quality,expression:'laugh',gaze:[.4,-.1],motion:'walk',time:.3,speed:1.25,
    wardrobe:{cap:false,shirt:'studio',leftShoe:false},position:[1,.2,-.3],rotation:[.15,.2,.4]});
  root.position.fromArray(state.position);root.rotation.fromArray(state.rotation);
  const actor={...rig,root,seek(t){state.time=t;rig.evaluate(state)},getState:()=>createState(state),
    restoreState(s){Object.assign(state,createState(s));actor.seek(state.time)}};
  actor.seek(state.time);
  const start=performance.now();
  const full=await exportCharacterGLB(actor), ms=Math.round(performance.now()-start);
  const motion=await exportAnimationGLB(actor), info=await inspectRelease(full), meta=await inspectRelease(motion);
  assert.equal(state.time,examples ? .6 : .3);assert.deepEqual(info.state,state);
  const [loaded,clip]=await Promise.all([loader.parseAsync(full,''),loader.parseAsync(motion,'')]);
  assert.equal(loaded.animations.length,1);assert.equal(clip.animations.length,1);
  assert.equal(info.morphs,52);assert.equal(info.bones,65);assert.equal(meta.animatedJoints,65);
  assert.equal(at(loaded.scene,'tripo_mesh_af9a3f0f').skeleton.bones.length,65);
  if(examples){
    assert.equal(quality,'medium');
    assert.ok(at(loaded.scene,'Alan_CapBrass').isSkinnedMesh);
  }else{
    assert.equal(at(loaded.scene,'tripo_mesh_af9a3f0f').geometry.index.count,
      at(actor.model,'tripo_mesh_af9a3f0f').geometry.drawRange.count);
    const hair=quality==='v112'?'Alan_V11_SweptLocks':'Alan_V113_SweptLocks';
    assert.ok(at(loaded.scene,hair).visible);
    assert.equal(loaded.scene.getObjectByName('Alan_CapBrass'),undefined);
    assert.ok(at(loaded.scene,'Alan_V11_shirt_studio').isSkinnedMesh);
    assert.ok(at(loaded.scene,'Alan_V11_leftShoe_off').isSkinnedMesh);
  }
  assert.equal(meta.triangles,0);
  let meshes=0;clip.scene.traverse(o=>{if(o.isMesh)meshes++});assert.equal(meshes,0);
  const peak=[compare(root,loaded.scene)];
  const mixer=new AnimationMixer(loaded.scene);
  mixer.clipAction(loaded.animations[0]).play();
  assert.ok(Math.abs(loaded.animations[0].duration-state.duration/state.speed)<1e-6);
  for(const t of [0,1/3,1.2,2,3.1]){
    mixer.setTime(t);actor.seek(t*state.speed);peak.push(compare(root,loaded.scene));
  }
  mixer.stopAllAction();
  const retarget=new AnimationMixer(loaded.scene);
  retarget.clipAction(clip.animations[0]).play();
  retarget.setTime(.9);actor.seek(.9*state.speed);
  loaded.scene.updateMatrixWorld(true);root.updateMatrixWorld(true);
  const bone='mixamorigLeftLeg';
  assert.ok(at(loaded.scene,bone).matrixWorld.elements.every((v,i)=>
    Math.abs(v-at(root,bone).matrixWorld.elements[i])<2e-5));
  const bad=full.slice(0);new Uint8Array(bad)[bad.byteLength-10]^=1;
  await assert.rejects(restoreRelease(actor,bad));assert.equal(state.time,.9*state.speed);
  await restoreRelease(actor,full);assert.equal(state.time,examples ? .6 : .3);
  if(!examples && quality==='medium'){
    const raw={};
    for(const key of Object.keys(RELEASE))raw[key]=await readFile(join(dirname(file),key+'.glb'));
    actor.manifest=await createManifest(raw);
    const zip=await exportReleaseZIP(actor,{version:'1.1.3'});
    const entries=unzipSync(new Uint8Array(zip));
    const receipt=JSON.parse(new TextDecoder().decode(entries['release.json']));
    assert.deepEqual(receipt.state,state);
    for(const f of receipt.files){
      assert.equal(await sha256(entries[f.name]),f.sha256);
      assert.equal(entries[f.name].byteLength,f.bytes);
    }
    // Fresh actor, zero access to any network endpoint, not even a fallback
    // for a requested LOD absent from this release.
    const originalFetch=globalThis.fetch, excluded=[];
    globalThis.fetch=async (input,opts)=>{
      const url=String(input.url||input.href||input);
      if(url.startsWith('blob:'))return originalFetch(input,opts);
      excluded.push(url);throw Error('Unexpected external request');
    };
    try{
      const digest=await sha256(zip);
      const view=await inspectReleaseZIP(zip);
      assert.equal(view.sha256,digest);assert.equal(view.manifest.version,'1.1.3');
      assert.equal(view.manifest.models.medium.included,true);
      assert.equal(view.manifest.models.low.included,false);
      assert.equal(view.manifest.presets.expressions.length,12);
      assert.equal(view.manifest.presets.motions.length,30);
      await assert.rejects(loadCharacterPackage(zip,{expectedSha256:'0'.repeat(64)}));
      const mounted=new Group(), player=await loadCharacterPackage(zip,{scene:mounted,expectedSha256:digest});
      const privateCatalog=player.actor.manifest;
      assert.equal(await sha256(player.actor.getSourceBytes()),RELEASE.medium);
      assert.equal(mounted.children[0],player.root);
      assert.equal(player.actor.bones.size,65);
      assert.deepEqual(player.actor.getState(),state);
      for (const time of [0,.4,1.8,2.9]){
        player.seek(time); actor.seek(time); compare(root,player.root);
      }
      player.play();player.update(.2);player.pause();
      assert.equal(player.actor.getState().time,2.9+.2*state.speed);
      await assert.rejects(player.actor.setQuality('low'),/离线/);
      assert.equal(player.actor.bones.size,65);
      await wardrobeRoundTrip(player.actor);
      player.dispose();player.dispose();
      assert.equal(mounted.children.length,0);
      await assert.rejects(loadModelBytes(privateCatalog,'medium'),/离线/);
      assert.equal(excluded.length,0);
      await restoreReleaseZIP(actor,zip);
      assert.equal(state.time,.3);
      const corrupt=(name)=>{
        const clone={...entries,[name]:entries[name].slice()};
        clone[name][clone[name].length-2]^=1;
        return zipSync(clone,{level:0}).buffer;
      };
      for (const name of ['catalog.json','source.delta','character.glb','motion.glb','release.json']){
        await assert.rejects(restoreReleaseZIP(actor,corrupt(name)));
        assert.equal(state.time,.3);
      }
      console.log(JSON.stringify({offlineBytes:zip.byteLength,deltaBytes:entries['source.delta'].length,
        version:receipt.version,externalRequests:excluded.length,sha256:digest}));
    }finally{globalThis.fetch=originalFetch}
    state.wardrobe.shirt=true;
    await restoreRelease(actor,motion);
    assert.equal(state.wardrobe.shirt,true);
    await restoreRelease(actor,full);
    assert.equal(state.wardrobe.shirt,'studio');
  }
  console.log(JSON.stringify({quality,bones:info.bones,morphs:info.morphs,frames:info.frames,
    fullBytes:info.bytes,motionBytes:meta.bytes,fullTracks:loaded.animations[0].tracks.length,
    skeletalTracks:clip.animations[0].tracks.length,ms,peakWorldError:Math.max(...peak)}));
  if(examples){
    const location=resolve(examples), parent=await realpath(dirname(location));
    const repo=await realpath(fileURLToPath(new URL('../../',import.meta.url)));
    assert.equal(parent,dirname(location),'Avoid symlinks in the output path');
    assert.ok(!((location+sep).startsWith(repo+sep)),'Use a new directory outside the public checkout');
    await mkdir(location,{mode:0o700});
    const write=(name,content)=>writeFile(join(location,name),content,{flag:'wx',mode:0o600});
    const summary={spec:'alan-character-examples/1',scope:'owner-only',sourceSha256:digest,
      quality,action:state.motion,duration:state.duration,fps:info.fps,frames:info.frames,
      files:[{name:'Alan-greet.glb',...info},{name:'Alan-greet-motion.glb',...meta}].map(
        ({name,kind,sha256,bytes,animatedJoints,bones,morphs,clips})=>({name,kind,sha256,bytes,animatedJoints,bones,morphs,clips}))};
    await write('Alan-greet.glb',new Uint8Array(full));
    await write('Alan-greet-motion.glb',new Uint8Array(motion));
    await write('examples.json',JSON.stringify(summary,null,2)+'\n');
  }
  rig.dispose();
}
assert.ok(process.argv.length>2,'Supply one or more local, owner-only GLBs');
if(process.argv[2]==='--examples'){
  assert.equal(process.argv.length,5,'--examples NEW_OWNER_ONLY_DIR <medium.glb>');
  await run(process.argv[4],process.argv[3]);
}else for(const file of process.argv.slice(2))await run(file);
