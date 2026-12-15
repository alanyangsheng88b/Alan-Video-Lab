import {test} from 'node:test';
import assert from 'node:assert/strict';
import {recommendAvatar} from './studio-recommendation.mjs';
import {parseFidelityEdit} from './studio-fidelity-edit.mjs';
test('four recommendations target actual generator knobs and constrain small devices',()=>{
 const device={cores:10,ram:12,width:1080,height:1600};
 const four=['quick','motion','fidelity','quality'].map(p=>recommendAvatar(p,device));
 assert.deepEqual(four.map(r=>r.quality),['low','medium','high','ultra']);
 assert.deepEqual(four.map(r=>r.textureSize),[0,0,1024,2048]);
 assert.equal(recommendAvatar('quality',{coarse:true,cores:8}).quality,'medium');
 assert.equal(recommendAvatar('quality',{...device,width:320}).textureSize,512);
 assert.equal(recommendAvatar('quality',{...device,width:320}).quality,'high');
});
test('local natural phrasing maps to a single bounded anatomical region',()=>{
 assert.deepEqual(parseFidelityEdit('眼睛再大一点。',{face:{eyeWidth:.2,eyeOpen:.6}}).scope,'face');
 assert.ok(parseFidelityEdit('刘海不要遮住眼睛',{hair:{fringe:.75}}).patch.hair.fringe<.75);
 assert.ok(parseFidelityEdit('裤子再宽松一点').patch.clothing.pantWidthScale>1);
 assert.equal(parseFidelityEdit('恢复原图衣服的颜色和图案'),null);
 assert.equal(parseFidelityEdit('上传我的原图给第三方'),null);
});
