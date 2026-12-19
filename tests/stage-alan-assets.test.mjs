import {mkdtempSync, mkdirSync, existsSync, writeFileSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import test from 'node:test';
import assert from 'node:assert/strict';
import {stageAlanAssets} from '../scripts/stage-alan-assets.mjs';
test('private asset staging fails closed before emitting the availability file on a wrong source or deployment',async()=>{
 const base=mkdtempSync(join(tmpdir(),'alan-stage-regression-'));
 try {
  const source=join(base,'source'),site=join(base,'site'),dist=join(site,'dist'),siteId='appgprj_test-owner';
  mkdirSync(source);mkdirSync(join(site,'.openai'),{recursive:true});mkdirSync(dist);
  writeFileSync(join(site,'.openai/hosting.json'),JSON.stringify({project_id:siteId,static:{directory:'dist'}}));
  writeFileSync(join(dist,'index.html'),'temporary HTML');
  writeFileSync(join(source,'medium.glb'),Buffer.alloc(25));
  await assert.rejects(stageAlanAssets({source,site,siteId:'appgprj_other',tiers:['medium']}),/manifest/);
  await assert.rejects(stageAlanAssets({source,site,siteId,tiers:['medium']}),/SHA-256 or byte length/);
  assert.equal(existsSync(join(dist,'private','alan-assets','availability.json')),false);
 } finally {rmSync(base,{recursive:true,force:true})}
});
