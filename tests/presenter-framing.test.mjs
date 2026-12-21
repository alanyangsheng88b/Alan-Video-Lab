import {test} from 'node:test';
import assert from 'node:assert/strict';
import {adjustPresenterFraming} from '../src/presenter-placement.mjs';
import {sampleTake,validateTake} from '../src/motion-controller.mjs';

const yawShift=Math.PI/12;
const make=()=>({presenter:{asset:'alan',position:[-1.35,0,0],height:1.65,yaw:3.1,face:{speech:[{start:0}]},
 take:[{time:0,position:[-1.35,0,0],yaw:3.1,phase:0,mode:'idle',actionTime:0},
 {time:1,position:[-.8,0,0],yaw:-3.1,phase:1,mode:'idle',actionTime:1}],boneTracks:[{joint:'Head'}]},camera:{follow:'off'}});
test('rotates authored and sampled headings across wrap while preserving all recorded positions',()=>{
 const ir=make(),edited=adjustPresenterFraming(ir,'yaw',1);
 assert.equal(edited.presenter.yaw,edited.presenter.take[0].yaw);
 assert.deepEqual(validateTake(edited.presenter.take,4),edited.presenter.take);
 const rad=a=>Math.atan2(Math.sin(a),Math.cos(a));
 for(const t of [0,.5,1]){
  const a=sampleTake(ir.presenter.take,t),b=sampleTake(edited.presenter.take,t);
  assert.deepEqual(a.position,b.position);
  assert(Math.abs(rad(b.yaw-a.yaw)-yawShift)<1e-10);
 }
 for(const x of [edited.presenter,...edited.presenter.take])delete x.yaw;
 const expected=make();for(const x of [expected.presenter,...expected.presenter.take])delete x.yaw;
 assert.deepEqual(edited,expected);assert.deepEqual(ir,make());
});
test('scales character height alone and rejects invalid or out-of-range actions',()=>{
 const ir=make(),expected=make();expected.presenter.height*=1.1;
 assert.deepEqual(adjustPresenterFraming(ir,'height',1),expected);
 assert.throws(()=>adjustPresenterFraming(ir,'height',0),/有效/);
 assert.throws(()=>adjustPresenterFraming(ir,'speed',1),/有效/);
 ir.presenter.height=8;
 assert.throws(()=>adjustPresenterFraming(ir,'height',1),/范围/);
 assert.equal(ir.presenter.height,8);
});
