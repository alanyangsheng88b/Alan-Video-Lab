import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createProjectExport,readProjectEnvelope,matchMediaFile,PROJECT_SCHEMA} from '../src/project-document.mjs';

const one=new File(['same audio'],'voice.wav',{type:'audio/wav'});
const different=new File(['diff voice'],'voice.wav',{type:'audio/wav'});
const legacy={clips:[{id:'line',asset:'voice-1',track:5,kind:'audio',start:0,offset:0,duration:4}],ratio:'9:16',fps:60,muted:[3],locked:[7]};
test('legacy project reads without rewriting its referential timeline, fps or track state',()=>{
 const p=readProjectEnvelope(legacy);
 assert.deepEqual(p.clips,legacy.clips);assert.equal(p.fps,60);assert.deepEqual(p.locked,[7]);
 assert.throws(()=>readProjectEnvelope({...legacy,projectSchema:'alan.video-project.v999'}),/版本/);
});
test('versioned project uses sidecar hashes, never includes Blob bytes or device paths',async()=>{
 const a=await createProjectExport(legacy,[{key:'voice-1',file:one}]);
 assert.equal(a.projectSchema,PROJECT_SCHEMA);
 assert.equal(a.mediaRefs[0].bytes,10);assert.match(a.mediaRefs[0].sha256,/^[a-f0-9]{64}$/);
 assert.equal(a.assets,undefined);assert.deepEqual(readProjectEnvelope(JSON.parse(JSON.stringify(a))).clips,legacy.clips);
 assert.deepEqual(await matchMediaFile(a.mediaRefs,[],one),['voice-1']);
 assert.deepEqual(await matchMediaFile(a.mediaRefs,[],different),[]);
 assert.deepEqual(await matchMediaFile(a.mediaRefs,['voice-1'],one),[]);
});
test('missing media references survive re-export, malicious metadata is rejected',async()=>{
 const a=await createProjectExport(legacy,[{key:'voice-1',file:one}]);
 assert.deepEqual((await createProjectExport(legacy,[],a.mediaRefs)).mediaRefs,a.mediaRefs);
 assert.throws(()=>readProjectEnvelope({...a,mediaRefs:[{...a.mediaRefs[0],url:'https://example.com/attacker.wav'}]}),/素材/);
 assert.throws(()=>readProjectEnvelope({...a,mediaRefs:[...a.mediaRefs,...a.mediaRefs]}),/素材/);
 assert.throws(()=>readProjectEnvelope({...a,mediaRefs:[{...a.mediaRefs[0],sha256:'bad'}]}),/素材/);
});
