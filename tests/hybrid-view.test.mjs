import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as T from 'three';
import {buildScultaScene,createScultaSceneAdapter} from '../src/sculta-scene.mjs';
import {validateScene} from '../src/scene-ir.mjs';
import {createHybridView} from '../src/hybrid-view.mjs';

const fixture=(id='mosfet')=>JSON.parse(readFileSync(new URL('../public/sculta-examples/'+id+'.json',import.meta.url)));
const ids=['body','tab','die','gate','drain','source'];
const views=['engineering','cinematic','hybrid'];

function rig(ir){
 const meshes=new Map();
 for(const o of ir.objects){
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(o.geometry.positions,3));
  g.setIndex(o.geometry.indices);g.computeVertexNormals();
  const mesh=new T.Mesh(g,new T.MeshStandardMaterial({color:o.color}));
  mesh.position.fromArray(o.position);mesh.updateMatrixWorld(true);
  meshes.set(o.id,mesh);
 }
 return meshes;
}

test('Sculta view is opt-in, serializable and independent from the camera and source record',async()=>{
 const bundle=fixture(),old=await buildScultaScene(bundle);
 assert.ok(!Object.hasOwn(old.cad.sculta,'view'));
 for(const view of views){
  const ir=await buildScultaScene(bundle,{view});
  assert.deepEqual(validateScene(ir),ir);
  // JSON serializes the imported GLB's signed-zero normals as ordinary zero.
  assert.equal(JSON.stringify(validateScene(JSON.parse(JSON.stringify(ir)))),JSON.stringify(ir));
  assert.equal(ir.cad.sculta.view,view);
  delete ir.cad.sculta.view;
  assert.deepEqual(ir,old);
 }
 for(const view of ['bad',null,[],false,'toString']){
  await assert.rejects(buildScultaScene(bundle,{view}),/视图/);
  const ir=structuredClone(old);ir.cad.sculta.view=view;
  assert.throws(()=>validateScene(ir),/视图/);
 }
 assert.equal(createHybridView({ir:{},meshes:new Map()}),null);
});

test('genuine three-view child meshes follow the same six parts, preserve the mounting bore, clipping, diagnostics and disposal',async()=>{
 for(const view of views)for(const mobile of [true,false]){
  const ir=await buildScultaScene(fixture(),{view}),before=structuredClone(ir);
  const meshes=rig(ir),tab=meshes.get('tab'),mm=ir.cad.mmPerUnit;
  const original=tab.geometry;
  const layer=createHybridView({ir,meshes,mobile});
  layer.update(true);
  assert.deepEqual(layer.stats.ids,ids);
  assert.deepEqual(layer.stats.silhouettes,view==='cinematic'?ids:[]);
  assert.deepEqual(layer.stats.lines,view==='hybrid'?ids:[]);
  if(view==='engineering')assert.equal(layer.stats.details,null);
  else {assert.equal(layer.stats.details.wireCount,4);assert.equal(layer.stats.details.visibleWires,4)}
  // Cast onto the *original* tab even while the film shell is drawn.
  const centerY=(ir.cad.sculta.parameters.bodyHeight/2+3-ir.cad.sculta.centersMm[1][1])/mm;
  function ray(mesh,x){
   mesh.updateWorldMatrix(true,false);
   const origin=new T.Vector3(x/mm,centerY,1).applyMatrix4(mesh.matrixWorld);
   return new T.Raycaster(origin,new T.Vector3(0,0,-1)).intersectObject(mesh,false);
  }
  assert.equal(ray(tab,0).length,0);assert.ok(ray(tab,2.3).length);
  if(view==='cinematic'){
   const proxy=tab.getObjectByName('cinematic:tab');
   assert.equal(tab.material.visible,false);assert.equal(proxy.userData.cadPartId,'tab');
   assert.notEqual(proxy.geometry,original);
   // A separate pickable test copy proves the film surface has a real hole.
   const visual=new T.Mesh(proxy.geometry,proxy.material);
   assert.equal(ray(visual,0).length,0);assert.ok(ray(visual,2.3).length);
   tab.position.x+=.4;tab.material.opacity=.28;tab.material.transparent=true;
   layer.update(true,.54);
   assert.equal(proxy.material.opacity,.28);
   assert.equal(proxy.getWorldPosition(new T.Vector3()).x,tab.position.x);
   assert.equal(meshes.get('body').material.visible,true,'section stays on original CAD shell');
   assert.equal(meshes.get('body').getObjectByName('cinematic:body').visible,false);
   layer.update(false);assert.equal(proxy.visible,false);
   assert.equal(tab.material.visible,true);
   assert.equal(layer.stats.details.visibleWires,0);
   layer.update(true);
  }
  layer.dispose();
  for(const m of meshes.values()){
   assert.equal(m.material.visible,true);assert.equal(m.children.length,0);
   m.material.dispose();m.geometry.dispose();
  }
  assert.equal(tab.geometry,original);assert.deepEqual(ir,before);
 }
});

