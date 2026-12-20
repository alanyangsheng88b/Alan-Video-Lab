import {mkdtempSync, mkdirSync, existsSync, writeFileSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import test from 'node:test';
import assert from 'node:assert/strict';
import {stageAlanAssets,withDefaultAlanActor} from '../scripts/stage-alan-assets.mjs';
test('private asset staging fails closed before emitting the availability file on a wrong source or deployment',async()=>{
 const base=mkdtempSync(join(tmpdir(),'alan-stage-regression-'));
 try {
  const source=join(base,'source'),site=join(base,'site'),dist=join(site,'dist'),siteId='appgprj_test-owner';
  mkdirSync(source);mkdirSync(join(site,'.openai'),{recursive:true});mkdirSync(dist);
  writeFileSync(join(site,'.openai/hosting.json'),JSON.stringify({project_id:siteId,static:{directory:'dist'}}));
  writeFileSync(join(dist,'index.html'),'<html><head></head><body>temporary HTML</body></html>');
  writeFileSync(join(source,'medium.glb'),Buffer.alloc(25));
  await assert.rejects(stageAlanAssets({source,site,siteId:'appgprj_other',tiers:['medium']}),/manifest/);
  await assert.rejects(stageAlanAssets({source,site,siteId,tiers:['medium']}),/SHA-256 or byte length/);
  await assert.rejects(stageAlanAssets({source,site,siteId,tiers:['low'],defaultMedium:true}),/Medium GLB/);
  await assert.rejects(stageAlanAssets({source,site,siteId,tiers:['medium'],defaultMedium:true}),/SHA-256 or byte length/);
  assert.equal(existsSync(join(dist,'private','alan-assets','availability.json')),false);
 } finally {rmSync(base,{recursive:true,force:true})}
});

test('the default asset flag only names the known release and Medium tier',()=>{
 const html='<html><head><meta charset="utf-8"></head><body></body></html>';
 const flagged=withDefaultAlanActor(html);
 assert.equal(flagged,'<html><head><meta charset="utf-8"><meta name="alan-default-actor" content="11.3.0-g4/medium"></head><body></body></html>');
 assert.throws(()=>withDefaultAlanActor(flagged),/fresh HTML/);
 assert.throws(()=>withDefaultAlanActor('<html></html>'),/fresh HTML/);
});
