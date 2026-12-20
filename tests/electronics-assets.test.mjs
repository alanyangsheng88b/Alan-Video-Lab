import test from 'node:test';
import assert from 'node:assert/strict';
import {assemblyProgress,createElectronicsScene,electronicsCatalog,resolveElectronics,validateElectronics} from '../src/electronics-assets.mjs';
import {validateScene} from '../src/scene-ir.mjs';
const h='a'.repeat(64);
const [claude,dot]=electronicsCatalog;
const manifest={schema:'electronics-asset-catalog/v1',assets:electronicsCatalog.map(x=>({id:x.id,version:'1.1-runtime.1',model:{path:'/electronics/'+x.stem+'/model.glb',sha256:h,bytes:140},thumbnail:{path:'/electronics/'+x.stem+'/assembled.webp'}}))};
test('two real source identities survive project JSON and keep separate editable scene transforms',()=>{
 const a=validateScene(createElectronicsScene(claude,resolveElectronics(manifest,claude)));
 const b=validateScene(createElectronicsScene(dot,resolveElectronics(manifest,dot)));
 assert.notEqual(a.electronics.id,b.electronics.id);a.objects[0].position=[1,2,3];
 assert.deepEqual(validateScene(JSON.parse(JSON.stringify(a))),a);
});
test('refuses arbitrary path injections, malformed versions and unbound anchors',()=>{
 const a=validateScene(createElectronicsScene(claude,resolveElectronics(manifest,claude)));
 assert.throws(()=>validateElectronics({...a.electronics,url:'https://example.com/a.glb'}));
 assert.throws(()=>validateElectronics({...a.electronics,version:'latest'}));
 assert.throws(()=>validateScene({...a,objects:[],tracks:[]}));
 assert.throws(()=>resolveElectronics({...manifest,assets:[{...manifest.assets[0],model:{...manifest.assets[0].model,path:'https://example.com/a.glb'}}]},claude));
});
test('animation samples remain deterministic under seeks and reverse assembly',()=>{
 assert.equal(assemblyProgress('lesson',0,30),0);
 assert.equal(assemblyProgress('lesson',12,30),1);
 assert.equal(assemblyProgress('lesson',30,30),0);
 assert.equal(assemblyProgress('assemble',4,10),.6);
 assert.equal(assemblyProgress('disassemble',4,10),.4);
});

test('catalog distinguishes missing deployment, sign-in, authorization and HTML fallback',async t=>{
 const {fetchElectronicsManifest}=await import('../src/electronics-assets.mjs');
 for(const [status,type,message] of [
  [404,'text/plain',/没有部署/],
  [401,'text/html',/请登录/],
  [403,'application/json',/没有读取权限/],
  [200,'text/html',/网页而不是/],
  [502,'text/plain',/502/],
 ]){
  const fetch=async()=>new Response('fixture',{status,headers:{'content-type':type}});
  const mock=t.mock.method(globalThis,'fetch',fetch);
  try{await assert.rejects(fetchElectronicsManifest(),message)}finally{mock.mock.restore()}
 }
});
