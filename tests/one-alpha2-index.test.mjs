import test from 'node:test';
import assert from 'node:assert/strict';
import {records,recordProject,projectId,projectTitle} from '../src/alpha2-project-index.mjs';
import {sampleMode} from '../src/private-sample.mjs';

test('local summaries store only named slots and newest first',()=>{
 const memory=new Map(),store={getItem:x=>memory.get(x),setItem:(x,v)=>memory.set(x,v)};
 for(let i=0;i<10;i++)recordProject(store,{id:i.toString(16).padStart(32,'0'),title:'工程 '+i,duration:2.5,clips:4,savedAt:i});
 recordProject(store,{id:'current',title:'最新',duration:5,clips:7,savedAt:11,thumbnail:'https://example.com/data',token:'unused'});
 assert.equal(records(store).length,8);
 assert.deepEqual(records(store)[0],{id:'current',title:'最新',duration:5,clips:7,savedAt:11,thumbnail:undefined});
 assert.equal(records(store)[1].title,'工程 9');
 assert.equal(projectId('?project='+('f'.repeat(32))),'f'.repeat(32));
 assert.equal(projectId('?project=../../current'),null);
 assert.equal(projectTitle([{track:4,name:'字幕'},{track:1,kind:'scene',ir:{title:'三相电机'}}]),'三相电机');
});
test('home mode does not install the example timeline into a new project',()=>{
 assert.equal(sampleMode('?studio=home',false),'actor');
 assert.equal(sampleMode('?studio=editor&workspace=actor',false),'actor');
 assert.equal(sampleMode('?studio=editor&workspace=example',true),'example');
 assert.equal(sampleMode('?studio=editor&workspace=local',true),'local');
});
