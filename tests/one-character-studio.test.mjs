import test from 'node:test';
import assert from 'node:assert/strict';
import {characterTake,updateCostume,galleryPage} from '../src/character-take.mjs';
import {v11Poses,v11Actions} from '../src/v11-acting.mjs';
import {facePresets} from '../src/face-expressions.mjs';
import {validateScene} from '../src/scene-ir.mjs';
import {faceSegmentWeight} from '../src/face-pro-segments.mjs';

const draft={duration:4,speed:1,acting:null,expression:null,intensity:1,wardrobe:{},shot:'wide',
 light:{studio:true,shadow:true,exposure:1.1,environment:.4,lut:'neutral'}};

test('the character editor compiles each real gallery tile at default, brief and retimed durations',()=>{
 for(const acting of [null,...v11Poses.map(p=>({pose:p.id})),...v11Actions.map(p=>({action:p.id}))]){
  for(const [duration,speed,expression] of [[4,1,null],[1,.25,'wink'],[7.5,1.65,'laugh'],[12,2,'smile']]){
   const ir=characterTake({...draft,acting,duration,speed,expression});
   assert.equal(ir.duration,duration);
   assert.ok(ir.presenter.take.length>1);
   assert.equal(ir.camera.shot,'wide');
   assert.equal(ir.cinema.lut,'neutral');
   if(expression)assert.equal(ir.presenter.face.clips[0].preset,expression);
  }
 }
});

test('all core face thumbnails are sampled at the authored maximum; a wink releases early',()=>{
 for(const {id} of facePresets){
  const {presenter:{face}}=characterTake({...draft,expression:id,intensity:.76});
  const clip=face.clips[0];
  assert.equal(clip.preset,id);
  assert.equal(faceSegmentWeight(clip,id==='wink'?.36:.88),.76);
  assert.equal(faceSegmentWeight(clip,0),0);
  assert.equal(faceSegmentWeight(clip,id==='wink'?1:draft.duration),0);
 }
});

test('wardrobe, face, movement and camera survive a scene round trip without mutating earlier drafts',()=>{
 const capOff=updateCostume(draft.wardrobe,'cap','off');
 const wardrobe=updateCostume(capOff,'rightShoe','studio');
 const ir=characterTake({...draft,acting:{action:'explain'},expression:'happy',wardrobe,shot:'close'});
 const out=validateScene(JSON.parse(JSON.stringify(ir)));
 assert.deepEqual(out.presenter.wardrobe,wardrobe);
 assert.equal(out.presenter.face.clips[0].preset,'happy');
 assert.equal(out.camera.shot,'close');
 assert.deepEqual(updateCostume(wardrobe,'rightShoe','original'),capOff);
 assert.deepEqual(draft.wardrobe,{});
});

test('gallery paging includes the last gesture without a duplicate or an empty trailing page',()=>{
 for(const list of [v11Poses,v11Actions,facePresets]){
  const all=[];
  for(let i=0;i<galleryPage(list,0).pages;i++)all.push(...galleryPage(list,i).items);
  assert.deepEqual(all,list);
  assert.ok(galleryPage(list,999).items.length);
 }
});

test('jaw inspection writes real SceneIR controls without replacing the selected expression',()=>{
 const normal=characterTake({...draft,expression:'laugh',intensity:.7});
 const authored=characterTake({...draft,expression:'laugh',intensity:.7,jaw:.64});
 assert.deepEqual(authored.presenter.face.clips,normal.presenter.face.clips);
 assert.deepEqual(authored.presenter.face.controls.jawOpen,[{time:0,value:.64}]);
 assert.equal(normal.presenter.face.controls,undefined);
 assert.throws(()=>characterTake({...draft,jaw:1.1}));
});
