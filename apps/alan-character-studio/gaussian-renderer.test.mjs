import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {makeIdentityHead} from './identity-head.mjs';
import {createGaussianRenderer} from './gaussian-renderer.mjs';

function fixture(count = 4) {
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(50, 1, .05, 40);
  camera.position.z = 3;
  camera.lookAt(0, 0, 0);
  const renderer = { capabilities: { isWebGL2: true }, getDrawingBufferSize:v=>v.set(640,480) };
  const binding = { count, regions: new Uint8Array(count), opacities:new Float32Array(count).fill(.85) };
  for (const key of ['positions','axisU','axisV','axisW','colors','normals']) binding[key] = new Float32Array(3 * count);
  for (let i=0;i<count;i++) {
    binding.positions[i*3+2] = (i/Math.max(1,count-1) -.5);
    binding.axisU[3*i]=.045; binding.axisV[3*i+1]=.015; binding.axisW[3*i+2]=.005;
    binding.normals[3*i+2]=1; binding.colors[3*i]=1; binding.regions[i]=i%4;
  }
  const splats=createGaussianRenderer({scene,renderer,binding});
  const object=scene.getObjectByName('AlanGaussianSurface');
  const read=()=>Array.from({length:object.geometry.instanceCount},(_,i)=> object.geometry.getAttribute('gCenter').getZ(i));
  return {camera,renderer,scene,binding,splats,object,read};
}

test('world-space ellipsoids alpha-composite far first and follow the orbit camera',()=>{
  const {camera,binding,splats,object,read}=fixture();
  assert.equal(object.geometry.isInstancedBufferGeometry,true);
  assert.equal(object.material.transparent,true);
  assert.equal(object.material.depthTest,true);
  assert.equal(object.material.depthWrite,false);
  splats.update(camera,{mode:'hybrid'});
  const original=read();
  assert.equal(original.length,4);
  assert.deepEqual(original,original.slice().sort((a,b)=>a-b));
  camera.position.z=-3;camera.lookAt(0,0,0);
  splats.update(camera,{mode:'gaussian'});
  assert.deepEqual(read(),original.reverse());
  binding.positions[2]=.9;
  splats.update(camera,{mode:'gaussian'});
  assert.ok(Math.abs(read()[0]-.9)<1e-6);
  assert.equal(splats.stats.bytes,object.geometry.getAttribute('gCenter').data.array.byteLength);
  splats.dispose();
});

test('inactive regions, invalid samples and offscreen surfaces do not submit instances',()=>{
  const {camera,binding,splats,object,read}=fixture(8);
  binding.positions[0]=50; binding.positions[6]=NaN;
  binding.opacities[3]=0; binding.axisV[13]=Infinity;
  splats.update(camera,{mode:'hybrid',face:0});
  assert.equal(splats.stats.submitted,2); // indices 6,7
  assert.equal(splats.stats.culled,6);
  assert.deepEqual(read(),[binding.positions[20],binding.positions[23]]);
  splats.update(camera,{mode:'mesh'});
  assert.equal(object.visible,false);
  assert.equal(splats.stats.submitted,0);
  splats.dispose();
});

test('stable budgets produce nested deterministic subsets; no mutation or leakage after disposal',()=>{
  const {camera,binding,splats,scene,object,read}=fixture(53);
  const original=binding.positions.slice();
  splats.update(camera,{mode:'hybrid',budget:13});
  const low=read(); assert.equal(low.length,13);assert.equal(new Set(low).size,13);
  splats.update(camera,{mode:'hybrid',budget:32});
  assert.equal(read().length,32);
  const high=new Set(read());
  assert.ok(low.every(x=>high.has(x)));
  splats.update(camera,{mode:'hybrid',budget:13});
  assert.deepEqual(read(),low);assert.deepEqual(binding.positions,original);
  let disposed=0;
  for(const resource of [object.geometry,object.material])resource.addEventListener('dispose',()=>disposed++);
  splats.dispose();splats.dispose();assert.equal(disposed,2);
  assert.equal(scene.children.length,0);
});

test('invalid shape counts fail early and non-WebGL2 returns a safe mesh-only fallback',()=>{
  const {scene,binding}=fixture(2);
  assert.throws(()=>createGaussianRenderer({scene,renderer:{capabilities:{isWebGL2:true}}, binding:{...binding,axisU:new Float32Array(1)}}));
  const missing=createGaussianRenderer({scene,binding,renderer:{capabilities:{isWebGL2:false}}});
  assert.equal(missing.available,false);
  assert.equal(missing.stats.mode,'mesh');
  assert.doesNotThrow(()=>{missing.update();missing.dispose()});
});

test('Gaussian-only blink gates the covered eye via live lid geometry, without disturbing the other eye or binding',()=>{
  const {scene,renderer,binding,camera,splats}=fixture(2);
  splats.dispose();
  const root=makeIdentityHead(T,{style:'chibi'},{quality:'low'});
  root.rotation.y=.37;
  root.scale.set(.93,.86,.9);
  root.position.y=.2;
  root.updateMatrixWorld(true);
  binding.meshNames=['Identity_IrisLeft','Identity_IrisRight'];
  binding.meshIndices=new Uint16Array([0,1]);binding.regions.fill(1);
  binding.colors.set([1,0,0,0,1,0]);
  for(const [i,name] of binding.meshNames.entries()) {
    const iris=root.getObjectByName(name);
    const mid=(iris.geometry.attributes.position.count-1)/2;
    iris.getVertexPosition(mid,new T.Vector3()).applyMatrix4(iris.matrixWorld).toArray(binding.positions,3*i);
  }
  const original=binding.opacities.slice();
  const layer=createGaussianRenderer({scene,renderer,binding,root});
  const geometry=scene.getObjectByName('AlanGaussianSurface').geometry;
  const color=geometry.getAttribute('gColor'),center=geometry.getAttribute('gCenter');
  function sample(blink,mode='gaussian'){
    root.traverse(node=>{
      const i=node.morphTargetDictionary?.eyeBlinkLeft;
      if(i!==undefined)node.morphTargetInfluences[i]=blink;
    });
    layer.update(camera,{mode});
    assert.equal(geometry.instanceCount,2);
    const left=color.getX(0)===1?0:1;
    return [center.getW(left),center.getW(1-left)];
  }
  assert.deepEqual(sample(0),[...original]);
  const closed=sample(1);
  assert.ok(closed[0]<1e-4);assert.equal(closed[1],original[1]);
  assert.deepEqual(sample(1,'hybrid'),[...original]);
  assert.deepEqual(sample(0),[...original]);
  assert.deepEqual(binding.opacities,original);
  layer.dispose();
});
