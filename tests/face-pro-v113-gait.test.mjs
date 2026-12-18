import test from 'node:test';
import assert from 'node:assert/strict';
import {characterTake} from '../src/character-take.mjs';
import {sampleTake} from '../src/motion-controller.mjs';
import {validateScene} from '../src/scene-ir.mjs';

function walk(options={}){
 return characterTake({acting:{action:'walk'},duration:4,speed:1,stride:1,wardrobe:{},shot:'wide',...options});
}

test('Alan walk: moving forward at a controlled cadence and step length survives SceneIR roundtrip',()=>{
 const take=walk().presenter.take,short=walk({stride:.75}).presenter.take,brisk=walk({speed:1.35}).presenter.take;
 const distance=t=>t.at(-1).position[2]-t[0].position[2];
 assert.ok(distance(take)>1.8,'full step length, not a 0.92-unit compressed shuffle');
 assert.ok(take.every(k=>k.yaw===0),'actor faces travel direction');
 assert.ok(Math.abs(distance(short)/distance(take)-.75)<1e-5);
 assert.deepEqual(short.map(k=>k.phase),take.map(k=>k.phase));
 assert.ok(brisk.at(-1).phase>take.at(-1).phase&&distance(brisk)>distance(take));
 assert.ok(take[1].position[2]-take[0].position[2] < (take[16].position[2]-take[15].position[2])*.2);
 assert.ok(take.at(-1).position[2]-take.at(-2).position[2] < .01);
 assert.equal(sampleTake(take,.55).gait,'alan-v113');
 assert.deepEqual(validateScene(JSON.parse(JSON.stringify(walk()))),walk());
 assert.throws(()=>walk({stride:NaN}));
});
