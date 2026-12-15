// Opt-in, owner-only. No input from the network and no writes inside Git.
import assert from 'node:assert/strict';
import {readFile,writeFile,realpath,mkdir} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {resolve,join,dirname,sep} from 'node:path';
import sharp from 'sharp';
import {createManifest} from '../alan-character-assets/stage.mjs';
import {RELEASE,openLocalCatalog,closeLocalCatalog,sha256} from '../alan-character-assets/index.mjs';
import {normalizeState} from '../alan-character-core/index.mjs';
import {loadCharacter} from '../alan-character-runtime/index.mjs';
import {inspectReleaseZIP,exportReleaseZIP,loadCharacterPackage} from './index.mjs';
import {read} from './codec.mjs';
import {unzipStored} from './zip.mjs';

const [, , folder,target]=process.argv;
assert.ok(folder && target,'package-example.mjs OWNER_INPUT NEW_OWNER_OUTPUT');
const output=resolve(target), repo=await realpath(fileURLToPath(new URL('../../',import.meta.url)));
assert.equal(await realpath(dirname(output)),dirname(output),'Output cannot cross symlinks');
assert.ok(!(output+sep).startsWith(repo+sep),'Output must be outside Git');
const raw={};
for (const key of Object.keys(RELEASE))raw[key]=await readFile(join(folder,key+'.glb'));
const cat=Buffer.from(JSON.stringify(await createManifest(raw))+'\n');
const manifest=await openLocalCatalog(cat,'medium',raw.medium);
const old=globalThis.fetch;
globalThis.fetch=(input,opts)=>{
  assert.match(String(input.url||input.href||input),/^blob:/);
  return old(input,opts);
};
globalThis.self=globalThis;
globalThis.createImageBitmap=async blob=>{
  const {data,info}=await sharp(Buffer.from(await blob.arrayBuffer()),{limitInputPixels:8192*8192})
    .ensureAlpha().raw().toBuffer({resolveWithObject:true});
  return {data,width:info.width,height:info.height,close(){}};
};
const keys=(...rows)=>rows.map(([time,value])=>({time,value}));
const timeline={version:1,duration:4,fps:30,clips:[],tracks:{
  body:keys([0,{motion:'greet'}]),
  hands:keys([0,{}],[2,{bones:{RightHandIndex2:[.25,0,0]}}],[4,{}]),
  face:keys([0,{expression:'smile',intensity:.75}],[1.5,{expression:'happy',intensity:.8}],
    [3.6,{expression:'smile',intensity:.75}]),
  speech:keys([0,{}],[.6,{faceControls:{jawOpen:.23}}],[1,{faceControls:{mouthPucker:.34}}],
    [1.7,{faceControls:{jawOpen:.32}}],[2.2,{}]),
  gaze:keys([0,{gaze:[-.12,0]}],[1,{gaze:[.14,.04]}],[3,{gaze:[0,0]}]),
  wardrobe:keys([0,{wardrobe:{cap:true}}],[2,{wardrobe:{cap:false}}],[3.8,{wardrobe:{cap:true}}])
}};
const state=normalizeState({quality:'medium',duration:4,motion:'greet',expression:'smile',intensity:.75,timeline});
const actor=await loadCharacter({manifest,state});
const zip=await exportReleaseZIP(actor,{version:'1.1.0'});
actor.dispose();closeLocalCatalog(manifest);
// No credential fields, external locators or embedded URI payloads in the
// generated sample's metadata (including the pristine ALD1 source header).
// This regression guard for known generated content is not a signature.
for(const [name,body] of unzipStored(zip)){
  const text=name.endsWith('.glb')?read(body).text:new TextDecoder().decode(
    name==='source.delta'?new Uint8Array(body,12,new DataView(body).getUint32(4,true)):body);
  const privateMarker=/(?:https?:\/\/|["']uri["']\s*:|login|cookie|authorization|access[_-]?token|api[_-]?key|password|sessionid|bearer|[?&]sig=|data:[^;]+;base64,)/i;
  assert.ok(!privateMarker.test(text),'Check generated metadata before release: '+name);
}
const receipt=await inspectReleaseZIP(zip), player=await loadCharacterPackage(zip,{expectedSha256:receipt.sha256});
assert.equal(await sha256(player.actor.getSourceBytes()),RELEASE.medium);
assert.deepEqual(player.actor.getState(),state);
assert.equal(player.actor.bones.size,65);
assert.deepEqual(Object.keys(state.timeline.tracks),Object.keys(timeline.tracks));
player.seek(.3);
assert.equal(player.actor.model.getObjectByName('Alan_V113_SweptLocks').visible,false);
player.seek(2.6);
assert.equal(player.actor.model.getObjectByName('Alan_V113_SweptLocks').visible,true);
player.dispose();
await mkdir(output,{mode:0o700});
const write=(name,content)=>writeFile(join(output,name),content,{flag:'wx',mode:0o600});
await write('Alan-1.1.0.zip',new Uint8Array(zip));
await write('release.json',JSON.stringify(receipt.manifest)+'\n');
const report={archive:'Alan-1.1.0.zip',sha256:receipt.sha256,bytes:zip.byteLength,
  tracks:Object.keys(state.timeline.tracks),files:receipt.manifest.files};
await write('receipt.json',JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify(report));
