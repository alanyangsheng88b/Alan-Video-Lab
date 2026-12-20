import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdir, mkdtemp, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join, dirname} from 'node:path';
import {tryOwnerRelease} from '../scripts/check-owner-release.mjs';
const sha = 'a'.repeat(40);
async function fixture(t) {
  const dist=await mkdtemp(join(tmpdir(),'avl-release-test-'));
  t.after(()=>rm(dist,{recursive:true,force:true}));
  async function put(path,body) {
    const p=join(dist,path); await mkdir(dirname(p), {recursive:true}); await writeFile(p,body);
  }
  await put('build-info.json',JSON.stringify({commit:sha}));
  await put('character-studio/build-info.json',JSON.stringify({commit:sha,studio:'alan-character-studio'}));
  await put('index.html','<meta name="alan-default-actor" content="11.3.0-g4/medium">');
  await put('private/alan-assets/availability.json',JSON.stringify({schemaVersion:1,available:['low','medium','closeup']}));
  return {dist,put};
}
test('editor-only package cannot pass when joined character manifest and electronics are absent',async t=>{
  const {dist}=await fixture(t);
  const r=await tryOwnerRelease(dist,sha);
  assert.equal(r.pass,false);
  assert.deepEqual(r.failures.map(x=>x.path).filter(p=>p.endsWith('manifest.json')).sort(),
                   ['/electronics/manifest.json','/private/manifest.json']);
});
test('misrouted HTML and mixed build SHA do not validate',async t=>{
  const {dist,put}=await fixture(t);
  await put('character-studio/build-info.json',JSON.stringify({commit:'b'.repeat(40),studio:'alan-character-studio'}));
  await put('private/manifest.json','<html>Sign in required</html>');
  await put('electronics/manifest.json','<html>Application fallback</html>');
  const r=await tryOwnerRelease(dist,sha);
  assert.equal(r.pass,false);
  assert.deepEqual(r.failures.filter(x=>/manifest.json$|character-studio\/build-info/.test(x.path)).map(x=>x.code).sort(),
                   ['INVALID','INVALID','MISMATCH']);
});

test('a serving bundle copied from wrong compilation is rejected even with an exact-looking build-info',async t=>{
 const owner=await fixture(t),clean=await fixture(t);
 const entry='<script type="module" src="/assets/index-a.js"></script>';
 const meta='<meta name="alan-default-actor" content="11.3.0-g4/medium">';
 await owner.put('index.html',entry+meta);await clean.put('index.html',entry);
 await clean.put('assets/index-a.js','console.log("current")');
 await owner.put('assets/index-a.js','console.log("previous")');
 await owner.put('private/alan-assets/availability.json',
                 JSON.stringify({schemaVersion:1,available:['low','medium','closeup'],override:true}));
 const r=await tryOwnerRelease(owner.dist,sha,{trustedDist:clean.dist});
 assert.equal(r.trustedCompilationCompared,true);
 assert(r.failures.some(x=>x.path==='/assets/index-a.js'&&x.code==='TRUSTED_BUILD_BYTES_DIFFER'));
 assert(r.failures.some(x=>x.path==='/private/alan-assets/availability.json'&&x.code==='MISMATCH'));
});

test('the staging browser fixture cannot qualify as a production standard electronics manifest',async t=>{
 const {dist,put}=await fixture(t);
 const file='/electronics/standard/manifest.json';
 const mock=JSON.stringify({schema:'electronics-asset-catalog/standard-v1',assets:[{id:'electronics.esp32-s3-devkitc-1-v1.1',version:'1.1-standard.1',fixture:true,status:'verified',visibility:'owner-only',runtimeUnit:'m',upAxis:'Y',capabilities:{circuitSimulation:false,animationClips:['explode']},parts:[{id:'board',selectionId:'board',parentId:null,label:'基板',labelEn:'Board',explanation:'教学模型',evidence:'teaching'}],model:{path:'/electronics/standard/esp32-s3-devkitc-1-v11/model.glb',sha256:'a'.repeat(64),bytes:128},thumbnail:{path:'/electronics/standard/esp32-s3-devkitc-1-v11/assembled.webp',sha256:'b'.repeat(64),bytes:128}}]});
 const {createHash}=await import('node:crypto');
 const receipt={manifestSHA256:createHash('sha256').update(mock).digest('hex'),modelSHA256:'a'.repeat(64)};
 await put(file,mock);
 const r=await tryOwnerRelease(dist,sha,{standardReceipt:receipt});
 assert(r.failures.some(row=>row.path===file&&row.code==='MISMATCH'));
});
