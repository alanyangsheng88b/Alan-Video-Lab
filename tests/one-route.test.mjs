import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
// The router is plain JS with no runtime DOM at evaluation, except its CSS import.
const source=(await readFile(new URL('../src/one-workspace.js',import.meta.url),'utf8')).replace(/^import '\.\/one-workspace\.css';\s*/,'');
const {editorRoute,draftPlacement}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
test('single native entry covers direct and old production links without a route jump',()=>{
 for(const q of ['?studio=editor','?studio=production','?studio=editor&workspace=local'])assert.equal(editorRoute(q),'native');
 assert.equal(editorRoute('?',true),'native');
 assert.equal(editorRoute('?studio=face',true),'other');
 assert.equal(editorRoute('?studio=motions',true),'other');
 assert.equal(editorRoute('?studio=legacy-production',true),'legacy');
});
test('existing projects default to append rather than destructive replace',()=>{
 assert.deepEqual(draftPlacement(0,{}),{placement:'replace',ratio:'16:9',fps:30});
 assert.deepEqual(draftPlacement(17,{ratio:'9:16',fps:60}),{placement:'append',ratio:'9:16',fps:60});
});
