import test from 'node:test';
import assert from 'node:assert/strict';
import {VARIANT_ASSETS,sampleVariantClip,variantCatalogPath,variantCatalogSchema,variantDeclaration,inspectVariantGLTF} from '../src/electronics-variants.mjs';
import {validateElectronics,createElectronicsScene,findImportedVariantAssets,importedVariantCatalogProblem} from '../src/electronics-assets.mjs';
import {validateScene} from '../src/scene-ir.mjs';
import {appendElectronicsSpecimen} from '../src/electronics-compose.mjs';
const [to,mlcc,res]=VARIANT_ASSETS;
const make=(a,variant,motion)=>createElectronicsScene({id:a.id,title:a.label,background:'#101726'},{version:a.version,sha256:a.variants[variant].model.sha256,variant,declaration:variantDeclaration(a.id,a.version,variant)},motion,6);
test('part variants and semantic modes persist through the original single and multiple scene formats',()=>{
 const a=make(to,'package','reveal'), b=make(mlcc,'charge','charge');
 assert.equal(validateScene(JSON.parse(JSON.stringify(b))).electronics.variant,'charge');
 const x=appendElectronicsSpecimen(a,b,{start:0});
 assert.deepEqual(x.electronicsInstances.map(o=>[o.variant,o.motion]),[['package','reveal'],['charge','charge']]);
 assert.equal(make(res,'exposed','still').electronics.variant,'exposed');
 assert.equal(sampleVariantClip(b.electronics,3,6),3);
 assert.match(b.review[0],/精细外观与原网页拆装演示/); // preserve existing supplemental project review wording in this scoped fix
 assert.throws(()=>validateElectronics({...b.electronics,variant:'section'}));
 assert.throws(()=>validateElectronics({...b.electronics,motion:'disassemble'}));
});

test('thick-film 0603 stays pinned and offers only rendered capabilities',()=>{
 const thick=VARIANT_ASSETS.find(a=>a.id==='electronics.resistor.thick-film.0603.rk73-example');
 assert.deepEqual(thick.visualBoundsMm,[1.6,.8,.4545]);
 const s=make(thick,'exterior','turn');
 assert.equal(validateScene(JSON.parse(JSON.stringify(s))).electronics.sha256,thick.variants.exterior.model.sha256);
 assert.equal(sampleVariantClip(s.electronics,3,6),null);
 assert.deepEqual(thick.variants.exterior.modes,['still','turn']);
 assert.equal(validateScene(JSON.parse(JSON.stringify(s))).review[0],thick.note);
 assert.doesNotMatch(s.review[0],/拆装演示|数值仿真/);
 assert.throws(()=>validateElectronics({...s.electronics,motion:'disassemble'}));
 assert.throws(()=>validateElectronics({...s.electronics,sha256:res.variants.exterior.model.sha256}));
});

test('supplement catalog checks expected registry assets, not a magic count or response length',()=>{
 const root=variantCatalogPath.replace('/manifest.json','/');
 const manifest={schema:variantCatalogSchema,assets:VARIANT_ASSETS.map(a=>{
  const id=a.defaultVariant, v=a.variants[id],path=root+a.stem+'/'+id;
  return {id:a.id,version:a.version,visibility:'owner-only',status:'verified',variants:{[id]:{
    model:{path:path+'.glb',sha256:v.model.sha256,bytes:v.model.bytes},
    thumbnail:{path:path+'.png',sha256:v.thumb.sha256,bytes:v.thumb.bytes},
    label:v.label,parts:[]
  }}};
 })};
 const review=()=>findImportedVariantAssets(manifest);
 assert.equal(importedVariantCatalogProblem(review()),'');
 assert.equal(manifest.assets.length,6);
 const expectedCount=VARIANT_ASSETS.length;
 for(const id of VARIANT_ASSETS.slice(3).map(x=>x.id)){
  const at=manifest.assets.findIndex(x=>x.id===id);
  const [added]=manifest.assets.splice(at,1);
  assert.equal(review().length,expectedCount-1);
  assert.match(importedVariantCatalogProblem(review()),/未通过版本校验/);
  manifest.assets.splice(at,0,added);
  const row=Object.values(added.variants)[0],sha=row.model.sha256;
  row.model.sha256='0'.repeat(64);
  assert.equal(manifest.assets.length,expectedCount);
  assert.equal(review().length,expectedCount-1);
  assert.match(importedVariantCatalogProblem(review()),/未通过版本校验/);
  row.model.sha256=sha;
  manifest.assets.push(added);
  assert.equal(review().length,expectedCount-1);
  assert.match(importedVariantCatalogProblem(review()),/未通过版本校验/);
  manifest.assets.pop();
 }
 assert.equal(importedVariantCatalogProblem(review()),'');
});

