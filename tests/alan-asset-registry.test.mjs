import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { RELEASE } from '../packages/alan-character-assets/index.mjs';
import { validateAssetRegistry } from '../scripts/verify-alan-asset-registry.mjs';
const source = JSON.parse(readFileSync(new URL('../docs/governance/ALAN_ASSET_REGISTRY.json',import.meta.url)));
test('registry validates all release tiers without claiming cloud acceptance', () => {
  assert.deepEqual(validateAssetRegistry(source), []);
  assert.equal(source.assets.length, 4);
  for (const asset of source.assets) assert.equal(asset.sha256, RELEASE[asset.tier]);
  const medium = source.assets.find(a => a.tier === 'medium');
  assert.deepEqual([medium.byteLength, medium.measurement.bones, medium.measurement.arkitMorphs], [12003932,65,52]);
});
test('rejects public locator, reused tier hash, fabricated upload and unsupported local path', () => {
  const invalid = structuredClone(source);
  invalid.assets[0].sha256 = invalid.assets[1].sha256;
  invalid.assets[0].storage = {state:'cloud-verified',receipt:null, path:'https://example.org/public.glb'};
  invalid.assets[1].path='/Users/Alan/Private/file.glb';
  const errors = validateAssetRegistry(invalid);
  for (const field of ['sha256','storage','path']) assert.ok(errors.some(e => e.includes(field)), errors.join('\n'));
});
