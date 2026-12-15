import test from 'node:test';
import assert from 'node:assert/strict';
import {loadCharacter, SDK_VERSION} from './index.mjs';

test('a bare import creates no editor and accepts no unverified public fallback',async()=>{
  assert.equal(typeof document,'undefined');
  assert.equal(SDK_VERSION,'1.0.0');
  await assert.rejects(loadCharacter({manifest:{spec:'bad'}}));
  const signal=AbortSignal.abort();
  await assert.rejects(loadCharacter({signal}),{name:'AbortError'});
});
