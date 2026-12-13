import assert from 'node:assert/strict';
import test from 'node:test';
import {geometryServiceOrigin} from '../src/sculta-access.mjs';

test('isolated Hybrid preview may call exactly the expected geometry host',()=>{
 const expected='https://alan-hybrid-cinematic-geometry.alanyangsheng88b.chatgpt.site';
 assert.equal(geometryServiceOrigin(expected),expected);
 assert.equal(geometryServiceOrigin('https://alan-cad-pro-geometry.alanyangsheng88b.chatgpt.site'),'https://alan-cad-pro-geometry.alanyangsheng88b.chatgpt.site');
 for(const unsafe of ['',undefined,'http://'+expected.slice(8),expected+'/',expected+'.example',expected+'/api/sculta/generate',expected+'@example.com','https://example.com']) {
  assert.equal(geometryServiceOrigin(unsafe),'');
 }
});
