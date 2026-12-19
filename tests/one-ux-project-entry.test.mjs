import assert from 'node:assert/strict';
import {test} from 'node:test';
import {projectEntry,overviewAccess,hasOverviewRoute} from '../src/ux-project-entry.mjs';
const id='f'.repeat(32);
test('overview route works within static-host subpath and retains identity',()=>{
 const draft=projectEntry('https://example.test/pack/?studio=home&workspace=example&tool=voice&project=x#local',{id,privateActor:true,guide:true});
 assert.equal(draft.pathname,'/pack/');
 assert.ok(hasOverviewRoute(draft.search));
 assert.equal(draft.searchParams.get('project'),id);
 assert.equal(draft.searchParams.get('workspace'),'actor');
 assert.equal(draft.searchParams.get('tool'),null);
 assert.equal(overviewAccess(draft.search,{project:id,exists:false,clipCount:0}),'draft');
});
test('saved, missing, corrupt, unsupported sample and explicit module states differ',()=>{
 for(const [search,input,want] of [
  ['studio=overview&project='+id,{project:id,exists:false},'missing'],
  ['studio=overview&project='+id,{project:id,exists:true},'saved'],
  ['studio=overview&project='+id,{project:id,exists:true,readError:true},'error'],
  ['studio=overview&project=bad',{project:'current',exists:true},'missing'],
  ['studio=overview&workspace=example',{project:'current',exists:true},'missing'],
  ['studio=overview&workspace=example',{project:'example'},'sample']
 ])assert.equal(overviewAccess(search,input),want);
 assert.throws(()=>projectEntry('https://example.test/',{id,view:'editor',moduleId:'not-a-module'}));
 assert.equal(projectEntry('https://example.test/',{id,view:'editor',moduleId:'M05'}).searchParams.get('tool'),'motion-library');
});
