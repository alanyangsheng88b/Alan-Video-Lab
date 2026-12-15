// Optional CPU test: approved manifest plus a local array of per-PTS records.
// No source media/landmarks leave this process. No fabricated motion is added.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {AnimationMixer,LoopOnce,Vector3} from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import sharp from 'sharp';
import {loadCharacter} from '../alan-character-runtime/index.mjs';
import {openLocalCatalog,closeLocalCatalog,RELEASE} from '../alan-character-assets/index.mjs';
import {inspectReleaseZIP,inspectRelease,exportReleaseZIP,loadCharacterPackage} from '../alan-character-export/index.mjs';
import {createCommandEngine} from '../alan-character-command/index.mjs';
import {retargetCapture} from './retarget.mjs';

const [, ,folder,rawPath,tier='medium']=process.argv;
assert.ok(folder&&rawPath&&Object.hasOwn(RELEASE,tier),'Pass authorized private directory and locally extracted frame-array.json [medium|low|closeup].');
const raw=JSON.parse(await readFile(rawPath,'utf8'));
const source=Array.isArray(raw)?raw:raw.frames;
const options=Array.isArray(raw)?{}:raw.options??{};
const manifest=await openLocalCatalog(await readFile(join(folder,'manifest.json')),tier,
  await readFile(join(folder,RELEASE[tier]+'.glb')));
