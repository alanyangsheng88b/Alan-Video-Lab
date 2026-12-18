// Explicit opt-in check, separate from CI. Reads the four source binaries in
// memory and stubs only the HTTP transport. No files are written or sent.
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { JOINTS } from '../alan-character-core/index.mjs';
import { createManifest } from './stage.mjs';
import {
  loadManifest, loadModelBytes, inspectGLB, sha256, RELEASE, MANIFEST_SHA256
} from './index.mjs';
const directory = process.argv[2];
if (!directory) throw Error('verify-owner.mjs PRIVATE_INPUT_DIR');
const bin = {}, assets = new Map();
for (const [tier, digest] of Object.entries(RELEASE)) {
  bin[tier] = await readFile(join(directory, tier + '.glb'));
  assets.set('/private/' + digest + '.glb', bin[tier]);
}
const raw = Buffer.from(JSON.stringify(await createManifest(bin)) + '\n');
assert.equal(await sha256(raw), MANIFEST_SHA256);
assets.set('/private/manifest.json', raw);
const originalFetch = globalThis.fetch;
try {
  globalThis.fetch = async (target, options) => {
    assert.equal(target.origin, 'https://owner.invalid');
    assert.equal(options.redirect, 'error');
    assert.equal(options.credentials, 'same-origin');
    options.signal?.throwIfAborted();
    assert.ok(assets.has(target.pathname));
    return new Response(assets.get(target.pathname));
  };
  const manifest = await loadManifest('https://owner.invalid/private/manifest.json');
  assert.deepEqual(new Set(manifest.rig.joints.map(j => j.name.replace(/^mixamorig[:_]?/,''))), new Set(JOINTS));
  for (const [quality, model] of Object.entries(manifest.models)) {
    const bytes = await loadModelBytes(manifest, quality), info = inspectGLB(bytes);
    assert.equal(await sha256(bytes), RELEASE[quality]);
    assert.equal(info.bones,65); assert.equal(info.morphs,52);
    assert.equal(info.triangles,model.triangles); assert.equal(info.animations,0);
    assert.deepEqual(info.joints,manifest.rig.joints);
    assert.deepEqual(info.channels,manifest.channels);
    console.log(quality, info.triangles, 'triangles;', info.bones, 'joints;', info.morphs, 'standard channels');
  }
  const changed = structuredClone(manifest);
  changed.models.medium.url = 'https://other.invalid/actor.glb';
  await assert.rejects(loadModelBytes(changed), /版本锁/);
  const abort = new AbortController(); abort.abort();
  await assert.rejects(loadModelBytes(manifest, 'low', {signal:abort.signal}), {name:'AbortError'});
  const model = manifest.models.low;
  const copy = Buffer.from(bin.low);
  copy[copy.length - 10] ^= 1;
  assets.set(model.url, copy);
  await assert.rejects(loadModelBytes(manifest, 'low'), /SHA-256/);
  assets.set(model.url, bin.low.subarray(0,bin.low.length-4));
  await assert.rejects(loadModelBytes(manifest, 'low'), /不完整/);
  console.log('Corrupted and truncated data, foreign locations and aborted loads rejected.');
} finally { globalThis.fetch = originalFetch; }
