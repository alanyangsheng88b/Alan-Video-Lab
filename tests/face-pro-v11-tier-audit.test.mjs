import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {compareTiers,inspectModel,readGlb} from '../tools/alan-v11/audit-tiers.mjs';

const model=name=>new URL('../public/models/'+name,import.meta.url);
test('rejects a truncated GLB rather than printing plausible metrics',async()=>{
 const actual=await readFile(model('Alan_textured.glb'));
 assert.throws(()=>readGlb(actual.subarray(0,-1)),/header/);
});
test('public preview texture variants cannot pass as distinct geometry tiers',async()=>{
 const rows=await Promise.all(['Alan_preview_1024.glb','Alan_preview_2048.glb','Alan_textured.glb'].map(async name=>inspectModel(await readFile(model(name)))));
 assert.equal(new Set(rows.map(x=>x.rig)).size,1);
 assert.ok(rows.every(x=>x.triangles>0&&x.skinnedDraws>0));
 assert.equal(new Set(rows.map(x=>x.geometry)).size,1);
 assert.equal(new Set(rows.map(x=>x.sha256)).size,3);
 const review=compareTiers(...rows);
 assert.ok(review.problems.includes('no-distinct-increasing-geometry-tiers'));
 assert.equal(review.referenceLikenessVerified,false);
 assert.equal(review.authoredDetailVerified,false);
});
