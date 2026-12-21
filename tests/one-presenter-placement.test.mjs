import {test} from 'node:test';
import assert from 'node:assert/strict';
import {canNudgePaintedPresenter,nudgePresenterPlacement} from '../src/presenter-placement.mjs';
import {validateTake} from '../src/motion-controller.mjs';
test('direct actor position change translates recorded positions and nothing else',()=>{
 const actor={presenter:{asset:'reviewed',position:[0,1,2],face:{clips:[{preset:'smile'}]},take:[{time:0,position:[3,2,1],yaw:.3,phase:0,mode:'idle',actionTime:0}]},objects:[{id:'scene-object'}]};
 const result=nudgePresenterPlacement(actor,0,.1),expected=structuredClone(actor);
 expected.presenter.position[0]=.1;expected.presenter.take[0].position[0]=3.1;
 assert.deepEqual(result,expected);assert.deepEqual(actor.presenter.position,[0,1,2]);
 assert.deepEqual(validateTake(result.presenter.take,4),result.presenter.take);
 assert.deepEqual(nudgePresenterPlacement(result,0,-.1),actor);
});
test('does not clamp or partially modify an over-limit trajectory',()=>{
 const actor={presenter:{position:[0,0,0],take:[{position:[30,0,0]}]}},before=structuredClone(actor);
 assert.throws(()=>nudgePresenterPlacement(actor,0,.1),/范围/);
 assert.throws(()=>nudgePresenterPlacement(actor,3,.1),/方向/);
 assert.deepEqual(actor,before);
});

test('a pending seek or replacement actor cannot act on the previously painted sample',()=>{
 const actor={ir:{presenter:{}}};
 const stamp={project:1,revision:14,model:2,time:0,width:1280,height:720};
 const committed={actor,ir:actor.ir,stamp};
 assert.equal(canNudgePaintedPresenter(committed,actor,stamp,'0'),true);
 for(const change of [{time:1},{revision:15},{model:3},{project:2},{width:960}])
  assert.equal(canNudgePaintedPresenter(committed,actor,{...stamp,...change},'0'),false);
 assert.equal(canNudgePaintedPresenter(committed,{...actor},stamp,'0'),false);
 assert.equal(canNudgePaintedPresenter(committed,actor,stamp,undefined),false);
 actor.ir={presenter:{}};
 assert.equal(canNudgePaintedPresenter(committed,actor,stamp,'0'),false);
});
