import {test} from 'node:test';
import assert from 'node:assert/strict';
import {loadCloudActorAvailability,loadCloudReviewedActor} from '../src/cloud-reviewed-actor.mjs';

test('cloud registry uses bounded same-origin session reads and lists only exact unique known tiers',async t=>{
  t.mock.method(globalThis,'fetch',async(url,options)=>{
    assert.equal(String(url),'http://127.0.0.1:4173/private/alan-assets/availability.json');
    assert.equal(options.mode,'same-origin');assert.equal(options.credentials,'same-origin');
    assert.equal(options.redirect,'error');assert.equal(options.cache,'no-store');
    assert.equal(options.referrerPolicy,'no-referrer');
    return Response.json({schemaVersion:1,available:['closeup','medium']});
  });
  assert.deepEqual(await loadCloudActorAvailability({origin:'http://127.0.0.1:4173'}),['medium','closeup']);
});
test('unknown tiers, extra locations, duplicate tiers and HTML are refused',async t=>{
  for(const result of [
    Response.json({schemaVersion:1,available:['../medium']}),
    Response.json({schemaVersion:1,available:['medium','medium']}),
    Response.json({schemaVersion:1,available:['medium'],url:'https://outside.invalid'}),
    Response.json({schemaVersion:2,available:['medium']}),
    new Response('<html>sign in</html>',{headers:{'content-type':'text/html'}}),
  ]){
    const mock=t.mock.method(globalThis,'fetch',async()=>result);
    await assert.rejects(loadCloudActorAvailability({origin:'http://localhost:4173'}),/清单/);
    mock.mock.restore();
  }
});
test('authorization and availability errors are distinct, no proxy fallback', async t=>{
  for(const [status,err] of [[401,/登录/],[403,/权限/],[404,/未配置/],[503,/503/]]){
    const mock=t.mock.method(globalThis,'fetch',async()=>new Response(null,{status}));
    await assert.rejects(loadCloudActorAvailability({origin:'http://localhost:4173'}),err);
    assert.equal(mock.mock.callCount(),1);
    mock.mock.restore();
  }
});
test('tier fetch uses fixed URL, counts streamed progress, and rejects a truncated model',async t=>{
  const mock=t.mock.method(globalThis,'fetch',async url=>{
    assert.equal(String(url),'http://127.0.0.1:4173/private/alan-assets/v11.3/medium.glb');
    return new Response(new ReadableStream({start(c){c.enqueue(Uint8Array.of(1,2,3));c.close()}}),{
      headers:{'content-type':'model/gltf-binary'}
    });
  });
  const samples=[];
  await assert.rejects(loadCloudReviewedActor('medium',{origin:'http://127.0.0.1:4173',onProgress:(...args)=>samples.push(args)}),/不完整/);
  assert.deepEqual(samples,[[0,12003932],[3,12003932]]);
  await assert.rejects(loadCloudReviewedActor('other',{origin:'http://127.0.0.1:4173'}),/档位/);
  assert.equal(mock.mock.callCount(),1);
});
test('oversized manifest and blocked origins fail closed',async t=>{
  const mock=t.mock.method(globalThis,'fetch',async()=>new Response(new Uint8Array(4097),{headers:{'content-type':'application/json'}}));
  await assert.rejects(loadCloudActorAvailability({origin:'http://localhost:4173'}),/长度/);
  await assert.rejects(loadCloudActorAvailability({origin:'http://outside.invalid'}),/同源/);
  assert.equal(mock.mock.callCount(),1);
});

test('model preference is scoped by native project slot and locks only the canonical version/digest',async()=>{
  const {projectCloudActorKey,cloudActorPreference,readCloudActorPreference}=await import('../src/cloud-reviewed-actor.mjs');
  assert.notEqual(projectCloudActorKey('alan-v2-project:demo'),projectCloudActorKey());
  assert.equal(projectCloudActorKey('alan-v2-project:demo'),'alan:reviewed-cloud-actor:v1:alan-v2-project:demo');
  const pref=cloudActorPreference('medium');
  assert.deepEqual(Object.keys(pref).sort(),['sha256','tier','version']);
  assert.equal(pref.version,'11.3.0-g4');
  assert.deepEqual(readCloudActorPreference(structuredClone(pref)),pref);
  assert.deepEqual(readCloudActorPreference(cloudActorPreference(null)),{version:'11.3.0-g4',tier:null,sha256:null});
  assert.throws(()=>readCloudActorPreference({...pref,sha256:'0'.repeat(64)}),/版本/);
  assert.throws(()=>readCloudActorPreference({...pref,bytes:'not allowed'}),/版本/);
});

test('the optional deployment default pins the original 11.3.0-g4 Medium digest and cannot select a URL',async()=>{
  const {configuredDefaultActor,cloudActorPreference,DEFAULT_ACTOR_CONTENT}=await import('../src/cloud-reviewed-actor.mjs');
  assert.equal(configuredDefaultActor(undefined),null);
  assert.equal(configuredDefaultActor(null),null);
  assert.deepEqual(configuredDefaultActor(DEFAULT_ACTOR_CONTENT),cloudActorPreference('medium'));
  assert.equal(configuredDefaultActor(DEFAULT_ACTOR_CONTENT).sha256,'4bab20e48b3ada5bd1a62d452ec69cc5df8089ffe67fbd0d00122ec08a9d556f');
  for(const bad of ['', '11.3.0-g4/low','11.2.0/medium','https://example.com/medium.glb'])
    assert.throws(()=>configuredDefaultActor(bad),/版本配置/);
});
