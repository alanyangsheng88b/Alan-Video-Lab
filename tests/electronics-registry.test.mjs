import test from 'node:test';
import assert from 'node:assert/strict';
import {validateScene} from '../src/scene-ir.mjs';
import {electronicsCatalog,createElectronicsScene,resolveElectronics} from '../src/electronics-assets.mjs';
import {partTree} from '../src/electronics-registry.mjs';
import {resolvePinnedElectronics} from '../src/electronics-assets.mjs';
const pins=['4fa0519ba35d887c6d2ed24bfa5c9cc7d437f95742c206cdbf34fee81d99e5d9','1994fcea39f5b84cc41407c51243569caebc8bc06dfb970dc1006ea9ee631521'];
const manifest={schema:'electronics-asset-catalog/v1',assets:electronicsCatalog.map((e,i)=>({id:e.id,version:'1.1-runtime.1',model:{sha256:pins[i],path:'/electronics/'+e.stem+'/model.glb',bytes:[1770004,2016284][i]},thumbnail:{path:'/electronics/'+e.stem+'/assembled.webp'}}))};

test('both archival exact references with published hashes survive reopening and resolve independently',()=>{
 for(const entry of electronicsCatalog){
  const old=validateScene(createElectronicsScene(entry,resolveElectronics(manifest,entry)));
  old.objects[0].rotation=[.2,.3,.4];
  const reopened=validateScene(JSON.parse(JSON.stringify(old)));
  assert.deepEqual(reopened,old);
  const found=resolvePinnedElectronics({...manifest,assets:manifest.assets.slice().reverse()},reopened.electronics);
  assert.equal(found.path,'/electronics/'+entry.stem+'/model.glb');
  assert.equal(found.sha256,reopened.electronics.sha256);
  assert.throws(()=>resolvePinnedElectronics({...manifest,assets:manifest.assets.filter(a=>a.id!==entry.id)},reopened.electronics));
  assert.throws(()=>resolvePinnedElectronics(manifest,{...reopened.electronics,sha256:'0'.repeat(64)}),/锁定/);
  assert.throws(()=>resolvePinnedElectronics({...manifest,assets:[...manifest.assets,manifest.assets.find(a=>a.id===entry.id)]},reopened.electronics),/重复/);
 }
});

test('shared explicit part tree joins nested parts, ports and knowledge by ID without mutating source',()=>{
 const asset={parts:[{id:'board',parentId:null},{id:'vrm',parentId:'board'},{id:'capacitor',parentId:'vrm'}],ports:[{id:'p1',partId:'capacitor'}],knowledge:[{id:'why',subjectPartId:'capacitor'}]};
 const copy=structuredClone(asset);
 const view=partTree(asset);
 assert.deepEqual(view.roots,['board']);assert.deepEqual(view.get('vrm').children,['capacitor']);
 assert.deepEqual(view.get('capacitor').ports,asset.ports);
 assert.deepEqual(view.get('capacitor').knowledge,asset.knowledge);
 view.get('capacitor').ports[0].id='preview-only';assert.deepEqual(asset,copy);
});

test('invalid parent, cycles, duplicate IDs and orphan electrical data fail rather than disappearing',()=>{
 const one={id:'one',parentId:null};
 for(const asset of [
  {parts:[one,{...one}]},
  {parts:[{...one,parentId:'missing'}]},
  {parts:[{...one,parentId:'two'},{id:'two',parentId:'one'}]},
  {parts:[one],ports:[{id:'t',partId:'wrong'}]},
  {parts:[one],knowledge:[{id:'d',subjectPartId:'missing'}]},
 ])assert.throws(()=>partTree(asset),/部件|端口|知识/);
});

test('native TO-220 roles keep IDs, separate teaching knowledge from signed-off manufacturing data',async()=>{
 const {mosfetParts}=await import('../src/sculta-mosfet.mjs');
 const {nativeMosfetPartTree}=await import('../src/electronics-registry.mjs');
 const params={bodyWidth:10,bodyHeight:9,bodyDepth:4.4,leadLength:13,leadPitch:2.54,holeDiameter:3};
 const parts=mosfetParts(params),index=nativeMosfetPartTree(parts);
 assert.deepEqual(index.roots,parts.map(p=>p.id));
 assert.equal(index.get('die').knowledge[0].evidence,'teaching');
 assert.equal(index.get('drain').ports[0].number,null);
 const renamed=parts.map(p=>p.id==='gate'?{...p,name:'自定义'}:p);
 assert.equal(nativeMosfetPartTree(renamed).get('gate').part.names.zh,'栅极');
 assert.equal(nativeMosfetPartTree(renamed).get('gate').ports[0].direction,'in');
});
