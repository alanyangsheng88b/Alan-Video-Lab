import {test} from 'node:test';
import assert from 'node:assert/strict';
import {prepareEditableProject,PROJECT_SCHEMA,readProjectEnvelope} from '../src/project-document.mjs';
const clip=(id,name,start,track=4)=>({id,name,start,duration:2,offset:0,kind:'text',track,text:name});
const project=clips=>({projectSchema:PROJECT_SCHEMA,ratio:'16:9',fps:30,clips});
const names=Object.freeze({});

for(const schema of [true,false])for(const track of [4,3]){
 test(`duplicate clip ID refused: ${schema?'versioned':'legacy'} / ${track===4?'same':'different'} rails`,()=>{
  const input=project([clip('same','第一句',0),clip('same','第二句',2,track)]);
  if(!schema)delete input.projectSchema;
  const original=structuredClone(input);
  assert.throws(()=>prepareEditableProject(input,names),/片段|标识|ID|身份|重复/);
  assert.deepEqual(input,original);
 });
}

test('distinct clip IDs remain valid even with identical labels and adjacent positions',()=>{
 const input=project([clip('a','相同标题',0),clip('b','相同标题',2)]);
 const parsed=prepareEditableProject(input,names);
 assert.deepEqual(parsed.clips,input.clips);
 assert.deepEqual(readProjectEnvelope(input).clips,input.clips);
});

test('envelope-only inspection preserves duplicates; editable preflight rejects them',()=>{
 const raw=project([clip('same','第一句',0),clip('same','第二句',1)]);
 const before=structuredClone(raw);
 assert.deepEqual(readProjectEnvelope(raw).clips,raw.clips);
 assert.throws(()=>prepareEditableProject(raw,names),/ID 重复/);
 assert.deepEqual(raw,before);
});

test('existing error categories still take priority over duplicate identity',()=>{
 const raw=project([clip('same','第一句',0),clip('same','第二句',1)]);
 raw.clips[1].duration=0;
 assert.throws(()=>prepareEditableProject(raw,names),/片段格式无效/);
});

test('overlapping clips with distinct IDs and identical labels remain valid in legacy and versioned projects',()=>{
 for(const schema of [true,false]){
  const raw=project([clip('a','同名',0),clip('b','同名',1)]);
  if(!schema)delete raw.projectSchema;
  assert.deepEqual(prepareEditableProject(raw,names).clips,raw.clips);
 }
});

// An older numeric ID and a string ID can map to the same DOM data attribute.
test('mixed numeric and string IDs cannot share a rendered clip identity',()=>{
 for(const schema of [true,false]){
  const raw=project([clip(1,'数字',0),clip('1','字符串',2)]);
  if(!schema)delete raw.projectSchema;
  const before=structuredClone(raw);assert.throws(()=>prepareEditableProject(raw,names),/ID 重复/);assert.deepEqual(raw,before);
 }
});
test('unique legacy numeric ID stays unchanged',()=>{
 const raw=project([clip(1,'数字',0),clip('2','字符串',2)]);delete raw.projectSchema;
 assert.deepEqual(prepareEditableProject(raw,names).clips,raw.clips);
});
