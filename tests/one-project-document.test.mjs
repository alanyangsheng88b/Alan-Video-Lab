import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {presenterScene} from '../src/presenter-scene.mjs';
import {createProjectExport,readProjectEnvelope,prepareEditableProject,matchMediaFile,PROJECT_SCHEMA} from '../src/project-document.mjs';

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

const names=Object.freeze({mosfet:'N 沟道 MOSFET',capacitor:'RC 电容充电',inductor:'电感磁场储能',buck:'Buck 降压示意'});
const editable=()=>({
 ratio:'4:3',fps:60,motionProjectVersion:1,
 clips:[
  {id:'legacy-scene',track:1,kind:'scene',scene:'mosfet',start:0,duration:2,offset:0},
  {id:'role',track:7,kind:'scene',scene:'generated',start:.5,duration:3,offset:1,ir:presenterScene(),
   nla:{mode:'add',mask:'upper',weight:.6,blendIn:.2,blendOut:.5,layer:3,disabled:false,transition:[.2,.2,.8,.8],
    boneWeights:{LeftHand:.5},weightKeys:[{time:0,value:.25},{time:2,value:1}]}},
  {...legacy.clips[0]},
 ],
 muted:[3],locked:[7],
 annotations:[{id:'mark1',tool:'box',text:'  观察  ',frame:45,startFrame:30,endFrame:59,fps:60,track:7,clipId:'role',
  objectId:'@presenter',x1:.1,y1:.2,x2:.3,y2:.4}],
});

test('editable project preflight normalizes scene and annotation data without altering the loaded document',()=>{
 const raw=editable(), before=structuredClone(raw), assets=[{key:'voice-1',file:one}];
 raw.assets=assets;
 const p=prepareEditableProject(raw,names);
 assert.deepEqual(raw.clips,before.clips);assert.deepEqual(raw.annotations,before.annotations);
 assert.notEqual(p.clips,raw.clips);for(let i=0;i<p.clips.length;i++)assert.notEqual(p.clips[i],raw.clips[i]);
 assert.deepEqual(p.clips,raw.clips); assert.equal(p.clips[1].nla,raw.clips[1].nla);
 assert.equal(p.assets,assets); assert.equal(p.assets[0].file,one);
 assert.deepEqual(p.locked,[7]);assert.deepEqual(p.muted,[3]);assert.equal(p.fps,60);assert.equal(p.ratio,'4:3');
 assert.deepEqual(p.annotations,[{...raw.annotations[0],text:'观察',time:.75,timecode:'00:00:00:45'}]);
 assert.deepEqual(p.mediaRefs,[]);
 const noAnnotations={ratio:'16:9',clips:[]};
 assert.deepEqual(prepareEditableProject(noAnnotations,names).annotations,[]);
 assert.equal(prepareEditableProject(noAnnotations,names).fps,undefined); // editor still supplies existing default
 assert.equal(readProjectEnvelope(noAnnotations).annotations,undefined); // envelope API stays unchanged
});

test('editable project preflight preserves exact validation categories and failure ordering',()=>{
 for(const [change,message] of [
  [p=>{p.ratio='bad'},/工程格式无效/],
  [p=>{p.fps=24},/工程格式无效/],
  [p=>{p.motionProjectVersion=2},/工程格式无效/],
  [p=>{p.clips=null},/工程格式无效/],
  [p=>{p.clips[0].scene='unknown'},/片段格式无效/],
  [p=>{p.clips[0].duration=0},/片段格式无效/],
  [p=>{p.clips[0].track=7},/片段格式无效/],
  [p=>{p.clips[1].ir.title=''},/Scene IR:/],
  [p=>{p.clips[1].nla.mode='bad'},/NLA 参数无效/],
  [p=>{p.clips[1].nla.weight=1.1},/NLA 参数无效/],
  [p=>{p.clips[1].nla.layer=8},/动作层级无效/],
  [p=>{p.clips[1].nla.disabled=1},/动作启用状态无效/],
  [p=>{p.clips[1].nla.transition=[.9,0,.1,1]},/Scene IR: invalid bezier handles/],
  [p=>{p.clips[1].nla.boneWeights={'invalid bone':.6}},/骨骼权重无效/],
  [p=>{p.clips[1].nla.weightKeys=[{time:2,value:1},{time:2,value:.3}]},/混合权重关键帧无效/],
  [p=>{p.annotations[0].text=' '},/画面批注格式无效/],
  [p=>{p.mediaRefs=[{url:'https://bad.invalid'}];p.clips[1].ir.title=''},/工程素材清单无效/],
 ]){
  const raw=editable();change(raw);const before=structuredClone(raw);
  assert.throws(()=>prepareEditableProject(raw,names),message);
  assert.deepEqual(raw,before);
 }
});

test('editable project preflight depends only on core validators, not the viewport or workspace',()=>{
 // Runtime import and the preceding pure validation execute in Node without a
 // document, IndexedDB, a WebGL context or a mounted editor. Guard the direct
 // boundary against a future import back into the UI or persistence layer.
 const source=readFileSync(new URL('../src/project-document.mjs',import.meta.url),'utf8');
 const imports=[...source.matchAll(/^import .+ from ['"]([^'"]+)['"];$/gm)].map(m=>m[1]).sort();
 assert.deepEqual(imports,['./review-marks.mjs','./scene-ir.mjs']);
});
