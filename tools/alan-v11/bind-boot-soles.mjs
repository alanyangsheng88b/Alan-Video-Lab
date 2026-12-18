// Owner-local pass: node tools/alan-v11/bind-boot-soles.mjs IN.glb OUT.glb --sha256 HASH
// Rebind the leather and rubber below the ankle; leave the boot collar flexible.
// No allocation of a new GLB stream or edits to any position, UV or face channel.
import {readFile,writeFile,lstat,realpath} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve,dirname,relative,isAbsolute,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import {BufferGeometry,BufferAttribute} from 'three';
import {partitionAlanWardrobe} from '../../src/alan-wardrobe.mjs';
import {checkGlb} from '../../server/stage-private-sample.mjs';

const digest=b=>createHash('sha256').update(b).digest('hex');
const [input,output,flag,hash,...extra]=process.argv.slice(2);
assert.ok(input&&output&&flag==='--sha256'&&/^[a-f0-9]{64}$/.test(hash)&&!extra.length,
 'Expected: IN.glb OUT.glb --sha256 HASH');
const root=fileURLToPath(new URL('../../',import.meta.url));
const outside=relative(await realpath(root),await realpath(dirname(resolve(output))));
assert.ok(isAbsolute(outside)||outside==='..'||outside.startsWith('..'+sep),'Output must be outside the checkout');
const info=await lstat(input);
assert.ok(info.isFile()&&info.size<=20*1024*1024&&output.endsWith('.glb'));
const bytes=await readFile(input);
assert.equal(digest(bytes),hash,'Input GLB digest mismatch');
checkGlb(bytes);
const n=bytes.readUInt32LE(12),bin=28+n;
const gl=JSON.parse(bytes.subarray(20,20+n));
const body=gl.nodes.filter(o=>o.extras?.alanCharacterRevision===11&&o.skin!=null&&o.mesh!=null&&
 gl.meshes[o.mesh].primitives.some(p=>gl.materials[p.material]?.name==='tripo_mat_af9a3f0f'));
assert.equal(body.length,1,'Expected the V11 body');
const joints=gl.skins[body[0].skin].joints.map(index=>gl.nodes[index].name.replace(/^mixamorig[:_]?/,''));
assert.equal(joints.length,65);
const primitive=gl.meshes[body[0].mesh].primitives.find(p=>gl.materials[p.material]?.name==='tripo_mat_af9a3f0f');
const types={5121:Uint8Array,5123:Uint16Array,5125:Uint32Array,5126:Float32Array};
const used=[];
function stream(id,type,components){
 const a=gl.accessors[id],v=gl.bufferViews[a.bufferView],T=types[a.componentType];
 const start=v.byteOffset??0,end=start+v.byteLength;
 assert.ok(a.type===type&&T&&!a.byteOffset&&!v.byteStride&&!a.sparse&&!v.buffer&&
  a.count*components*T.BYTES_PER_ELEMENT===v.byteLength&&start>=0&&bin+end<=bytes.length);
 assert.ok(used.every(([s,e])=>start>=e||end<=s),'Overlapping GLB streams');
 used.push([start,end]);
 return new BufferAttribute(new T(bytes.buffer,bytes.byteOffset+bin+start,a.count*components),components);
}
const {POSITION,WEIGHTS_0,JOINTS_0}=primitive.attributes;
const geometry=new BufferGeometry();
const pos=stream(POSITION,'VEC3',3),weights=stream(WEIGHTS_0,'VEC4',4),ix=stream(JOINTS_0,'VEC4',4);
assert.ok(weights.array instanceof Float32Array&&ix.count===pos.count&&weights.count===pos.count);
geometry.setAttribute('position',pos);geometry.setIndex(stream(primitive.indices,'SCALAR',1));
const parts=partitionAlanWardrobe(geometry);
assert.ok(parts,'Boot components could not be fitted');
const stats={};
for(const side of ['Left','Right']){
 const foot=joints.indexOf(side+'Foot'),toe=joints.indexOf(side+'ToeBase');
 assert.ok(foot>=0&&toe>=0);
 const ids=new Set(parts.slots[side.toLowerCase()+'Shoe'].flat());
 let changed=0,sole=0,peakLeak=0;
 for(const i of ids){
  const y=pos.getY(i),u=Math.min(1,Math.max(0,(y-.047)/.047));
  if(u===1)continue;
  // Fully rigid sole; smoothly recover the original flex at the ankle cuff.
  // Keep the toe bone's native influence for explicit toe-articulation keys.
  const keep=u*u*(3-2*u);
  let before=0,ankle=-1;
  for(let j=0;j<4;j++){
   const k=ix.getComponent(i,j),w=weights.getComponent(i,j);
   if(k===foot)ankle=j;
   else if(k!==toe)before+=w;
  }
  if(y<.047){sole++;peakLeak=Math.max(peakLeak,before)}
  if(before<1e-9)continue;
  if(ankle<0){
   // A toe-dominant vertex can be missing the ankle influence. Replace its
   // least significant non-toe channel rather than dropping toe articulation.
   ankle=[0,1,2,3].filter(j=>ix.getComponent(i,j)!==toe)
    .sort((a,b)=>weights.getComponent(i,a)-weights.getComponent(i,b))[0];
   ix.setComponent(i,ankle,foot);
  }
  let sum=0;
  for(let j=0;j<4;j++)if(j!==ankle){
   if(ix.getComponent(i,j)!==toe)weights.setComponent(i,j,weights.getComponent(i,j)*keep);
   sum+=weights.getComponent(i,j);
  }
  assert.ok(sum<=1.000001);
  weights.setComponent(i,ankle,Math.max(0,1-sum));changed++;
 }
 assert.ok(sole>100&&changed>0);
 stats[side]={sole,changed,peakLeakBefore:peakLeak};
}
// Keep optional accessor bounds truthful after changing the bone weights.
for(const [id,attr] of [[WEIGHTS_0,weights],[JOINTS_0,ix]]){
 const a=gl.accessors[id];
 for(const label of ['min','max'])if(a[label]){
  const result=Array(4).fill(label==='min'?Infinity:-Infinity);
  for(let j=0;j<attr.array.length;j++)result[j%4]=Math[label](result[j%4],attr.array[j]);
  a[label]=result;
 }
}
const json=Buffer.from(JSON.stringify(gl)),size=Math.ceil(json.length/4)*4;
const out=Buffer.concat([bytes.subarray(0,20),json,Buffer.alloc(size-json.length,32),bytes.subarray(20+n)]);
out.writeUInt32LE(out.length,8);out.writeUInt32LE(size,12);
checkGlb(out);
await writeFile(output,out,{flag:'wx',mode:0o600});
console.log(JSON.stringify({stats,sha256:digest(out)}));
