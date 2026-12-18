// Run on the original V11.3 G4 assets. Never stages private bytes in the repo.
import assert from 'node:assert/strict';
import {readFile,writeFile,realpath,mkdir} from 'node:fs/promises';
import {resolve,join,dirname,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {AnimationMixer,Group,LoopOnce} from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import sharp from 'sharp';
import {createManifest} from '../alan-character-assets/stage.mjs';
import {RELEASE,openLocalCatalog,closeLocalCatalog,sha256} from '../alan-character-assets/index.mjs';
import {loadCharacter} from '../alan-character-runtime/index.mjs';
import {previewCommands} from '../alan-character-command/index.mjs';
import {createInteraction} from '../alan-character-interaction/index.mjs';
import {exportReleaseZIP,inspectReleaseZIP,inspectRelease,loadCharacterPackage} from '../alan-character-export/index.mjs';
import {read} from '../alan-character-export/codec.mjs';
import {unzipStored} from '../alan-character-export/zip.mjs';
import {PROMPTS,planPerformance} from '../alan-character-director/index.mjs';
import {validatePerformanceAsync} from './index.mjs';

const [, , folder,target]=process.argv;
assert.ok(folder,'check-private.mjs OWNER_INPUT [NEW_OWNER_OUTPUT]');
const files={};
for(const quality of Object.keys(RELEASE))files[quality]=await readFile(join(folder,quality+'.glb'));
const manifest=await openLocalCatalog(Buffer.from(JSON.stringify(await createManifest(files))+'\n'),'medium',files.medium);
const fetchOriginal=globalThis.fetch;
let external=0;
globalThis.fetch=(url,...rest)=>{
  if(!/^blob:/.test(String(url?.url??url))){external++;throw Error('Unexpected external request')}
  return fetchOriginal(url,...rest);
};
globalThis.self=globalThis;
globalThis.createImageBitmap=async blob=>{
  const {data,info}=await sharp(Buffer.from(await blob.arrayBuffer()),{limitInputPixels:8192*8192})
    .ensureAlpha().raw().toBuffer({resolveWithObject:true});
  return {data,width:info.width,height:info.height,close(){}};
};

const world=new Group(),actor=await loadCharacter({manifest,scene:world,state:{quality:'medium',duration:10,pose:'attention'}});
const draft=planPerformance(PROMPTS.D,{state:actor.getState(),rig:actor.getRig()});
const take=previewCommands(actor.getState(),draft.commands);
await actor.restoreState(JSON.parse(JSON.stringify(take.state)));
const before=actor.getState();
const validation=await validatePerformanceAsync(actor,{scene:take.scene,fps:30});
console.log('Validation',JSON.stringify(validation));
assert.equal(validation.metrics.samples,301);
assert.ok(validation.metrics.gripSamples>0&&validation.metrics.pointSamples>0);
assert.ok(validation.metrics.eyeSamples>0);
assert.ok(validation.metrics.maxGripGapMm<3&&validation.metrics.maxPointGapMm<3);
assert.ok(validation.metrics.maxHandIntrusionMm<2);
assert.deepEqual(validation.warnings,[]);
assert.ok(validation.metrics.maxIkErrorMm<.5&&validation.metrics.maxFootSlipMm<1);
assert.deepEqual(actor.getState(),before);
await assert.rejects(validatePerformanceAsync(actor,{signal:AbortSignal.abort()}),{name:'AbortError'});
await assert.rejects(exportReleaseZIP(actor,{sceneData:{...take.scene,token:'never'}}));
const start=performance.now();
const zip=await exportReleaseZIP(actor,{sceneData:take.scene,version:'1.2.0',fps:30});
const exportMs=Math.round(performance.now()-start);
assert.deepEqual(actor.getState(),before);
const entries=unzipStored(zip);
for(const [name,body] of entries){
  const text=name.endsWith('.glb')?read(body).text:new TextDecoder().decode(
    name==='source.delta'?new Uint8Array(body,12,new DataView(body).getUint32(4,true)):body);
  const privateMarker=/(?:https?:\/\/|["']uri["']\s*:|login|cookie|authorization|access[_-]?token|api[_-]?key|password|sessionid|bearer|[?&]sig=|data:[^;]+;base64,)/i;
  assert.ok(!privateMarker.test(text),'Check metadata before release: '+name);
}
const receipt=await inspectReleaseZIP(zip),info=await inspectRelease(receipt.character);
assert.equal(receipt.sha256,await sha256(zip));
assert.deepEqual(info.sceneData,take.scene);
assert.deepEqual(receipt.manifest.sceneData,take.scene);
assert.deepEqual(receipt.manifest.state,before);
assert.equal(info.bones,65);
assert.equal(info.morphs,52);
assert.equal(info.frames,301);
const loader=new GLTFLoader();
const [full,motion]=await Promise.all([loader.parseAsync(receipt.character,''),loader.parseAsync(receipt.motion,'')]);
const sample=doc=>{
  const mixer=new AnimationMixer(doc.scene);
  const action=mixer.clipAction(doc.animations[0]).setLoop(LoopOnce,1);
  action.clampWhenFinished=true;
  return time=>{action.reset().play();mixer.setTime(time);doc.scene.updateMatrixWorld(true)};
};
const sampleGLB=sample(full),sampleClip=sample(motion);
const host=new Group();
const player=await loadCharacterPackage(zip,{scene:host,expectedSha256:receipt.sha256});
const fixtures=createInteraction(world,actor);
assert.equal(await sha256(player.actor.getSourceBytes()),RELEASE.medium);
assert.deepEqual(player.actor.getState(),before);
assert.equal(motion.scene.getObjectByName('AlanProp_pcb'),undefined);
assert.ok(full.scene.getObjectByName('AlanProp_pcb'));
const keys=['mixamorigRightHand','mixamorigLeftHand','mixamorigLeftHandIndex3','mixamorigHead','mixamorigLeftFoot','mixamorigRightFoot'];
const peak={portable:0,glb:0,motion:0,face:0};
const compare=(target,names,kind)=>{
  for(const name of names){
    const a=world.getObjectByName(name),b=target.getObjectByName(name);
    assert.ok(a&&b,'Missing '+name);
    for(let i=0;i<16;i++)peak[kind]=Math.max(peak[kind],Math.abs(a.matrixWorld.elements[i]-b.matrixWorld.elements[i]));
  }
};
const sampleTimes=[...Array.from({length:301},(_,i)=>i/30),5,2.8];
for(const t of sampleTimes){
  actor.seek(t);fixtures.update(take.scene,t);world.updateMatrixWorld(true);
  player.seek(t);host.updateMatrixWorld(true);
  sampleGLB(t);sampleClip(t);
  compare(host,[...keys,'AlanProp_pcb'],'portable');
  compare(full.scene,[...keys,'AlanProp_pcb'],'glb');
  compare(motion.scene,keys,'motion');
  for(const id of ['Alan_LidUpper_L','Alan_Tongue','Alan_Iris_R','tripo_mesh_af9a3f0f']){
    const orig=actor.model.getObjectByName(id).morphTargetInfluences;
    for(const graph of [host,full.scene]){
      const other=graph.getObjectByName(id).morphTargetInfluences;
      assert.equal(other.length,orig.length);
      for(let i=0;i<orig.length;i++)peak.face=Math.max(peak.face,Math.abs(orig[i]-other[i]));
    }
  }
}
console.log('Peak world matrix and weight differences',peak);
for(const [name,value] of Object.entries(peak))assert.ok(value<2e-5,name+' preview mismatch: '+value);
assert.equal(external,0);
player.dispose();player.dispose();
assert.equal(host.children.length,0);
fixtures.dispose();actor.dispose();closeLocalCatalog(manifest);
const report={version:'1.2.0',source:draft.source,objects:Object.keys(take.scene.objects).length,events:take.scene.events.length,archive:'Alan-1.2.0.zip',sha256:receipt.sha256,bytes:zip.byteLength,frames:info.frames,bones:info.bones,
  morphs:info.morphs,fullTracks:full.animations[0].tracks.length,clipTracks:motion.animations[0].tracks.length,
  peak,samplesCompared:sampleTimes.length,external,validation,files:receipt.manifest.files};
if(target){
  const output=resolve(target),repo=await realpath(fileURLToPath(new URL('../../',import.meta.url)));
  assert.equal(await realpath(dirname(output)),dirname(output),'No symlinks in output path');
  assert.ok(!(output+sep).startsWith(repo+sep),'Never output private assets to Git');
  await mkdir(output,{mode:0o700});
  const write=(name,content)=>writeFile(join(output,name),content,{flag:'wx',mode:0o600});
  await write(report.archive,new Uint8Array(zip));
  for(const name of ['character.glb','motion.glb','release.json'])await write(name,new Uint8Array(entries.get(name)));
  await write('receipt.json',JSON.stringify(report,null,2)+'\n');
}
console.log(JSON.stringify({exportMs,...report}));
