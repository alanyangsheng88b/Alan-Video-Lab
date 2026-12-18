// Owner-side case-D package generation & Node shape/skeleton check.
// Private bytes must reside outside the checkout; no network calls.
import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir,realpath} from 'node:fs/promises';
import {resolve,join,relative} from 'node:path';
import sharp from 'sharp';
import {createManifest} from '../../packages/alan-character-assets/stage.mjs';
import {RELEASE,openLocalCatalog,closeLocalCatalog,sha256} from '../../packages/alan-character-assets/index.mjs';
import {loadCharacter} from '../../packages/alan-character-runtime/index.mjs';
import {createCommandEngine,normalizeScene} from '../../packages/alan-character-command/index.mjs';
import {PROMPTS,planPerformance} from '../../packages/alan-character-director/index.mjs';
import {inspectReleaseZIP,exportReleaseZIP,loadCharacterPackage} from '../../packages/alan-character-export/index.mjs';

const [input,out]=process.argv.slice(2);
assert.ok(input&&out&&relative(process.cwd(),resolve(out)).startsWith('..'),'Use a separate private output directory');
const from=await realpath(input),raw=Object.fromEntries(await Promise.all(Object.keys(RELEASE).map(async quality=>[quality,await readFile(join(from,quality+'.glb'))])));
const bytes=Buffer.from(JSON.stringify(await createManifest(raw))+'\n');
const catalog=await openLocalCatalog(bytes,'medium',raw.medium);
const old=globalThis.fetch;
globalThis.fetch=(uri,opts)=>{assert.match(String(uri.url||uri.href||uri),/^blob:/,'No network during offline case release');return old(uri,opts)};
globalThis.self=globalThis;
globalThis.createImageBitmap=async blob=>{
 const {data,info}=await sharp(Buffer.from(await blob.arrayBuffer()),{limitInputPixels:8192*8192}).ensureAlpha().raw().toBuffer({resolveWithObject:true});
 return {data,width:info.width,height:info.height,close(){}};
};
let actor,player;
try{
 actor=await loadCharacter({manifest:catalog,state:{quality:'medium',duration:10,pose:'attention'}});
 const engine=createCommandEngine(actor.getState(),{scene:normalizeScene({objects:{},events:[]})});
 const before=engine.snapshot();
 const plan=planPerformance(PROMPTS.D,{state:before.state,scene:before.scene,locks:before.locks,version:before.version,rig:actor.getRig()});
 const proposal=engine.preview(plan.commands,{source:'ai',expectedVersion:before.version});
 assert.equal(engine.snapshot().version,before.version,'Dry run must not mutate original');
 engine.commit(proposal);
 const after=engine.snapshot();
 assert.notEqual(after.version,before.version);
 await actor.restoreState(after.state);
 assert.equal(actor.getState().duration,10);
 assert.equal(actor.bones.size,65);
 const sceneData=after.scene;
 assert.ok(Object.keys(sceneData.objects).length>0);
 const zip=await exportReleaseZIP(actor,{version:'1.2.0',sceneData});
 const receipt=await inspectReleaseZIP(zip);
 player=await loadCharacterPackage(zip,{expectedSha256:receipt.sha256});
 assert.equal(player.actor.bones.size,65);
 assert.equal(await sha256(player.actor.getSourceBytes()),RELEASE.medium);
 assert.ok(Object.keys(player.manifest.sceneData?.objects??{}).length>0,'Portable archive must restore interaction fixtures');
 for(const t of [0,1.8,3.2,5,7.4,9.5]) player.seek(t);
 const root=resolve(out);
 await mkdir(root,{mode:0o700});
 const write=(f,x)=>writeFile(join(root,f),x,{mode:0o600,flag:'wx'});
 await write('Alan-1.2.0.zip',new Uint8Array(zip));
 await write('character.glb',new Uint8Array(receipt.character));
 await write('motion.glb',new Uint8Array(receipt.motion));
 await write('release.json',JSON.stringify(receipt.manifest,null,2)+'\n');
 const report={version:'1.2.0',archive:'Alan-1.2.0.zip',sha256:receipt.sha256,bytes:zip.byteLength,objects:Object.keys(sceneData.objects).length,events:sceneData.events.length,source:plan.source,frames:receipt.manifest.clip.frames,files:receipt.manifest.files};
 await write('receipt.json',JSON.stringify(report,null,2)+'\n');
 console.log(JSON.stringify(report));
}finally{player?.dispose();actor?.dispose();closeLocalCatalog(catalog);globalThis.fetch=old;}
