import test from 'node:test';
import assert from 'node:assert/strict';
import {alpha3Entry,alpha3View,alpha3Href} from '../src/alpha3-route.mjs';
test('Alpha 3 is default only at bare site root; explicit editor and specialized legacy routes survive',()=>{
 assert.equal(alpha3Entry(''),true);
 assert.equal(alpha3Entry('?studio=editor'),false);
 assert.equal(alpha3Entry('?studio=face&layout=alpha3'),false);
 assert.equal(alpha3Entry('?studio=editor&layout=alpha3'),true);
 assert.equal(alpha3Entry('?layout=alpha2'),false);
});
test('workbench path accepts only named IDs and leaves project options untouched',()=>{
 assert.equal(alpha3View('?tool=hello'), 'editing');
 assert.equal(alpha3View('?tool=motion'), 'motion');
 const current='https://lab.test/?studio=editor&workspace=example&flow=guide#test';
 const next=alpha3Href(current,'character');
 assert.equal(next.searchParams.get('workspace'),'example');
 assert.equal(next.searchParams.get('flow'),'guide');
 assert.equal(next.searchParams.get('layout'),'alpha3');
 assert.equal(next.searchParams.get('tool'),'character');
 assert.equal(next.hash,'#test');
 assert.equal(alpha3Href(next.href,'editing').searchParams.has('tool'),false);
 assert.throws(()=>alpha3Href(current,'/outside'),/工作台/);
});
test('new catalog keys retain the same project',()=>{
 const from='https://lab.test/?studio=editor&layout=alpha3&project='+'a'.repeat(32);
 for(const key of ['motion-library','templates','tasks']){
  const next=alpha3Href(from,key);
  assert.equal(alpha3View(next.search),key);
  assert.equal(next.searchParams.get('project'),'a'.repeat(32));
 }
});
