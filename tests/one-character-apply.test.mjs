import test from 'node:test';
import assert from 'node:assert/strict';
import {characterTake,applyCharacterEdits} from '../src/character-take.mjs';
import {validateScene} from '../src/scene-ir.mjs';

function scene(){
 const base=characterTake({duration:6,speed:1,acting:{action:'explain'},wardrobe:{cap:'off',leftShoe:'studio'}});
 base.presenter.face={
  blink:true,gaze:.45,speech:[{time:0,value:.8},{time:5,value:.25}],
  visemes:[{time:0,value:[.45,.4,.6,0,0,0]}],
  arkitTrack:{channels:['noseSneerLeft'],keys:[{time:0,value:[.33]}]},
  clips:[{id:'authored',preset:'smug',group:'brows',start:.4,duration:2,entry:.15,exit:.22,intensity:.9}]
 };
 base.captions=[{start:0,end:4,text:'器件封装'}];
 return validateScene(base);
}

test('character inspector only changes selected outfit and the new expression layer',()=>{
 const before=scene(),snap=structuredClone(before);
 const draft={wardrobe:{leftShoe:'studio',shirt:'studio'},expression:'smile',intensity:.72,entry:.25,exit:.41};
 const next=applyCharacterEdits(before,draft),expected=structuredClone(before);
 expected.presenter.wardrobe=draft.wardrobe;
 expected.presenter.face.clips.push({id:'character-pose',preset:'smile',group:'all',start:0,duration:6,entry:.25,exit:.41,intensity:.72});
 assert.deepEqual(next,expected);assert.deepEqual(before,snap);
 const again=applyCharacterEdits(next,{expression:'wink',intensity:1});
 assert.equal(again.presenter.face.clips.length,2);
 assert.equal(again.presenter.face.clips.at(-1).preset,'wink');
 assert.deepEqual(again.presenter.face.clips[0],before.presenter.face.clips[0]);
 assert.deepEqual(again.presenter.wardrobe,draft.wardrobe);
});

test('native action merge keeps duration, camera, captions, objects, voice, prior face edits and grasp targets intact',()=>{
 const before=scene(),copy=structuredClone(before);
 const next=applyCharacterEdits(before,{acting:{pose:'welcome'},speed:1});
 assert.deepEqual(before,copy);
 assert.notDeepEqual(next.presenter.take,before.presenter.take);
 assert.deepEqual({...next,presenter:null},{...before,presenter:null});
 for(const key of ['face','target','targets','position','yaw','height','wardrobe'])assert.deepEqual(next.presenter[key],before.presenter[key]);
});

test('no-op keeps original data, facial controls protect captured curves and unsupported targets are refused',()=>{
 const source=scene();assert.deepEqual(applyCharacterEdits(source,{}),source);
 assert.throws(()=>applyCharacterEdits({...source,presenter:undefined},{acting:{action:'walk'}}));
 assert.throws(()=>applyCharacterEdits(source,{expression:'smile',intensity:5}));
 assert.throws(()=>applyCharacterEdits(source,{jaw:.6}),/口型/);
 const take=characterTake({duration:2,speed:1,expression:'surprised',intensity:.7,wardrobe:{},entry:1.5,exit:1.5});
 const item=take.presenter.face.clips[0];assert.equal(item.entry+item.exit,2);
 assert.deepEqual(applyCharacterEdits(take,{jaw:.4}).presenter.face.controls.jawOpen,[{time:0,value:.4}]);
});

test('intensity edits retain the authored timeline position, order and regional mask',()=>{
 const source=scene(),face=source.presenter.face;
 face.clips.unshift({id:'character-pose',preset:'smile',group:'mouth',start:1,duration:1.4,entry:.1,exit:.22,intensity:.5});
 const expected=structuredClone(source);
 expected.presenter.face.clips[0].intensity=.6;
 const updated=applyCharacterEdits(source,{expression:'smile',intensity:.6,entry:.1,exit:.22});
 assert.deepEqual(updated,expected);
 const capture=characterTake({duration:4,speed:1,wardrobe:{}});
 capture.presenter.face.controls={jawOpen:[{time:.5,value:.25}]};
 assert.throws(()=>applyCharacterEdits(capture,{jaw:.1}),/口型/);
});