test('review and native display changes keep scope, revision, measurements, source hashes, geometry and tracks',async()=>{
 const bundle=fixture(),ir=await buildScultaScene(bundle),anchor={object:'tab',triangle:1,weights:[1,0,0]};
 ir.cad.measurements=[{a:anchor,b:{...anchor,weights:[0,1,0]}}];
 const clip={id:'selected',track:1,kind:'scene',scene:'generated',ir};
 const state={revision:1,clips:[clip],selected:clip.id,aspect:16/9,notes:[]};
 const history=[];
 const api=createScultaSceneAdapter({read:()=>state,replace:(c,next)=>{
  assert.equal(c,clip);history.push(c.ir);c.ir=next;state.revision++;
 },render:scene=>scene});
 const initial=api.target();
 assert.equal(initial.view,'engineering');
 const before=structuredClone(ir);
 for(const view of views){
  const scene=await api.preview(bundle,{view});
  assert.equal(scene.cad.sculta.view,view);
 }
 assert.ok(!Object.hasOwn((await api.preview(bundle)).cad.sculta,'view'));
 await assert.rejects(api.propose(bundle,{...initial,view:'hybrid',objectId:'die'}),/作用于整个片段/);
 const change=await api.propose(bundle,{...initial,view:'hybrid'});
 assert.match(change.summary,/工程 → 融合/);assert.deepEqual(clip.ir,before);
 api.reject(change.id);assert.deepEqual(clip.ir,before);
 const pending=await api.propose(bundle,{...initial,view:'hybrid'});
 api.accept(pending.id);assert.equal(history.length,1);
 assert.equal(api.target().view,'hybrid');
 assert.throws(()=>api.setView('cinematic',initial),/已变化/);
 assert.throws(()=>api.setView('bad',api.target()),/视图/);
 assert.throws(()=>api.setView('cinematic',{...api.target(),objectId:'tab'}),/整个片段/);
 const current=api.target();
 state.disabled=true;assert.throws(()=>api.setView('cinematic',current),/已变化/);
 state.disabled=false;
 const proposal=await api.propose(fixture('mosfet-long'),current);
 api.setView('cinematic',current);assert.throws(()=>api.accept(proposal.id));
 assert.equal(api.target().view,'cinematic');
 const changed=structuredClone(clip.ir);delete changed.cad.sculta.view;
 assert.deepEqual(changed,before);
 const next=await api.propose(fixture('mosfet-long'),api.target());
 api.accept(next.id);assert.equal(api.target().view,'cinematic');
 assert.equal(api.target().parameters.leadLength,18);
 assert.deepEqual(clip.ir.cad.measurements,before.cad.measurements);
 assert.deepEqual(history[0],before);
});

test('catalog plates and lathed profiles get procedural silhouettes; custom CSG falls back instead of filling its cuts',async()=>{
 for(const name of ['recipe','flange','pcb','igbt','capacitor']){
  const ir=await buildScultaScene(fixture(name),{view:'cinematic'});
  const meshes=rig(ir),layer=createHybridView({ir,meshes});
  layer.update(true);
  const stats=layer.stats;
  assert.ok(stats.silhouettes.length);
  if(name==='recipe'){
   assert.deepEqual(stats.silhouettes,['bushing']);assert.deepEqual(stats.lines,['plate']);
   assert.equal(meshes.get('plate').material.visible,true);
  }
  for(const [id,parent] of meshes){
   const child=parent.getObjectByName('cinematic:'+id);
   for(const attribute of Object.values(child.geometry.attributes))assert.ok(attribute.array.every(Number.isFinite));
  }
  layer.dispose();
  for(const m of meshes.values()){m.material.dispose();m.geometry.dispose()}
 }
});
