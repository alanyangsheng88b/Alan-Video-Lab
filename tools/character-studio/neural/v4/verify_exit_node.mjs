/** Independent Three.js readback of a pinned, verified Alan Offline Avatar ZIP.
 *
 * No inference process, HTTP listener or network access. sharp decodes image bytes;
 * the CPU samples vertex positions and triangle-bound analytic AGB1, not shaders.
 */
import assert from 'node:assert/strict';
import {resolveObjectURL} from 'node:buffer';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdtemp, readFile, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join, resolve} from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {parseArgs} from 'node:util';
import sharp from 'sharp';
import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {createGaussianBinding, decodeGaussianBinding} from '../../../../apps/alan-character-studio/gaussian-binding.mjs';

const HASH=/^[a-f0-9]{64}$/;
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const SAMPLES = 9;
const PIXEL_LIMIT = 8192**2;

async function readArchive(archive, digest) {
  const scratch = await mkdtemp(join(tmpdir(), 'alan-offline-'));
  const dest = join(scratch, 'extracted');
  try {
    const {manifest} = JSON.parse(execFileSync('python3',
      ['-I', fileURLToPath(new URL('./exit_package.py', import.meta.url)), 'verify', resolve(archive),
       '--sha256', digest, '--output', dest], {encoding:'utf8'}));
    const assets = new Map();
    for (const [name, entry] of Object.entries(manifest.files)) {
      if (!/\.(glb|agb|png|jpe?g|webp)$/.test(name)) continue;
      const data = await readFile(join(dest, name));
      assert.equal(hash(data), entry.sha256, 'Extracted file checksum changed');
      assets.set(name, data);
    }
    return {assets,manifest};
  } finally {
    await rm(scratch,{recursive:true,force:true});
  }
}

// Run only in an isolated CLI process: GLTFLoader expects browser-style globals.
// No fallback to original fetch on any branch; resolveObjectURL is an in-memory
// lookup, not an HTTP request. A previously verified archive must be provided.
async function loadOffline(assets) {
  const errors = [], decoded = [];
  let remainingPixels = PIXEL_LIMIT;
  const old = ['self','fetch','createImageBitmap'].map(k => [k, Object.getOwnPropertyDescriptor(globalThis,k)]);
  try {
    globalThis.self = globalThis;
    globalThis.fetch = async name => {
      const data = typeof name === 'string' && name.startsWith('blob:nodedata:')
        ? resolveObjectURL(name) : assets.get(name);
      if (data === undefined) {
        errors.push('Undeclared resource request');
        throw Error('Only packaged textures can be opened');
      }
      return new Response(data);
    };
    globalThis.createImageBitmap = async blob => {
      const source = sharp(Buffer.from(await blob.arrayBuffer()), {limitInputPixels:PIXEL_LIMIT});
      const {width,height,format,pages} = await source.metadata();
      assert(['jpeg','png','webp'].includes(format) && (pages ?? 1) === 1, 'Unsupported raster format');
      assert(width > 0 && height > 0 && width <= 8192 && height <= 8192, 'Unsupported raster size');
      remainingPixels -= width*height;
      assert(remainingPixels >= 0, 'Aggregate texture budget exceeded');
      const data = await source.removeAlpha().toColourspace('srgb').raw().toBuffer();
      assert.equal(data.length, width*height*3);
      decoded.push({width,height,format,rgbSha256:hash(data)});
      return {data,width,height};
    };
    const manager = new T.LoadingManager();
    manager.onError = () => errors.push('Invalid or missing local texture');
    const bytes = assets.get('character.glb');
    const result = await new GLTFLoader(manager).parseAsync(
      bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'');
    assert.deepEqual(errors, []);
    assert(decoded.length > 0, 'No real image was decoded');
    return {scene:result.scene,animations:result.animations,decoded};
  } finally {
    for (const [k, descriptor] of old) {
      if (descriptor) Object.defineProperty(globalThis,k,descriptor);
      else delete globalThis[k];
    }
  }
}

// Samples the existing UV map (nearest texel). The triangles remain the
// authored GLB; this is not a reconstruction/optimization/training step.
function bakeSurface(scene, meshes) {
  const binding = createGaussianBinding(scene,{quality:'low'});
  const samples = new Map();
  for (const mesh of meshes) {
    assert(!samples.has(mesh.name), 'AGB1 export needs unique mesh names');
    samples.set(mesh.name,mesh);
  }
  const uv = new T.Vector2(), c = new T.Color();
  let textured = 0;
  for (let i=0;i<binding.count;i++) {
    const m = samples.get(binding.meshNames[binding.meshIndices[i]]);
    const g = m?.geometry;
    const map = m?.material?.map;
    if (!map?.image?.data) continue;
    const coords = g.attributes[map.channel ? 'uv'+map.channel : 'uv'];
    if (!coords) continue;
    const face = binding.triangleIndices[i]*3;
    const a = binding.barycentrics[2*i], b = binding.barycentrics[2*i+1];
    uv.set(0,0);
    for (const [j,w] of [1-a-b,a,b].entries()) {
      const k = g.index ? g.index.getX(face+j) : face+j;
      uv.x += w*coords.getX(k); uv.y += w*coords.getY(k);
    }
    map.updateMatrix();
    map.transformUv(uv);
    const img = map.image;
    const x = T.MathUtils.clamp(Math.floor(uv.x*img.width),0,img.width-1);
    const y = T.MathUtils.clamp(Math.floor(uv.y*img.height),0,img.height-1);
    const at = (x+y*img.width)*3;
    c.setRGB(img.data[at]/255,img.data[at+1]/255,img.data[at+2]/255,map.colorSpace);
    for (let j=0;j<3;j++) binding.colors[3*i+j] *= c.toArray()[j];
    textured++;
  }
  try {
    assert(textured > 0, 'No decoded base-color texels bound to AGB1');
    // Return bytes only after sampling and let an independent decoder bind them.
    const bytes = binding.encode();
    return {bytes,texturedSamples:textured,sha256:hash(bytes),count:binding.count};
  } finally {
    binding.dispose();
  }
}

