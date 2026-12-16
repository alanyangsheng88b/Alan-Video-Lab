// Run on the clean, public distribution before staging any owner-provided data.
import assert from 'node:assert/strict';
import {readFile, access} from 'node:fs/promises';
import {join} from 'node:path';

const root='dist';
const read=path=>readFile(join(root,path),'utf8');
const info=JSON.parse(await read('build-info.json'));
const character=JSON.parse(await read('character-studio/build-info.json'));
assert.equal(character.studio,'alan-character-studio');
assert.equal(character.commit,info.commit);
const editor=await read('index.html');
for(const route of ['character-studio','avatar','examples','portable','reconstruction']){
 const doc=await read(route+'/index.html');
 assert.notEqual(doc,editor,route+' unexpectedly uses the editor fallback');
 assert.doesNotMatch(doc,/chatgpt\.site/);
 const scripts=[...doc.matchAll(/<script[^>]+src="([^"]+)"/g)];
 assert.ok(scripts.length,route+' missing runtime');
 for(const [,src] of scripts){
  const url=new URL(src,'https://video.invalid/'+route+'/');
  assert.equal(url.origin,'https://video.invalid');
  await access(join(root,url.pathname));
  if(route!=='reconstruction')assert.match(url.pathname,/^\/character-studio\/assets\//);
 }
}
await access(join(root,'reconstruction','preview-webgl.mjs'));
await access(join(root,'demo','synthetic-hood.webp'));
await assert.rejects(access(join(root,'private')),{code:'ENOENT'});
console.log('Joined distribution: five local entries, common revision, no private catalog.');
