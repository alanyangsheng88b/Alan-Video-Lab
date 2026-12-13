import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {compareRigs, modelStructure} from './face-v10-rig.mjs';

// Public, unmodified Alan body for the positive structure check. Corruptions
// are generated in memory solely to prove that the audit rejects them.
const original = await readFile(new URL('../public/models/Alan_textured.glb', import.meta.url));
function variant(change) {
  const n = original.readUInt32LE(12), json = JSON.parse(original.subarray(20, 20 + n));
  const bin = Buffer.from(original.subarray(28 + n));
  change(json, bin);
  const raw = Buffer.from(JSON.stringify(json));
  const aligned = Buffer.alloc(Math.ceil(raw.length / 4) * 4, 32);
  raw.copy(aligned);
  const bytes = Buffer.concat([original.subarray(0, 20), aligned, original.subarray(20 + n, 28 + n), bin]);
  bytes.writeUInt32LE(bytes.length, 8); bytes.writeUInt32LE(aligned.length, 12);
  return bytes;
}
test('actor QA: public bind and hierarchy survive a JSON repack; renaming the file is not reconstruction', () => {
  const info = modelStructure(original);
  assert.equal(info.joints, 65);
  assert.deepEqual(modelStructure(variant(() => {})), info);
  assert.throws(() => compareRigs(original, original), /revision/);
});
test('actor QA: reject a second root, an aliased face shell and a changed bind', () => {
  assert.throws(() => modelStructure(variant(g => {g.scenes[0].nodes.push(g.scenes[0].nodes[0])})), /instanced/);
  assert.throws(() => modelStructure(variant(g => {
    const part = g.nodes.find(n => n.mesh === 0);
    const mesh = g.meshes.push({...g.meshes[0], name: 'renamed-extra-surface'}) - 1;
    const id = g.nodes.push({...part, name: 'extra', mesh}) - 1;
    g.scenes[0].nodes.push(id);
  })), /duplicate mesh/i);
  assert.throws(() => compareRigs(original, variant((g, bin) => {
    const a = g.accessors[g.skins[0].inverseBindMatrices], v = g.bufferViews[a.bufferView];
    bin[(v.byteOffset ?? 0) + (a.byteOffset ?? 0)] ^= 1;
  })), /Inverse bind/);
  assert.throws(() => compareRigs(original, variant(g => {g.skins[0].joints.reverse()})), /Joint order/);
});

import {driveFaceChannels} from '../src/face-channels.mjs';
import {v9ExpressionReel} from '../src/v9-expression-reel.mjs';
import {faceSegmentWeight} from '../src/face-pro-segments.mjs';

test('the silent laugh → excited vowel ramps through the outgoing layer, unless a user or speech owns it', () => {
  // Mixer unit only, not a claim about available geometry. The paired probe
  // exercises this boundary on the real skinned actors as well.
  const binding = {channel:'viseme_aa', weights:[0], i:0};
  const rig = {bindings:[binding], bound:new Set([binding.channel]), capabilities:{arkitChannels:[]}};
  const clips = v9ExpressionReel().presenter.face.clips;
  const laugh = clips.find(c => c.preset === 'laugh'), excited = clips.find(c => c.preset === 'excited');
  const seam = laugh.start + laugh.duration;
  function vowel(t, input = {}) {
    const layers = [laugh,excited].map((c,i) => ({strength:faceSegmentWeight(c,t),
      weights:{viseme_aa:i ? .31 : .60}})).filter(l => l.strength > 0);
    return driveFaceChannels(rig, {...input,layers}).applied.viseme_aa;
  }
  const a = vowel(seam - .001), b = vowel(seam + .001);
  assert(a > .24 && Math.abs(b-a) < .01, 'An exiting layer muted the following vowel');
  assert.equal(vowel(seam - .001,{controls:{viseme_aa:.2}}), .2);
  assert.equal(vowel(seam - .001,{visemes:[.41,0,0,0,0,0]}), .41);
});
