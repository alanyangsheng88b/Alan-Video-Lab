import test from 'node:test';
import assert from 'node:assert/strict';
import {loadCharacter, loadCharacterPackage, timeline, viseme, SDK_VERSION} from './index.mjs';

test('a bare import creates no editor and accepts no unverified public fallback',async()=>{
  assert.equal(typeof document,'undefined');
  assert.equal(SDK_VERSION,'1.1.0');
  assert.equal(typeof timeline.createTimeline,'function');
  assert.equal(typeof viseme.generateMandarin,'function');
  assert.equal(typeof loadCharacterPackage,'function');
  await assert.rejects(loadCharacter({manifest:{spec:'bad'}}));
  const signal=AbortSignal.abort();
  await assert.rejects(loadCharacter({signal}),{name:'AbortError'});
});
