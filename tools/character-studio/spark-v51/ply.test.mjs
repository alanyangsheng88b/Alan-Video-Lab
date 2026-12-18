import { test } from 'node:test';
import * as assert from 'node:assert/strict';
import {fixture} from './fixture.mjs';
import {inspectGaussianPLY} from './ply.mjs';
const ab=b=>b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength);
test('read bounded Gaussian PLY fixture',()=>assert.deepEqual(inspectGaussianPLY(ab(fixture())),{count:180,stride:56}));
test('reject malformed, truncated, and over-budget files',()=>{
 const b=fixture();
 assert.throws(()=>inspectGaussianPLY(ab(b.subarray(0,-1))));
 assert.throws(()=>inspectGaussianPLY(ab(b),179));
 assert.throws(()=>inspectGaussianPLY(ab(Buffer.from(b.toString('latin1').replace('scale_0','scalar0'),'latin1'))));
 const offset=b.indexOf('end_header\n')+11;b.writeFloatLE(NaN,offset);
 assert.throws(()=>inspectGaussianPLY(ab(b)));
});
