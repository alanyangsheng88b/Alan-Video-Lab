// Local inspection only. No material decoding, remote fetches or writes.
import {readFile,stat} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {Box3,LoadingManager,Vector3} from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {ARKIT_CHANNELS,bindFaceChannels} from '../src/face-channels.mjs';
import {createPresenter} from '../src/presenter.js';
import {VISEMES} from '../src/facial-rig.mjs';
import {presenterScene} from '../src/presenter-scene.mjs';

const original=new URL('../public/models/Alan_textured.glb',import.meta.url);
const presetModule=new URL('../src/face-expressions.mjs',import.meta.url);
// Alpha 15 and older checkouts lack this module. Never evaluate code from the GLB.
const presets=existsSync(presetModule)?await import(presetModule.href):null;
const maxBytes=20*1024*1024,epsilon=1e-6,envelope=.10;
const check=(ok,message)=>{if(!ok)throw Error(message)};
const round=x=>Number(x.toPrecision(8));
const collect=(root,match)=>{
 const items=[];
 root.traverse(o=>{if(match(o))items.push(o)});
 return items;
};

async function decode(input){
 const b=Buffer.from(input);
 check(b.length>=28&&b.length<=maxBytes&&b.readUInt32LE(0)===0x46546c67&&
  b.readUInt32LE(4)===2&&b.readUInt32LE(8)===b.length,'Invalid GLB header or size');
 const n=b.readUInt32LE(12);
 check(n%4===0&&28+n<=b.length&&b.readUInt32LE(16)===0x4e4f534a&&
  b.readUInt32LE(24+n)===0x004e4942&&b.readUInt32LE(20+n)===b.length-28-n,'Invalid GLB chunks');
 const g=JSON.parse(b.subarray(20,20+n));
 check(g.buffers?.length===1&&!g.buffers[0].uri&&g.buffers[0].byteLength<=b.length-28-n&&
  !g.images?.some(i=>i.uri),'Only embedded GLB resources are supported');
 // Sparse targets can expand far beyond the on-disk byte count.
 let rows=0;
 for(const a of g.accessors){
  rows+=a.count;
  check(Number.isSafeInteger(a.count)&&a.count>0&&rows<=5000000,'Unsupported GLB accessor budget');
 }
 delete g.images;delete g.textures;delete g.materials;
 for(const mesh of g.meshes)for(const p of mesh.primitives)delete p.material;
 const json=Buffer.from(JSON.stringify(g));
 check(json.length<=n,'Unsupported GLB JSON padding');
 b.fill(32,20,20+n);
 json.copy(b,20);
 const manager=new LoadingManager().setURLModifier(()=>{throw Error('External resource blocked')});
 const asset=await new GLTFLoader(manager).parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.length),'');
 asset.scene.updateMatrixWorld(true);
 return asset;
}

const position=o=>o.getWorldPosition(new Vector3());
function shoulders(root){
 const arms=collect(root,o=>o.isBone&&/(Left|Right)Arm$/.test(o.name));
 const l=arms.find(o=>o.name.endsWith('LeftArm')),r=arms.find(o=>o.name.endsWith('RightArm'));
 if(!l||!r)return null;
 const axis=position(l).sub(position(r)),mid=position(l).lerp(position(r),.5);
 if(axis.lengthSq()<1e-12)return null;
 return {axis:axis.normalize(),mid};
}

function inspectRig(root,reference){
 const skins=collect(root,o=>o.isSkinnedMesh);
 const skeletons=[...new Set(skins.map(m=>m.skeleton))];
 const issues=new Set();
 const same=(a,b)=>a?.elements.every((v,j)=>Math.abs(v-b.elements[j])<=1e-5);
 if(!skins.length)issues.add('No bound skin');
 for(const skeleton of skeletons){
  if(skeleton.bones.length!==reference.bones.length)issues.add('Joint count');
  for(const [i,bone] of skeleton.bones.entries()){
   const ref=reference.bones[i];
   if(!ref||bone.name!==ref.name||bone.parent?.name!==ref.parent?.name)issues.add('Joint name, order or hierarchy');
   if(ref&&!same(bone.matrixWorld,ref.matrixWorld))issues.add('Rest transform');
   if(ref&&!same(skeleton.boneInverses[i],reference.boneInverses[i]))issues.add('Inverse bind matrix');
  }
 }
 for(const skin of skins){
  const {position,skinWeight,skinIndex}=skin.geometry.attributes;
  if(skinWeight?.count!==position.count||skinIndex?.count!==position.count){issues.add('Missing skin attributes');continue}
  for(let i=0;i<position.count;i++)for(let j=0;j<4;j++){
   const index=skinIndex.getComponent(i,j),weight=skinWeight.getComponent(i,j);
   if(!Number.isFinite(weight)||weight<0||!skin.skeleton.bones[index])issues.add('Invalid skin weights or joint index');
  }
 }
 return {compatible:issues.size===0,skinnedPrimitives:skins.length,jointCounts:skeletons.map(s=>s.bones.length),issues:[...issues]};
}