test('trench teaching conduction is a separate pinned motion, not a package reveal or charge mode',()=>{
 const trench=VARIANT_ASSETS.find(a=>a.id==='electronics.mosfet.si.trench.n-channel.example');
 assert.notEqual(trench.id,to.id);
 const s=validateScene(JSON.parse(JSON.stringify(make(trench,'section','conduction'))));
 assert.equal(s.electronics.sha256,trench.variants.section.model.sha256);
 assert.equal(s.review[0],trench.note);
 assert.deepEqual(trench.variants.section.modes,['still','turn','conduction']);
 assert.match(s.review[0],/非工艺比例、阈值或电流仿真/);
 assert.equal(sampleVariantClip(s.electronics,0,6),1/24);
 assert.equal(sampleVariantClip(s.electronics,6,6),115/24);
 assert.throws(()=>validateElectronics({...s.electronics,motion:'reveal'}));
 assert.throws(()=>validateElectronics({...s.electronics,motion:'charge'}));
 assert.throws(()=>validateElectronics({...s.electronics,sha256:to.variants.package.model.sha256}));
 assert.equal(new Set(trench.variants.section.clips[0].channels.map(c=>c.node)).size,4);
});


test('MKS2 two exact variant pins permit only still and turn; truthful review and fail-closed unapproved row',()=>{
 const film=VARIANT_ASSETS.find(a=>a.id==='electronics.capacitor.film.pet.metallized.wima-mks2-100nf250v-example');
 assert.deepEqual(film.nominalBodyMm,[7.2,4.5,9.5]);assert.equal(film.nominalPinPitchMm,5);
 const outer=make(film,'exterior','turn'),section=make(film,'section','still');assert.notEqual(outer.electronics.sha256,section.electronics.sha256);
 for(const [scene,variant] of [[outer,'exterior'],[section,'section']]){
  assert.deepEqual(film.variants[variant].modes,['still','turn']);assert.equal(sampleVariantClip(scene.electronics,3,6),null);
  assert.equal(validateScene(JSON.parse(JSON.stringify(scene))).review[0],film.note);assert.match(scene.review[0],/教学示意/);
  for(const motion of ['charge','reveal','conduction','disassemble','assemble','lesson'])assert.throws(()=>validateElectronics({...scene.electronics,motion}));
 }
 assert.throws(()=>validateElectronics({...outer.electronics,variant:'section'}));
 const d=film.variants.exterior,path=variantCatalogPath.replace('/manifest.json','/')+film.stem+'/exterior';
 const candidate={schema:variantCatalogSchema,assets:[{id:film.id,version:film.version,visibility:'owner-only',status:'review-candidate',variants:{exterior:{model:{path:path+'.glb',sha256:d.model.sha256,bytes:d.model.bytes},thumbnail:{path:path+'.png',sha256:d.thumb.sha256,bytes:d.thumb.bytes},parts:[]}}}]};
 assert.equal(findImportedVariantAssets(candidate).length,0);candidate.assets[0].status='verified';assert.equal(findImportedVariantAssets(candidate).length,1);
});

test('film GLB structure rejects extra scene floor and mismatched part names (synthetic contract only)',()=>{
 const film=VARIANT_ASSETS.find(a=>a.id==='electronics.capacitor.film.pet.metallized.wima-mks2-100nf250v-example');
 const ids=['housing','seal','terminal.a','terminal.b','marking'];const nodes=ids.map(id=>({name:'exterior.'+id,mesh:0,extras:{partId:id,label_zh:'部件',label_en:id}}));
 const pack=(ns,scenes)=>{const j=Buffer.from(JSON.stringify({nodes:ns,scenes,buffers:[{byteLength:4}]}));const padded=Buffer.concat([j,Buffer.alloc((4-j.length%4)%4,32)]);const b=Buffer.alloc(28+padded.length+4);b.writeUInt32LE(0x46546c67,0);b.writeUInt32LE(2,4);b.writeUInt32LE(b.length,8);b.writeUInt32LE(padded.length,12);b.writeUInt32LE(0x4e4f534a,16);padded.copy(b,20);b.writeUInt32LE(4,20+padded.length);b.writeUInt32LE(0x004e4942,24+padded.length);return b};
 const inspect=(ns,scenes)=>{const b=pack(ns,scenes),d=variantDeclaration(film.id,film.version,'exterior');return inspectVariantGLTF({...d,model:{...d.model,bytes:b.length}},b)};
 const scenes=[{nodes:[0,1,2,3,4]}];assert.deepEqual(inspect(nodes,scenes).parts.map(p=>p.id),ids);
 assert.throws(()=>inspect([...nodes,{name:'Studio shadow ground',mesh:0}],[...scenes,{nodes:[5]}]));assert.throws(()=>inspect(nodes.map((n,i)=>i===0?{...n,name:'wrong'}:n),scenes));
});
