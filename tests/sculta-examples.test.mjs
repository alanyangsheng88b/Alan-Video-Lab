import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import initOcct from 'occt-import-js';
import {importCAD} from '../src/cad-import.js';
import {compileScultaRequest} from '../src/sculta-model.mjs';

const samples=[
  ['mosfet', 'mosfet', {}, [10,28,4]],
  ['mosfet-long', 'mosfet', {leadLength:18}, [10,33,4]],
  ['flange', 'flange', {}, [40,4,20], {plate:5}],
  ['gan', 'gan', {}, [8.65,6,1.9]],
  ['igbt', 'igbt', {}, [44,21,11], {base:2}],
  ['diode', 'diode', {}, [23,4.36,4.36], {band:1}],
  ['resistor', 'resistor', {}, [8.2,3.2,1.3]],
  ['capacitor', 'capacitor', {}, [9,25.84,9]],
  ['inductor', 'inductor', {}, [17.7,16,6.4], {body:1,turn1:1,turn2:1,turn3:1}],
  ['ic', 'ic', {}, [9.5,6,1.8]],
  ['pcb', 'pcb', {}, [40,26,2.1], {body:4}],
  ['connector', 'connector', {}, [10.16,13,4.2], {body:4}]
];

function genus({positions,indices}) {
  // Weld the material/normal splits in the imported triangle soup for topology only.
  const keyMap=new Map(),ids=[];
  for(let i=0;i<positions.length;i+=3){
    const key=positions.slice(i,i+3).join(',');
    if(!keyMap.has(key))keyMap.set(key,keyMap.size);
    ids.push(keyMap.get(key));
  }
  const edges=new Map();
  for(let i=0;i<indices.length;i+=3)for(let j=0;j<3;j++){
    const a=ids[indices[i+j]],b=ids[indices[i+(j+1)%3]];
    assert.notEqual(a,b);
    const key=Math.min(a,b)+':'+Math.max(a,b);
    edges.set(key,(edges.get(key)??0)+1);
  }
  assert.ok([...edges.values()].every(n=>n===2),'unpaired or multiply shared edges');
  return 1-(keyMap.size-edges.size+indices.length/3)/2;
}

function checkSize(actual,expected,tolerance=.001) {
  assert.equal(actual.length,3);
  actual.forEach((v,i)=>assert.ok(Math.abs(v-expected[i])<tolerance, v+' != '+expected[i]));
}

test('hosted CAD examples: regenerated metadata, hashes, GLB topology and real STEP reimport',async()=>{
  const occt=await initOcct();
  for(const [id,template,parameters,dimensions,holesByPart={}] of samples){
    const raw=readFileSync(new URL('../public/sculta-examples/'+id+'.json',import.meta.url));
    assert.ok(raw.length < 500000);
    const result=JSON.parse(raw);
    const {model,source}=compileScultaRequest({template,parameters});
    assert.equal(result.version,1);
    assert.equal(result.engine,'sculta-3d@0.4.6');
    assert.deepEqual(result.model,model);
    assert.equal(result.source,source);
    const bytes={};
    assert.deepEqual(Object.keys(result.files).sort(),['glb','png','step','stl','svg']);
    for(const [kind,f] of Object.entries(result.files)){
      bytes[kind]=Buffer.from(f.base64,'base64');
      assert.equal(bytes[kind].length,f.bytes);
      assert.equal(createHash('sha256').update(bytes[kind]).digest('hex'),f.sha256);
    }

    // Read GLB through the unmodified editor importer, including baked node transforms.
    const {glb}=bytes;
    const scene=await importCAD(glb.buffer.slice(glb.byteOffset,glb.byteOffset+glb.byteLength),id+'.glb');
    checkSize(scene.cad.dimensionsMm,dimensions);
    const names=model.parts.map(p=>p.id).sort();
    assert.deepEqual(scene.objects.map(m=>m.name).sort(),names);
    for(const obj of scene.objects){
      const holes=holesByPart[obj.name]??(obj.name==='tab'?1:0);
      assert.equal(genus(obj.geometry),holes,id+'/'+obj.name);
    }

    // STEP/STL keep native Z-up millimetre coordinates, unlike the Y-up GLB.
    const step=occt.ReadStepFile(new Uint8Array(bytes.step),{linearUnit:'millimeter'});
    assert.equal(step.success,true);
    assert.equal(step.meshes.length,names.length);
    if(template!=='flange')assert.deepEqual(step.meshes.map(m=>m.name).sort(),names);
    const axes=[[],[],[]];
    for(const mesh of step.meshes)mesh.attributes.position.array.forEach((v,i)=>axes[i%3].push(v));
    const [x,y,z]=dimensions;
    // OCCT tessellates the diode cylinder between extremal azimuths;
    // allow 10 µm only there, not for the GLB or the analytic STEP source.
    checkSize(axes.map(a=>Math.max(...a)-Math.min(...a)),[x,z,y],template==='diode'?.01:.001);
    const triCount=scene.objects.reduce((sum,m)=>sum+m.geometry.indices.length/3,0);
    assert.equal(bytes.stl.readUInt32LE(80),triCount);
    assert.equal(bytes.stl.length,84+triCount*50);
    assert.equal(bytes.png.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
    assert.match(bytes.svg.toString('utf8'),/^<svg\s/);
  }
});