// Capture the neutral skin of the same posed model, not a bind-box estimate.
const point=(mesh,i,v)=>mesh.getVertexPosition(i,v).applyMatrix4(mesh.matrixWorld);
function sampler(root,height){
 const frame=shoulders(root);
 const parts=collect(root,o=>o.isMesh&&o.morphTargetInfluences?.length).map(mesh=>{
  mesh.morphTargetInfluences.fill(0);
  const p=mesh.geometry.attributes.position,base=new Float64Array(p.count*3),v=new Vector3();
  for(let i=0;i<p.count;i++)point(mesh,i,v).toArray(base,3*i);
  check(base.every(Number.isFinite),'Non-finite neutral vertex');
  return {mesh,base};
 });
 return (signal=null)=>{
  let peak=0,movedVertices=0,left=0,right=0,leftPeak=0,rightPeak=0;
  const hash=createHash('sha256'),v=new Vector3(),basePoint=new Vector3();
  for(const [part,{mesh,base}] of parts.entries()){
   const weights=mesh.morphTargetInfluences;
   check(weights.every(v=>Number.isFinite(v)&&v>=0&&v<=1),'Invalid mixed weight');
   if(!weights.some(Boolean))continue;
   for(let i=0;i<base.length/3;i++){
    basePoint.fromArray(base,3*i);
    point(mesh,i,v).sub(basePoint);
    const length=v.length();
    check(Number.isFinite(length),'Non-finite displaced vertex');
    if(length<=epsilon)continue;
    movedVertices++;peak=Math.max(peak,length);
    if(frame){
     const side=basePoint.sub(frame.mid).dot(frame.axis);
     if(side>epsilon){left+=length*length;leftPeak=Math.max(leftPeak,length)}
     else if(side< -epsilon){right+=length*length;rightPeak=Math.max(rightPeak,length)}
     else {left+=length*length/2;right+=length*length/2}
    }
    // Include vertex identity: equal motion on opposite sides is NOT a duplicate.
    if(signal)signal.push(part,i,v.x,v.y,v.z);
    hash.update([part,i,...v.toArray().map(x=>Math.round(x/epsilon))].join(',')+';');
   }
  }
  return {movedVertices,peak:round(peak),peakHeightFraction:round(peak/height),
   sidePeaks:frame?{left:round(leftPeak),right:round(rightPeak)}:null,
   asymmetry:left+right?round((left-right)/(left+right)):null,
   withinEnvelope:peak<=height*envelope,field:hash.digest('hex')};
 };
}

function duplicates(rows,key){
 const groups=new Map();
 for(const row of rows){
  if(!groups.has(row.field))groups.set(row.field,[]);
  groups.get(row.field).push(row[key]);delete row.field;
 }
 return [...groups.values()].filter(group=>group.length>1).map(group=>group.sort());
}

// Same support, same direction, different gain: a copied and scaled control
// can look unique under an equality-only check. Do not merge opposite actions.
function scaledCopies(signals){
 const copies=[];
 for(const [a,x] of signals)for(const [b,y] of signals){
  if(a>=b||!x.length||x.length!==y.length)continue;
  let xx=0,xy=0,yy=0;
  for(let i=0;i<x.length;i+=5){
   if(x[i]!==y[i]||x[i+1]!==y[i+1]){xy=0;break}
   for(let j=i+2;j<i+5;j++){xx+=x[j]*x[j];xy+=x[j]*y[j];yy+=y[j]*y[j]}
  }
  const cosine=xy/Math.sqrt(xx*yy),gain=xy/xx;
  if(cosine>=.99999&&Math.abs(gain-1)>1e-5)copies.push({a,b,cosine:round(cosine),gain:round(gain)});
 }
 return copies;
}

