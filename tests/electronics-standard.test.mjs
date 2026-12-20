import test from 'node:test';
import assert from 'node:assert/strict';
import * as assets from '../src/electronics-assets.mjs';
import {validateScene} from '../src/scene-ir.mjs';

const sha='21'.repeat(32);
const oldSha='34'.repeat(32);
const entry={id:'electronics.esp32-s3-devkitc-1-v1.1',version:'1.1-standard.1',stem:'esp32-s3-devkitc-1-v11'};
const path='/electronics/standard/'+entry.stem;
const part=(id,parentId=null)=>({id,selectionId:id,parentId,label:id,labelEn:id,explanation:'器件说明',evidence:'teaching'});
const record={id:entry.id,version:entry.version,visibility:'owner-only',status:'verified',runtimeUnit:'m',upAxis:'Y',
 model:{path:path+'/model.glb',sha256:sha,bytes:64},thumbnail:{path:path+'/assembled.webp',sha256:sha,bytes:64},
 capabilities:{animationClips:['explode'],circuitSimulation:false},parts:[part('board'),part('chip','board')]};
const canonical=(...rows)=>({schema:'electronics-asset-catalog/standard-v1',assets:rows});
const old=assets.electronicsCatalog[0];
const legacy={schema:'electronics-asset-catalog/v1',assets:[{id:old.id,version:assets.assemblyVersion,model:{path:'/electronics/'+old.stem+'/model.glb',sha256:oldSha,bytes:64},thumbnail:{path:'/electronics/'+old.stem+'/assembled.webp'}}]};
const pin=(id=entry.id,version=entry.version,hash=sha)=>({id,version,sha256:hash,motion:'lesson',anchor:'productAsset'});
test('standard ESP32 keeps its own SceneIR reference and does not replace either legacy pin',()=>{
 const canonicalEntry=assets.canonicalElectronicsEntry;
 assert.equal(canonicalEntry?.id,entry.id);
 const resolved=assets.resolvePinnedElectronics(canonical(record),pin());
 const scene=validateScene(assets.createElectronicsScene(canonicalEntry,resolved,'lesson'));
 assert.deepEqual(scene.electronics,pin());
 assert.equal(assets.resolvePinnedElectronics(legacy,pin(old.id,assets.assemblyVersion,oldSha)).sha256,oldSha);
 assert.throws(()=>assets.resolvePinnedElectronics(canonical(record),pin(old.id,assets.assemblyVersion,oldSha)));
 assert.throws(()=>assets.resolvePinnedElectronics(legacy,pin()));
 assert.throws(()=>assets.resolvePinnedElectronics(canonical(record),pin(entry.id,entry.version,oldSha)));
});
test('verified standard is the only searchable ESP32, missing standard preserves legacy availability',()=>{
 assert.deepEqual(assets.listDiscoverableElectronics(canonical(record),legacy).map(x=>x.entry.id),[entry.id]);
 assert.deepEqual(assets.listDiscoverableElectronics(canonical({ ...record,status:'candidate'}),legacy).map(x=>x.entry.id),[old.id]);
});
test('canonical resolver fails closed on an unverified record, wrong permissions, URL, duplicates or broken part tree',()=>{
 const resolve=(...rs)=>assets.resolvePinnedElectronics(canonical(...rs),pin());
 for(const row of [{...record,status:'candidate'},{...record,visibility:'public'},{...record,model:{...record.model,path:'https://example.net/a.glb'}},{...record,parts:[part('chip','missing')]},{...record,parts:[part('board','chip'),part('chip','board')]},{...record,parts:[part('board'),part('board')]}])assert.throws(()=>resolve(row));
 assert.throws(()=>resolve(record,record));
});
