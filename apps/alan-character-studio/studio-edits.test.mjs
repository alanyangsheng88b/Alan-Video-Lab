import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseStudioEdit,createStudioHistory} from './studio-edits.mjs';
test('scoped Chinese commands never silently switch to a remote or arbitrary action',()=>{
 assert.deepEqual(parseStudioEdit(' 把上衣换成夹克。 '),{channel:'outfit',part:'top',value:'jacket'});
 assert.deepEqual(parseStudioEdit('恢复橙色斜挎包'),{channel:'outfit',part:'bag',value:'on'});
 assert.deepEqual(parseStudioEdit('锁定服装'),{channel:'outfitLock',value:true});
 assert.throws(()=>parseStudioEdit('把照片发给第三方生成'),/还不支持/);
});
test('local state history supports undo, redo, de-duplication and branch updates',()=>{
 const h=createStudioHistory({outfit:{top:'auto'}},3);
 const a={outfit:{top:'jacket'}};
 assert.ok(h.push(a));a.outfit.top='hoodie';
 assert.equal(h.current.outfit.top,'jacket');assert.equal(h.undo().outfit.top,'auto');
 assert.equal(h.redo().outfit.top,'jacket');h.undo();
 h.push({outfit:{top:'hoodie'}});assert.ok(!h.canRedo);
 assert.ok(!h.push({outfit:{top:'hoodie'}}));
});

test('portable local recipe sanitizes arbitrary metadata without storing photo or geometry',async()=>{
 const {normalizeStudioRecipe}=await import('./studio-edits.mjs');
 assert.deepEqual(normalizeStudioRecipe({outfit:['jacket','shorts','on'],locked:true,photo:'blob:should-not-persist',
  edits:{colors:{hair:'#123456',shirt:'url(https://bad.invalid)'},visibility:{hair:false,teeth:true,shirt:'true'}}}),
 {outfit:['jacket','shorts','on'],locked:true,edits:{colors:{hair:'#123456'},visibility:{hair:false}}});
 assert.throws(()=>normalizeStudioRecipe({outfit:['evil','auto','auto']}),/无效/);
});