function inspectEmbedded(asset,height){
 const root=asset.scene,frame=shoulders(root),measure=sampler(root,height);
 const meshes=collect(root,o=>o.isMesh&&o.morphTargetInfluences?.length);
 // Keep the application's legacy lid correction; classify actual movement independently.
 const side=mesh=>{
  if(!frame)return null;
  const center=new Box3().setFromBufferAttribute(mesh.geometry.attributes.position).getCenter(new Vector3());
  const x=mesh.localToWorld(center).sub(frame.mid).dot(frame.axis);
  return Math.abs(x)<1e-8?null:x>0?'Left':'Right';
 };
 const {bindings}=bindFaceChannels(meshes,false,side);
 const zeroSlots=[],unboundSlots=[],duplicateSlots=[],groups=new Map();
 let slots=0,missingExtrema=0;
 for(const mesh of meshes){
  const ref=asset.parser.associations.get(mesh),def=asset.parser.json.meshes[ref.meshes];
  const primitive=def.primitives[ref.primitives],names=def.extras?.targetNames;
  const seen=new Set(),rawNames=new Set();
  for(const [i,target] of primitive.targets.entries()){
   slots++;
   const raw=names?.[i]??'#'+i,info={mesh:mesh.name,index:i,raw};
   const binding=bindings.find(b=>b.weights===mesh.morphTargetInfluences&&b.i===i);
   const key=binding?.channel??raw;
   if(rawNames.has(raw)||seen.has(key))duplicateSlots.push(info);
   seen.add(key);rawNames.add(raw);
   const attr=mesh.geometry.morphAttributes.position?.[i];
   if(target.POSITION===undefined){zeroSlots.push(info);continue}
   const accessor=asset.parser.json.accessors[target.POSITION];
   if(!accessor.min||!accessor.max)missingExtrema++;
   check(attr?.count===mesh.geometry.attributes.position.count&&attr.itemSize===3,'Invalid POSITION target');
   let moved=false;
   for(let j=0;j<attr.count;j++){
    const x=attr.getX(j),y=attr.getY(j),z=attr.getZ(j);
    check(Number.isFinite(x+y+z),'Non-finite morph target');
    if(Math.max(Math.abs(x),Math.abs(y),Math.abs(z))>epsilon)moved=true;
   }
   if(!moved){zeroSlots.push(info);continue}
   if(!binding){unboundSlots.push(info);continue}
   if(!groups.has(binding.channel))groups.set(binding.channel,[]);
   groups.get(binding.channel).push(binding);
  }
 }
 const controls=[],signals=new Map();
 for(const [channel,entries] of groups){
  for(const b of entries)b.weights[b.i]=1;
  const signal=[];
  controls.push({channel,bindings:entries.length,...measure(signal)});
  signals.set(channel,signal);
  for(const b of entries)b.weights[b.i]=0;
 }
 const duplicateFields=duplicates(controls,'channel');
 const arkitChannels=ARKIT_CHANNELS.filter(name=>controls.some(c=>c.channel===name&&c.movedVertices));
 const distinctArkitFields=arkitChannels.length-duplicateFields.reduce((n,group)=>
  n+Math.max(0,group.filter(channel=>arkitChannels.includes(channel)).length-1),0);
 const paired=/^(?:eye.+|brow.+|cheekSquint|noseSneer|mouth(?:Smile|Frown|Dimple|Stretch|Press|LowerDown|UpperUp))(?:Left|Right)$/;
 const sideWarnings=controls.filter(c=>paired.test(c.channel)&&
  (c.channel.endsWith('Left')?c.asymmetry<0:c.asymmetry>0)).map(c=>c.channel);
 return {slots,missingExtrema,zeroSlots,unboundSlots,duplicateSlots,controls,duplicateFields,
  scaledCopies:scaledCopies(signals),sideWarnings,arkitChannels,
  distinctArkitFields,visemes:controls.filter(c=>c.movedVertices&&c.channel.startsWith('viseme_')).map(c=>c.channel)};
}

