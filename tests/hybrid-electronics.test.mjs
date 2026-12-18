import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import * as T from 'three';
import {buildScultaScene} from '../src/sculta-scene.mjs';
import {evaluateObjects} from '../src/scene-ir.mjs';
import {createElectronicDetails} from '../src/hybrid-electronics.mjs';

async function fixture(name='mosfet'){
 const data=JSON.parse(await readFile(new URL('../public/sculta-examples/'+name+'.json',import.meta.url)));
 const ir=await buildScultaScene(data),meshes=new Map(),root=new T.Group();
 for(const o of ir.objects){
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(o.geometry.positions,3));
  geometry.setIndex(o.geometry.indices);
  const mesh=new T.Mesh(geometry,new T.MeshStandardMaterial({color:o.color}));
  meshes.set(o.id,mesh);root.add(mesh);
 }
 function pose(t){
  for(const [id,value] of evaluateObjects(ir,t)){
   const m=meshes.get(id);
   m.position.fromArray(value.position);m.rotation.fromArray(value.rotation);m.scale.fromArray(value.scale);
  }
  root.updateMatrixWorld(true);
 }
 pose(0);return {ir,meshes,pose,root};
}
test('display-only TO-220 detail stays independent from the six authoritative mesh records',async()=>{
 const {ir,meshes}=await fixture();
 const before=JSON.stringify(ir),geometry=[...meshes.values()].map(m=>m.geometry);
 const layer=createElectronicDetails({ir,meshes,mobile:false});
 layer.update();
 assert.equal(layer.stats.parts.length,6);
 assert.equal(layer.stats.visibleWires,4);
 assert.deepEqual([...meshes.values()].map(m=>m.geometry),geometry);
 assert.equal(JSON.stringify(ir),before);
 layer.dispose();
 assert.ok([...meshes.values()].every(m=>!m.children.length));
});

function ringCenter(mesh,start,sides){
 const a=mesh.geometry.attributes.position,c=new T.Vector3();
 for(let i=0;i<sides;i++)c.add(new T.Vector3().fromBufferAttribute(a,i+start));
 return mesh.localToWorld(c.multiplyScalar(1/sides));
}

for(const [name,mobile] of [['mosfet',false],['mosfet-long',true]]){
 test(name+': bond endpoints stay on die and moving pin lands through nonsequential seeks',async()=>{
  const {ir,meshes,pose,root}=await fixture(name);
  const layer=createElectronicDetails({ir,meshes,mobile});
  const die=root.getObjectByName('hybrid:die'),wires=die.children.filter(x=>x.name.startsWith('bond:'));
  const buffers=wires.map(x=>x.geometry.attributes.position),sides=mobile?5:8;
  const p=ir.cad.sculta.parameters,landing=p.leadLength/2+Math.min(1.64,p.bodyHeight/2-2.02)*.66;
  assert.deepEqual(wires.map(x=>x.userData.terminalId),['gate','source','source','source']);
  assert.ok(layer.stats.triangles<=(mobile?1500:3000));
  const first=[[-1.13,-.8],[-.31,.54],[.38,.14],[1.07,-.26]];
  let baseline;
  root.rotation.set(.07,.34,.05);root.position.set(.2,.5,-.8);
  for(const t of [0,3.8,6.37,8,12,6.37,0]){
   pose(t);
   if(t===6.37)meshes.get('source').rotation.z+=.11;
   layer.update();
   assert.equal(layer.stats.visibleWires,4);assert.equal(layer.stats.draws,10);
   for(const [i,m] of wires.entries()){
    assert.equal(m.userData.cadPartId,'die');assert.equal(m.userData.teachingOnly,true);
    const terminal=root.getObjectByName('hybrid:'+m.userData.terminalId);
    const start=die.localToWorld(new T.Vector3(...first[i],.305));
    const end=terminal.localToWorld(new T.Vector3([-.08,-.44,0,.44][i],landing,.294));
    const a=m.geometry.attributes.position;
    assert.equal(a,buffers[i]);assert.ok(a.array.every(Number.isFinite));
    assert.ok(ringCenter(m,0,sides).distanceTo(start)<2e-6);
    assert.ok(ringCenter(m,a.count-sides,sides).distanceTo(end)<2e-6);
   }
   const versions=buffers.map(x=>x.version);
   layer.update();
   assert.deepEqual(buffers.map(x=>x.version),versions,'stationary frame should not re-upload wire geometry');
   if(!baseline)baseline=buffers.map(x=>x.array.slice());
   else if(t===0)assert.deepEqual(buffers.map(x=>x.array),baseline);
  }
  layer.dispose();
 });
}

test('part visibility, clipping and diagnostic toggles affect only teaching overlays; disposal is idempotent',async()=>{
 const {ir,meshes,root}=await fixture(),layer=createElectronicDetails({ir,meshes});
 const planes=[new T.Plane(new T.Vector3(1,0,0),0)];
 meshes.get('body').material.clippingPlanes=planes;
 layer.update();const first=layer.stats;
 const mark=root.getObjectByName('epoxy:laser-mark');
 assert.equal(mark.material.clippingPlanes,planes);
 const owned=[],original=[...meshes.values()];
 root.traverse(x=>{if(x.isMesh&&x.userData.teachingOnly)owned.push(x)});
 assert.equal(owned.length,10);
 const released=new Map();
 for(const obj of [...owned,...original])for(const resource of [obj.material,obj.geometry])
  resource.addEventListener('dispose',()=>released.set(resource,(released.get(resource)??0)+1));
 meshes.get('source').visible=false;layer.update();
 assert.equal(layer.stats.visibleWires,1);
 meshes.get('die').material.opacity=0;layer.update();assert.equal(layer.stats.visibleWires,0);
 layer.update(false);
 assert.equal(layer.stats.draws,0);assert.equal(layer.stats.active,false);
 assert.ok(original.every(m=>m.children.every(c=>!c.visible)));
 meshes.get('source').visible=true;meshes.get('die').material.opacity=1;
 layer.update();assert.equal(layer.stats.visibleWires,4);
 layer.dispose();layer.dispose();layer.update();
 assert.equal(first.active,true);assert.equal(layer.stats.active,false);
 assert.equal(released.size,20);
 for(const obj of owned)for(const resource of [obj.material,obj.geometry])assert.equal(released.get(resource),1);
 assert.ok(original.every(m=>!m.children.length));
});

test('never pretend a custom board, altered envelope, or unsupported template has TO-220 internals',async()=>{
 for(const kind of ['flange','altered','other','out-of-range']){
  const {ir,meshes}=await fixture(kind==='flange'?'flange':'mosfet');
  if(kind==='altered')ir.objects.find(o=>o.id==='die').geometry.positions[0]+=2;
  if(kind==='other')ir.cad.classification='other';
  if(kind==='out-of-range')ir.cad.sculta.parameters.leadPitch=.1;
  const layer=createElectronicDetails({ir,meshes});layer.update();
  assert.equal(layer.stats.active,false);
  assert.ok([...meshes.values()].every(m=>!m.children.length));
  layer.dispose();
 }
});
