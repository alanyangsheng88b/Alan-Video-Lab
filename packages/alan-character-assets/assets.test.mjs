import { test } from 'node:test';
import assert from 'node:assert/strict';
import { inspectGLB, loadManifest, verifyGLB, validateManifest, RELEASE, sha256 } from './index.mjs';

// A tiny container exercises parser failure paths only; never a review actor.
function frame(overrides={}) {
  const json = JSON.stringify({
    asset:{version:'2.0'}, buffers:[{byteLength:4}], scenes:[{nodes:[0]}], nodes:[{}], ...overrides
  });
  const content = Buffer.from(json.padEnd((json.length + 3) & ~3));
  const b = Buffer.alloc(content.length + 32);
  [0x46546c67,2,b.length,content.length,0x4e4f534a].forEach((n,i) => b.writeUInt32LE(n,i*4));
  content.copy(b,20); b.writeUInt32LE(4,b.length-12); b.writeUInt32LE(0x004e4942,b.length-8);
  return b;
}

test('read-only metadata never grants release status, even if the supplied hash matches', async () => {
  const data = frame();
  assert.equal(inspectGLB(data).bones, 0);
  await assert.rejects(verifyGLB(data, {sha256:await sha256(data),bytes:data.length}), /锁定/);
  await assert.rejects(verifyGLB(data, {sha256:RELEASE.medium,bytes:data.length}), /SHA-256/);
  assert.throws(() => validateManifest({id:'alan', version:'latest'}), /版本/);
  assert.throws(() => { RELEASE.medium = RELEASE.low; }, TypeError);
});

test('rejects malformed GLBs, foreign buffers, image URIs, bad bounds and cycles', () => {
  const data = frame();
  assert.throws(() => inspectGLB(data.subarray(1)));
  assert.throws(() => inspectGLB(frame({buffers:[{byteLength:4, uri:'foreign.bin'}]})), /内嵌/);
  assert.throws(() => inspectGLB(frame({images:[{uri:'elsewhere.png'}]})), /内嵌/);
  assert.throws(() => inspectGLB(frame({bufferViews:[{buffer:0,byteLength:5}]})), /越界/);
  assert.throws(() => inspectGLB(frame({nodes:[{children:[0]}]})), /层次/);
});

test('authorization, origin, bounded streams, manifest hash and no redirects', async t => {
  const origin = 'https://owner.invalid', url = origin + '/private/manifest.json';
  const old = globalThis.location;
  globalThis.location = {origin};
  t.after(() => { if (old) globalThis.location = old; else delete globalThis.location; });
  const queue = [
    new Response('login',{status:403}),
    new Response('login',{headers:{'content-type':'text/html; charset=utf-8'}}),
    new Response(new Uint8Array(262145)), new Response('{}')
  ];
  const request = t.mock.method(globalThis,'fetch',async (target, options) => {
    assert.equal(target.href,url);
    assert.equal(options.mode,'same-origin');
    assert.equal(options.credentials,'same-origin');
    assert.equal(options.redirect,'error');
    assert.equal(options.cache,'no-store');
    return queue.shift();
  });
  for (const unsafe of ['http://owner.invalid/', '//another.invalid/', url+'?key=x', 'https://user@owner.invalid/']) {
    await assert.rejects(loadManifest(unsafe), /同源/);
  }
  assert.equal(request.mock.calls.length,0);
  for (const reason of [/授权/, /授权/, /限制/, /SHA-256/]) await assert.rejects(loadManifest(url), reason);
  assert.equal(queue.length,0);
});