const key=value=>[{time:0,value}];
function inspectRuntime(asset,extraPoses){
 const actor=createPresenter(asset);
 try{
  const {presenter:config,objects}=presenterScene('wave');
  const target=objects.find(o=>o.id===config.target).position;
  const evaluate=face=>actor.pose({...config,face:{blink:false,...face}},2,target);
  evaluate({});
  const measure=sampler(actor.root,config.height);
  const capabilities=actor.faceCapabilities;
  const unavailablePresets=[],presetSamples=[];
  if(presets)for(const {id} of presets.facePresets){
   const support=presets.expressionSupport(capabilities,id);
   if(!support.enabled){unavailablePresets.push({id,missing:support.missing});continue}
   const face={};
   presets.keyExpression(face,2,id,1,capabilities);
   presetSamples.push({id,face});
  }
  const samples=[
   {id:'neutral',face:{}},
   {id:'smiling-aa',face:{expressionKeys:key([.7,.25,0,0]),visemes:key([.85,0,0,0,0,0])}},
   {id:'brow-wink',face:{expressionKeys:key([0,.65,1,0])}},
   {id:'blink-closure',face:{blink:true,visemes:key([0,0,0,0,.85,0])}},
   {id:'arkit-stress',face:{arkitTrack:{channels:ARKIT_CHANNELS,keys:key(ARKIT_CHANNELS.map(()=>1))}}},
   ...extraPoses(capabilities)
  ];
  const poses=samples.map(({id,face})=>{evaluate(face);return {id,...measure()}});
  const expressions=presetSamples.map(({id,face})=>{evaluate(face);return {id,...measure()}});
  // Exercise the same single-key preset plus one spoken shape at a time.
  // Count a pairing only when the actual mixer drove that viseme.
  const speechSweep={samples:0,peakHeightFraction:0,worst:null,failed:[]};
  const vowels=VISEMES.slice(1);
  for(const {id,face} of presetSamples)for(const [i,vowel] of vowels.entries()){
   const channel='viseme_'+vowel;
   if(!capabilities.boundChannels?.includes(channel))continue;
   const state=evaluate({...face,visemes:key(vowels.map((_,j)=>i===j?.85:0))});
   const pose=measure(),pair={id,channel};
   if(!(state.face.applied?.[channel]>0)){speechSweep.failed.push({...pair,reason:'inactive'});continue}
   speechSweep.samples++;
   if(pose.peakHeightFraction>speechSweep.peakHeightFraction){
    speechSweep.peakHeightFraction=pose.peakHeightFraction;speechSweep.worst=pair;
   }
   if(!pose.withinEnvelope)speechSweep.failed.push({...pair,reason:'displacement'});
  }
  return {capabilities,poses,duplicatePoses:duplicates(poses,'id'),presets:presets?
   {expressions,speechSweep,unavailable:unavailablePresets,duplicatePoses:duplicates(expressions,'id')}:null};
 }finally{actor.dispose()}
}

export async function auditFace(bytes,{extraPoses=()=>[]}={}){
 const asset=await decode(bytes);
 const reference=await decode(await readFile(original));
 const rig=inspectRig(asset.scene,collect(reference.scene,o=>o.isSkinnedMesh)[0].skeleton);
 asset.scene.traverse(o=>o.morphTargetInfluences?.fill(0));
 const box=new Box3().setFromObject(asset.scene,true),height=box.max.y-box.min.y;
 check(Number.isFinite(height)&&height>.01,'Invalid or non-finite GLB bounds');
 const embedded=inspectEmbedded(asset,height);
 const runtime=rig.compatible?inspectRuntime(asset,extraPoses):null;
 return {schema:1,sha256:createHash('sha256').update(bytes).digest('hex'),bytes:bytes.length,
  height:round(height),epsilon,envelope,collisionTested:false,rig,embedded,runtime};
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 try{
  check(process.argv.length<=3,'Usage: node server/audit-alan-face.mjs [local.glb]');
  const path=process.argv[2]??original;
  const info=await stat(path);
  check(info.isFile()&&info.size<=maxBytes,'Expected a local GLB up to 20 MiB');
  const report=await auditFace(await readFile(path));
  console.log(JSON.stringify(report,null,2));
  const samples=[...report.embedded.controls,...(report.runtime?.poses??[]),...(report.runtime?.presets?.expressions??[])];
  if(!report.rig.compatible||samples.some(p=>!p.withinEnvelope)||report.runtime?.presets?.speechSweep.failed.length)process.exitCode=2;
 }catch(error){
  console.error('Face audit: '+(error.code??error.message));process.exitCode=1;
 }
}