globalThis.self=globalThis;
globalThis.createImageBitmap=async blob=>{
  const {data,info}=await sharp(Buffer.from(await blob.arrayBuffer())).ensureAlpha().raw().toBuffer({resolveWithObject:true});
  return {data,width:info.width,height:info.height,close(){}};
};
const original=globalThis.fetch;
globalThis.fetch=(url,...rest)=>{
  assert.match(String(url?.url??url),/^blob:/);
  return original(url,...rest);
};
// Match the editor’s untouched opening state, not a special rig test pose.
const actor=await loadCharacter({manifest,quality:tier,state:{quality:tier,pose:'present',expression:'smile',intensity:.85,time:.88}});
let portable;
try{
  const engine=createCommandEngine(actor.getState()),base=engine.snapshot();
  const before=performance.now();
  const plan=retargetCapture(source,{...options,state:base.state});
  const proposed=engine.preview(plan.commands,{source:'ai',scope:plan.scope,expectedVersion:base.version,expectedHash:base.hash});
  const accepted=engine.commit(proposed);
  assert.equal(engine.undo().hash,base.hash);assert.equal(engine.redo().hash,accepted.hash);
  const replay=createCommandEngine(accepted.state,JSON.parse(JSON.stringify(accepted))).snapshot();
  assert.deepEqual(replay.state,accepted.state);
  const projectMs=performance.now()-before;
  const names=['LeftArm','LeftForeArm','RightArm','RightForeArm','LeftUpLeg','LeftLeg','RightUpLeg','RightLeg'];
  const tip=name=>name.replace(/(ForeArm|Arm|UpLeg|Leg)$/,key=>({Arm:'ForeArm',ForeArm:'Hand',UpLeg:'Leg',Leg:'Foot'})[key]);
  const position=n=>actor.bones.get(n).getWorldPosition(new Vector3());
  const lengths=()=>names.map(n=>position(n).distanceTo(position(tip(n))));
  const originalLengths=lengths();
  await actor.restoreState(replay.state);
  const exportStart=performance.now();
  const zip=await exportReleaseZIP(actor,{version:'1.3.0',fps:30});
  const receipt=await inspectReleaseZIP(zip), full=await inspectRelease(receipt.character),clip=await inspectRelease(receipt.motion);
  assert.equal(full.bones,65);assert.equal(full.morphs,52);assert.equal(clip.animatedJoints,65);
  assert.deepEqual(full.state,replay.state);assert.deepEqual(clip.state,replay.state);
  const exportMs=performance.now()-exportStart;
  const frames=full.frames,duration=full.state.duration;
  function player(gltf){
    const mixer=new AnimationMixer(gltf.scene);
    const action=mixer.clipAction(gltf.animations[0]).setLoop(LoopOnce,1);
    action.clampWhenFinished=true;
    return time=>{action.reset().play();mixer.setTime(time);gltf.scene.updateMatrixWorld(true);return gltf.scene};
  }
  const loader=new GLTFLoader(),show=player(await loader.parseAsync(receipt.character,'')),motion=player(await loader.parseAsync(receipt.motion,''));
  portable=await loadCharacterPackage(zip,{expectedSha256:receipt.sha256});
  let boneDrift=0,pinError=0,penetration=0,worldDrift=0,morphDrift=0,maxSlip=0,limited=0,pins=0;
  const previous={},meshes=[];
  const frozen=show(0);
  actor.model.traverse(mesh=>{
    // GLB freezes wardrobe: the invisible spare under-cap groom is not in
    // the emitted scene. Check every visible deforming mesh, not a shortlist.
    if(mesh.visible&&mesh.morphTargetInfluences?.length){
      const baked=frozen.getObjectByName(mesh.name);
      assert.equal(baked?.morphTargetInfluences?.length,mesh.morphTargetInfluences.length);
      meshes.push([mesh.morphTargetInfluences,baked.morphTargetInfluences]);
    }
  });
  assert.ok(meshes.length>0,'No deforming meshes in the imported model');
  let maxBothAbove=0,contactWindows=0,visibleFeet=0;
  for(let i=0;i<frames;i++){
    const t=duration*i/(frames-1);
    actor.seek(t);actor.root.updateMatrixWorld(true);portable.seek(t);portable.actor.root.updateMatrixWorld(true);
    const nodes=[show(t),motion(t),portable.actor.root];
    for(const [name,bone] of actor.bones){
      const a=bone.matrixWorld.elements;
      for(const scene of nodes){
        const test=scene.getObjectByName(bone.name);
        assert.ok(test,'Unbound joint '+name);
        for(let k=0;k<16;k++)worldDrift=Math.max(worldDrift,Math.abs(a[k]-test.matrixWorld.elements[k]));
      }
    }
    for(const [weights,baked] of meshes)
      weights.forEach((x,k)=>{morphDrift=Math.max(morphDrift,Math.abs(x-baked[k]))});
    boneDrift=Math.max(boneDrift,...lengths().map((l,j)=>Math.abs(l-originalLengths[j])));
    const constraints=actor.getRig().constraints;
    const feet=[constraints.LeftFoot,constraints.RightFoot];
    if(feet.every(f=>f.target)){
      visibleFeet++;
      maxBothAbove=Math.max(maxBothAbove,Math.min(...feet.map(f=>f.actual[1]-f.floor)));
    }
    for(const [name,c] of Object.entries(constraints))if(c.target){
      pins++;pinError=Math.max(pinError,c.error);if(c.limited)limited++;
      if(!name.endsWith('Foot'))continue;
      penetration=Math.max(penetration,c.floor-c.actual[1]);
      const key=name.startsWith('Left')?'left':'right';
      const phase=plan.report.footLock?.[key].findIndex(x=>t+plan.sourceRange[0]>=x.start&&t+plan.sourceRange[0]<=x.end);
      if(phase>=0){
        const now=position(name),p=previous[key];
        if(p&&p.phase===phase)maxSlip=Math.max(maxSlip,Math.hypot(now.x-p.now.x,now.z-p.now.z));
        else {previous[key]={phase,now};contactWindows++}
      }
    }
  }
  console.log(JSON.stringify({tier,inputSamples:source.length,projectMs,exportMs,frames,zipBytes:zip.byteLength,
    counts:plan.report.trackCounts,coverage:plan.report.coverage,wristCoverage:plan.report.wristCoverage,
    contactSamples:plan.report.footLock?.lockedSamples,pins,limited,worldDrift,morphDrift,boneDrift,
    meshCount:meshes.length,boneCount:actor.bones.size,visibleFeet,contactWindows,
    maxLowerFootClearanceMm:visibleFeet?maxBothAbove*1000:null,maxIKErrorMm:pinError*1000,soleSupportPenetrationMm:penetration*1000,contactWindowMaxAnkleSlipMm:maxSlip*1000}));
  assert.ok(worldDrift<.00005&&morphDrift<.00005,'Character or clip disagrees with captured keys');
  assert.ok(boneDrift<.0001,'Solver stretched a limb');
} finally {
  portable?.dispose();actor.dispose();closeLocalCatalog(manifest);
}