function maxDisplacement(a,b) {
  let peak=0;
  assert.equal(a.length,b.length);
  for (let i=0;i<a.length;i+=3)
    peak=Math.max(peak,Math.hypot(a[i]-b[i],a[i+1]-b[i+1],a[i+2]-b[i+2]));
  return peak;
}

async function audit(archive, digest, options) {
  const {assets,manifest} = await readArchive(archive,digest);
  const {scene,animations,decoded} = await loadOffline(assets);
  const skeletons = new Set(), meshes = [];
  let morphSlots = 0;
  scene.traverse(obj => {
    if (!obj.isMesh) return;
    meshes.push(obj);
    if (obj.skeleton) skeletons.add(obj.skeleton);
    morphSlots = Math.max(morphSlots, obj.morphTargetInfluences?.length ?? 0);
  });
  const skinJointCounts = [...skeletons].map(s=>s.bones.length).sort((a,b)=>a-b);
  assert.deepEqual(skinJointCounts, manifest.model.skinJointCounts);
  assert.equal(animations.length, manifest.model.clipCount);
  assert.equal(morphSlots, manifest.model.maxMorphSlots);
  if (options['texture-rgb-sha256'])
    assert(decoded.some(x=>x.rgbSha256===options['texture-rgb-sha256']), 'Expected decoded RGB checksum not found');

  const source = assets.get('surface.agb');
  assert(!options['surface-out'] || !source, 'Refusing to replace an existing AGB1 sidecar');
  const generated = options['surface-out'] ? bakeSurface(scene,meshes) : undefined;
  const payload = source ?? generated?.bytes;
  const binding = payload ? decodeGaussianBinding(scene,payload) : undefined;
  const expected = manifest.model.surface?.count ?? generated?.count ?? 0;
  assert.equal(binding?.count ?? 0, expected);
  const v = new T.Vector3();
  function sample() {
    scene.updateMatrixWorld(true);
    binding?.update();
    const vertices = meshes.map(m => {
      const result = new Float32Array(m.geometry.attributes.position.count*3);
      for(let i=0;i<result.length;i+=3) m.getVertexPosition(i/3,v).applyMatrix4(m.matrixWorld).toArray(result,i);
      assert(result.every(Number.isFinite),'Non-finite CPU vertex');
      return result;
    });
    const centers = binding?.positions.slice();
    assert(!centers || centers.every(Number.isFinite),'Non-finite AGB1 center');
    return {vertices,centers};
  }
  const mixer = new T.AnimationMixer(scene), clipMotion = [];
  try {
    sample();  // Validate all positions even on static meshes.
    for (const clip of animations) {
      assert(Number.isFinite(clip.duration) && clip.duration>0,'Invalid animation length');
      const action = mixer.clipAction(clip).setLoop(T.LoopOnce,1).play();
      action.clampWhenFinished = true;
      mixer.setTime(0);
      const base = sample();
      let peak = 0, agbMotion = 0;
      for (let i=1;i<SAMPLES;i++) {
        mixer.setTime(clip.duration*i/(SAMPLES-1));
        const current = sample();
        current.vertices.forEach((coords,m) => {
          peak = Math.max(peak,maxDisplacement(coords,base.vertices[m]));
        });
        if (current.centers) agbMotion=Math.max(agbMotion,maxDisplacement(current.centers,base.centers));
      }
      clipMotion.push({duration:clip.duration,samples:SAMPLES,maxVertexDisplacementSceneUnits:peak,
        ...(binding ? {maxAgbCenterDisplacementSceneUnits:agbMotion}: {})});
      action.stop();
    }
    if (options['require-moving']) assert(clipMotion.some(c=>c.maxVertexDisplacementSceneUnits>1e-5),
      'No surface movement from animation');
    if (options['require-splat-motion']) assert(clipMotion.some(c=>c.maxAgbCenterDisplacementSceneUnits>1e-5),
      'No analytic AGB1 center movement from animation');
    if (generated) await writeFile(options['surface-out'],generated.bytes,{mode:0o600,flag:'wx'});
    return {archiveSha256:digest, three:T.REVISION, sharp:sharp.versions.sharp, node:process.version,
      loader:'offline CPU Node Three.js + sharp', skinJointCounts,morphSlots,clipMotion,decoded,
      ...(binding ? {surface:{kind:'analytic AGB1 (not trained 3DGS/4DGS)',count:binding.count,
        fileSha256:hash(payload),...(generated ? {texturedSamples:generated.texturedSamples}: {})}}:{}),
      visualQualityAssessed:false};
  } finally {
    binding?.dispose();
  }
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const {positionals,values} = parseArgs({allowPositionals:true,options:{
    'texture-rgb-sha256':{type:'string'},'require-moving':{type:'boolean'},'require-splat-motion':{type:'boolean'},
    'surface-out':{type:'string'},
  }});
  const [archive,digest] = positionals;
  assert(positionals.length===2 && HASH.test(digest), 'usage: verify_exit_node.mjs archive.zip trusted-sha256 [options]');
  assert(!values['texture-rgb-sha256']||HASH.test(values['texture-rgb-sha256']),'Invalid decoded texture SHA-256');
  assert(!values['surface-out']||values['surface-out'].endsWith('.agb'),'AGB1 output must end in .agb');
  console.log(JSON.stringify(await audit(archive,digest,values),null,2));
}
