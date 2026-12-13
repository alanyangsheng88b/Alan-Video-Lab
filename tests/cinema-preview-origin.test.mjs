import assert from 'node:assert/strict';
import test from 'node:test';
import {geometryServiceOrigin} from '../src/sculta-access.mjs';

test('Cinema Pro uses a fixed owner-private geometry host and not an arbitrary URL',()=>{
 const host='https://alan-cinematic-rendering-geometry.alanyangsheng88b.chatgpt.site';
 assert.equal(geometryServiceOrigin(host),host);
 for(const value of [host+'/',host+'@sample.test',host+'.sample.test',host+'?mode=foo','http:'+host.slice(6),'https://sample.test',undefined])assert.equal(geometryServiceOrigin(value),'');
 for(const prev of ['https://alan-hybrid-cinematic-geometry.alanyangsheng88b.chatgpt.site','https://alan-cad-pro-geometry.alanyangsheng88b.chatgpt.site'])assert.equal(geometryServiceOrigin(prev),prev);
});
