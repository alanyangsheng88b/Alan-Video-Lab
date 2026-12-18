import {test} from 'node:test';
import assert from 'node:assert/strict';
import {validateScene} from '../../src/scene-ir.mjs';
import {RELEASE} from '../../packages/alan-character-core/index.mjs';
import {v11Actions, v11Poses} from '../../src/v11-acting.mjs';
import {facePresets} from '../../src/face-expressions.mjs';
import {appFromQuery, projectForVideoLab, shots, shotAt, devices, duration, melody, beatAt, noteHz, inheritedLook} from './scenarios.mjs';

test('every cue uses an authored action or pose and a real facial preset', () => {
  for(const cue of [...shots,...devices]){
    assert.ok(cue.action ? v11Actions.some(a=>a.id===cue.action) : v11Poses.some(a=>a.id===cue.pose));
    assert.ok(facePresets.some(p=>p.id===cue.face));
  }
  assert.equal(appFromQuery('?app=iot'), 'iot');
  assert.equal(appFromQuery('?app=airharp'), 'airharp');
  assert.equal(appFromQuery('?app=constructor'), 'video');
  assert.equal(appFromQuery('?app=https://example.com/'), 'video');
});
test('video cuts and terminal frame have unambiguous half-open boundaries',()=>{
  assert.equal(duration,12);
  assert.deepEqual(shotAt(-1),{index:0,seconds:0});
  assert.deepEqual(shotAt(3.99),{index:0,seconds:3.99});
  assert.deepEqual(shotAt(4),{index:1,seconds:0});
  assert.deepEqual(shotAt(8),{index:2,seconds:0});
  assert.deepEqual(shotAt(duration),{index:2,seconds:4});
  assert.deepEqual(shotAt(Infinity),{index:0,seconds:0});
});
test('native Video Lab project is validated SceneIR, not a dump of editor state',()=>{
  const p = JSON.parse(JSON.stringify(projectForVideoLab({cap:false,shirt:'studio',leftShoe:'off',rightShoe:true,extra:'oops'})));
  assert.equal(p.clips.length,3);
  assert.equal(p.ratio,'16:9');assert.equal(p.fps,30);
  assert.equal(new Set(p.clips.map(c=>c.id)).size,3);
  for(const [i,c] of p.clips.entries()){
    assert.equal(c.start,i*4);assert.equal(c.duration,4);
    assert.equal(c.track,1);assert.equal(c.kind,'scene');assert.equal(c.scene,'generated');assert.equal(c.offset,0);
    const ir=validateScene(c.ir);
    assert.equal(ir.duration,c.duration);
    assert.deepEqual(ir.presenter.wardrobe,{cap:'off',shirt:'studio',leftShoe:'off'});
    assert.ok(ir.presenter.take.length>1);
    assert.equal(ir.presenter.face.clips[0].preset,shots[i].face);
  }
  assert.doesNotMatch(JSON.stringify(p),/https?:|\.glb|\/private\/|oops/);
});
test('cross-page look does not import locations, credentials, arbitrary channels or project code',()=>{
  assert.deepEqual(inheritedLook('unparseable'),null);
  assert.deepEqual(inheritedLook('{"quality":"https://example.com/"}'),null);
  assert.equal(inheritedLook(JSON.stringify({...RELEASE,quality:'medium',assetVersion:'12.0.0'})), null);
  assert.equal(inheritedLook(JSON.stringify({quality:'medium'})), null);
  assert.deepEqual(inheritedLook(JSON.stringify({...RELEASE,quality:'medium',wardrobe:{cap:false,shirt:'studio',other:1},root:null,assets:'x'})), {quality:'medium',wardrobe:{cap:false,shirt:'studio'}});
  assert.deepEqual(inheritedLook(JSON.stringify({...RELEASE,quality:'low',wardrobe:{cap:true,rightShoe:false}})), {quality:'low',wardrobe:{cap:true,rightShoe:false}});
});
test('audio-clock beat/tone/hand timing supports all 8 steps, retimes and loops',()=>{
  assert.equal(melody.length,8);
  assert.equal(noteHz(69),440);assert.equal(noteHz(81),880);
  assert.deepEqual(beatAt(0),{index:0,phase:0,cycle:0});
  assert.deepEqual(beatAt(7.5),{index:7,phase:.5,cycle:0});
  assert.deepEqual(beatAt(8.25),{index:0,phase:.25,cycle:1});
  assert.deepEqual(beatAt(-1),{index:0,phase:0,cycle:0});
});

import {createHarp} from './harp.mjs';
test('audio scheduler follows context time, cancels voices on pause and shares phase on BPM changes',async()=>{
  let starts=0,closes=0,live=0;
  const ctx={
    state:'running',currentTime:0,
    createOscillator:()=>({frequency:{},connect(){},start(){starts++;live++},stop(when){if(when==null)live--},disconnect(){}}),
    createGain:()=>({gain:{setValueAtTime(){},exponentialRampToValueAtTime(){}},connect(){},disconnect(){}}),
    async close(){closes++}
  };
  const player=createHarp(()=>ctx);
  try{
    await player.play();
    assert.equal(starts,2);assert.equal(live,2);
    ctx.currentTime=30/104;
    assert.equal(player.beat,.5);
    player.setTempo(120);
    assert.equal(player.beat,.5);
    ctx.currentTime+=.25;
    assert.equal(player.beat,1);
    player.pause();
    assert.equal(live,0);ctx.currentTime+=2;assert.equal(player.beat,1);
    player.toggle(1);assert.equal(player.pattern[1],false);
    await player.play();assert.equal(live,0);
    player.reset();assert.equal(player.beat,0);assert.ok(player.pattern.every(Boolean));
  }finally{player.dispose()}
  assert.equal(closes,1);
});
