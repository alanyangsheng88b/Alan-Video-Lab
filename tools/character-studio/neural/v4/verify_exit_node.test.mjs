import assert from 'node:assert/strict';
import {execFileSync, spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdtemp,readFile,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import * as T from 'three';
import sharp from 'sharp';

const here = url => fileURLToPath(new URL(url,import.meta.url));
const python = here('./exit_package.py');
const runner = here('./verify_exit_node.mjs');
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const pack = (...args) => JSON.parse(execFileSync('python3',['-I',python,'pack',...args],{encoding:'utf8'}));
const readback = (...args) => JSON.parse(execFileSync(process.execPath,[runner,...args],{encoding:'utf8'}));
const fails = (code,args,pattern) => {
  const result = spawnSync(code,args,{encoding:'utf8'});
  assert.notEqual(result.status,0,'expected failure');
  assert.match(result.stderr,pattern);
};

function pad(buf, byte=0) {
  return Buffer.concat([buf, Buffer.alloc((4-(buf.length%4))%4,byte)]);
}

function modelBytes(json,bin) {
  json.buffers[0].byteLength = bin.length;
  const desc = pad(Buffer.from(JSON.stringify(json)),32);
  const body = pad(bin);
  const header = Buffer.alloc(20);
  header.write('glTF'); header.writeUInt32LE(2,4);
  header.writeUInt32LE(28+desc.length+body.length,8);
  header.writeUInt32LE(desc.length,12); header.write('JSON',16);
  const binHeader=Buffer.alloc(8);
  binHeader.writeUInt32LE(body.length); binHeader.write('BIN\0',4);
  return Buffer.concat([header,desc,binHeader,body]);
}

function f32(values) {
  const bytes = Buffer.alloc(values.length*4);
  values.forEach((f,i)=>bytes.writeFloatLE(f,i*4));
  return bytes;
}

async function temp(t) {
  const p = await mkdtemp(join(tmpdir(),'alan-exit-test-'));
  t.after(async ()=>{await rm(p,{recursive:true,force:true});});
  return p;
}

test('offline decoding, external allowlist and RGB pin on a procedural RGB raster',async t=>{
  const dir = await temp(t);
  const rgb = Buffer.from([255,0,0,0,255,0,0,0,255,255,255,255]);
  await sharp(rgb,{raw:{width:2,height:2,channels:3}}).png().toFile(join(dir,'tex.png'));
  const doc = {asset:{version:'2.0'}, buffers:[{}],
    images:[{uri:'tex.png'}], textures:[{source:0}], 
    materials:[{pbrMetallicRoughness:{baseColorTexture:{index:0}}}],
    nodes:[{mesh:0,name:'triangle'}],scene:0,scenes:[{nodes:[0]}],
    meshes:[{primitives:[{attributes:{POSITION:0,TEXCOORD_0:1},material:0}]}],
    accessors:[{bufferView:0,componentType:5126,type:'VEC3',count:3,min:[0,0,0],max:[1,1,0]},
      {bufferView:1,componentType:5126,type:'VEC2',count:3}],
    bufferViews:[{buffer:0,byteOffset:0,byteLength:36},{buffer:0,byteOffset:36,byteLength:24}]};
  const glb = join(dir,'triangle.glb'), zip = join(dir,'pack.zip');
  await writeFile(glb,modelBytes(doc,f32([0,0,0,1,0,0,0,1,0,0,0,1,0,0,1])));
  const {sha256}=pack(glb,zip,'--allow-texture','tex.png');
  await rm(glb);
  await rm(join(dir,'tex.png'));
  const report=readback(zip,sha256,'--texture-rgb-sha256',hash(rgb));
  assert.deepEqual(report.decoded,[{width:2,height:2,format:'png',rgbSha256:hash(rgb)}]);
  assert.deepEqual(report.skinJointCounts,[]);
  assert.deepEqual(report.clipMotion,[]);
  assert.equal(report.surface,undefined);
  fails(process.execPath,[runner,zip,sha256,'--texture-rgb-sha256','0'.repeat(64)],/decoded RGB checksum not found/);
  fails(process.execPath,[runner,zip,sha256,'--require-moving'],/No surface movement/);
  fails(process.execPath,[runner,zip,'0'.repeat(64)],/archive SHA-256 mismatch/);
});

test('original Alan rig, deterministic test clip, and paired 16K analytic surface read back', async t=>{
  const dir = await temp(t);
  // Existing public skin retained; only create one known pose variation as a portable regression.
  // Separate Blender smoke authoring and actual CPU neural runs are documented, not simulated here.
  const base = await readFile(here('../../../../public/models/Alan_textured.glb'));
  const n = base.readUInt32LE(12);
  const doc=JSON.parse(base.subarray(20,20+n));
  const binary=base.subarray(28+n,28+n+doc.buffers[0].byteLength);
  const target=doc.nodes.findIndex(o=>o.name==='mixamorig:RightForeArm');
  assert(target>=0,'Public fixture rig replaced');
  const q=new T.Quaternion().fromArray(doc.nodes[target].rotation??[0,0,0,1]);
  const rotated=q.clone().multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),.6));
  const start=pad(binary);
  const times=f32([0,.5,1]);
  const rotation=f32([...q.toArray(),...rotated.toArray(),...q.toArray()]);
  const tview=doc.bufferViews.length, timeAccessor=doc.accessors.length;
  doc.bufferViews.push({buffer:0,byteOffset:start.length,byteLength:times.length},
    {buffer:0,byteOffset:start.length+times.length,byteLength:rotation.length});
  doc.accessors.push({bufferView:tview,type:'SCALAR',componentType:5126,count:3,min:[0],max:[1]},
    {bufferView:tview+1,type:'VEC4',componentType:5126,count:3});
  doc.animations=[{samplers:[{input:timeAccessor,output:timeAccessor+1}], channels:[
    {sampler:0,target:{node:target,path:'rotation'}}]}];
  const glb=join(dir,'rig.glb'), zip=join(dir,'rig.zip'), agb=join(dir,'rig.agb'), combined=join(dir,'combined.zip');
  await writeFile(glb,modelBytes(doc,Buffer.concat([start,times,rotation])));
  const {sha256}=pack(glb,zip,'--require','skin','--require','animation');
  const prior=readback(zip,sha256,'--require-moving','--require-splat-motion','--surface-out',agb);
  assert.deepEqual(prior.skinJointCounts,[65]);
  assert(prior.clipMotion[0].maxVertexDisplacementSceneUnits>.05);
  assert(prior.clipMotion[0].maxAgbCenterDisplacementSceneUnits>.05);
  assert.equal(prior.morphSlots,0);
  assert.equal(prior.surface.count,16384);
  assert.equal(prior.surface.texturedSamples,16384);
  const saved=pack(glb,combined,'--gaussian',agb,'--require','gaussian');
  const reopened=readback(combined,saved.sha256,'--require-moving','--require-splat-motion');
  assert.deepEqual(reopened.clipMotion, prior.clipMotion);
  assert.equal(reopened.surface.fileSha256,prior.surface.fileSha256);
  assert.equal(reopened.visualQualityAssessed,false);
  // Public rig rest geometry is equivalent; changing even one vertex invalidates the sidecar.
  const view=doc.bufferViews[0], changed=Buffer.from(start);
  changed.writeFloatLE(changed.readFloatLE(view.byteOffset??0)+.001,view.byteOffset??0);
  await writeFile(glb,modelBytes(doc,Buffer.concat([changed,times,rotation])));
  fails('python3',['-I',python,'pack',glb,join(dir,'wrong.zip'),'--gaussian',agb],/AGB1 mesh not found/);
});
