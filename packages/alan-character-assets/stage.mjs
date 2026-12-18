// Build-time side of Alan Character Asset Specification v1. Never imported
// in the browser. Input is exactly the owner's V11.3 G4 and V11.2 comparison.
import { readFile, writeFile, mkdir, realpath, stat, rename, mkdtemp, rm } from 'node:fs/promises';
import { resolve, join, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { inspectModel, compareTiers, readGlb } from '../../tools/alan-v11/audit-tiers.mjs';
import { v11Actions, v11Poses } from '../../src/v11-acting.mjs';
import { WARDROBE_PARTS } from '../../src/alan-wardrobe.mjs';
import { facePresets } from '../../src/face-expressions.mjs';
import { ARKIT_CHANNELS } from '../../src/face-channels.mjs';
import { MANIFEST_SHA256, RELEASE, RIG, SPEC, inspectGLB, validateManifest, verifyGLB, sha256 } from './index.mjs';

const repo = fileURLToPath(new URL('../../', import.meta.url));
const fail = s => { throw new Error(s); };
const encode = manifest => Buffer.from(JSON.stringify(manifest) + '\n', 'utf8');

function inventory(g, audit) {
  return {
    geometry:audit.geometry,
    skinnedTriangles:audit.skinnedTriangles,
    attachedTriangles:audit.attachedTriangles,
    images:g.images.map((i, n) => ({
      id:n, mimeType:i.mimeType, view:i.bufferView, dimensions:audit.images[n]
    })),
    textureImages:g.textures.map(t => t.source),
    surfaces:g.materials.map(m => ({
      name:m.name,
      baseColorTexture:m.pbrMetallicRoughness?.baseColorTexture?.index ?? null,
      normalTexture:m.normalTexture?.index ?? null
    })),
    morphBindings:g.meshes.flatMap((m, i) => m.extras?.targetNames ?
      [{mesh:i, name:m.name, targets:m.extras.targetNames}] : []),
    extensions:g.extensionsUsed ?? []
  };
}

export async function createManifest(files) {
  const models = {}, audits = {};
  let joints;
  for (const [quality, digest] of Object.entries(RELEASE)) {
    const bytes = files[quality];
    if (await sha256(bytes) !== digest) fail(quality + ': SHA-256 mismatch');
    const info = inspectGLB(bytes), audit = audits[quality] = inspectModel(bytes);
    if (audit.rig !== RIG || audit.triangles !== info.triangles ||
        !ARKIT_CHANNELS.every(name => audit.morphNames.includes(name))) {
      fail(quality + ': inconsistent hierarchy, binds, geometry or inactive channels');
    }
    const {g} = readGlb(bytes);
    if (quality !== 'v112' && g.asset.extras?.alanSculptRevision !== 113) fail('Missing G4 stamp');
    joints ??= info.joints;
    if (JSON.stringify(joints) !== JSON.stringify(info.joints)) fail('Joint order differs');
    const {triangles, bones, morphs, materials, textures, animations} = info;
    const model = {
      version:quality === 'v112' ? '11.2.0' : '11.3.0',
      purpose:{low:'light', medium:'editing', closeup:'closeup-candidate', v112:'previous-medium'}[quality],
      url:'/private/' + digest + '.glb', sha256:digest, bytes:bytes.byteLength,
      triangles, bones, morphs, materials, textures, animations, ...inventory(g, audit)
    };
    await verifyGLB(bytes, model);
    models[quality] = model;
  }
  const tiers = compareTiers(audits.low, audits.medium, audits.closeup);
  if (!tiers.structuralMatch) fail(tiers.problems.join('; '));
  return validateManifest({
    spec:SPEC, id:'alan', version:'11.3.0', revision:'g4', defaultQuality:'medium',
    source:{
      owner:'Alan', title:'Alan Video Lab V11.3 G4',
      baseline:'535d8ceb3a75718804ed7188b52fd8910f8d4dee',
      previous:'f35c2fbdec59e297f1554ad2a8165938d726ceb8',
      scope:'owner-only', redistribution:false
    },
    compatibility:{sdk:'1.x', three:'0.170.0', gltf:'2.0', transport:'self-contained-glb'},
    space:{unit:'meter', handedness:'right', up:'+Y', front:'+Z', subjectLeft:'+X',
      nominalBindHeight:1, origin:'ground', rotation:'radians', time:'seconds'},
    rig:{sha256:RIG, root:'mixamorig:Hips', bindPose:'glTF nodes + skin.inverseBindMatrices', joints},
    channels:ARKIT_CHANNELS, expressions:facePresets,
    wardrobe:{slots:WARDROBE_PARTS, variants:['default','studio','off']},
    motion:{source:'V11.3 procedural SceneIR; not embedded GLB animations',
      defaultDuration:4, poses:v11Poses, actions:v11Actions},
    models
  });
}

// This utility does not provide authentication. It writes only to an explicit
// owner-only build target. Publication still requires an authenticated host
// enforcing the policy for ALL paths, including both private file types.
async function main([out, ...files]) {
  if (!out || files.length !== 4) fail('stage.mjs OUT_DIR LOW.glb MEDIUM.glb CLOSEUP.glb V112.glb');
  const bin = {};
  const qualities = Object.keys(RELEASE);
  for (let i = 0; i < files.length; i++) {
    const source = await realpath(files[i]), s = await stat(source);
    if (source.startsWith(repo) || !s.isFile() || s.size > 20*1024*1024) fail('Invalid private source');
    bin[qualities[i]] = await readFile(source);
  }
  const m = await createManifest(bin), raw = encode(m);
  const digest = await sha256(raw);
  if (digest !== MANIFEST_SHA256) fail('Manifest drift: audit and pin this release first: ' + digest);
  const target = resolve(out);
  await mkdir(target, {recursive:true, mode:0o700});
  const abs = await realpath(target);
  if ((abs + sep).startsWith(repo)) fail('Owner build output must be outside the source checkout');
  const pending = await mkdtemp(join(abs, '.assets-'));
  try {
    for (const [k, hash] of Object.entries(RELEASE)) {
      await writeFile(join(pending, hash + '.glb'), bin[k], {flag:'wx', mode:0o600});
    }
    await writeFile(join(pending, 'manifest.json'), raw, {flag:'wx', mode:0o600});
    await rename(pending, join(abs, 'private'));
  } catch (error) {
    await rm(pending, {recursive:true, force:true});
    throw error;
  }
  console.log(JSON.stringify({version:m.version, manifestSHA256:await sha256(raw),
    bytes:raw.byteLength, verified:qualities}));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main(process.argv.slice(2));
}
