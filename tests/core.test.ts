import test from 'node:test';import assert from 'node:assert/strict';import {active,localTime,split,rcCharge,recipe,template,type Clip} from '../src/core';
const c:Clip={id:'a',track:1,kind:'scene',name:'MOS',start:2,duration:8,offset:1};
test('timeline boundary and split preserve source position',()=>{assert.equal(active(c,10),false);assert.equal(localTime(c,5),4);const [a,b]=split(c,5);assert.equal(a.duration,3);assert.equal(b.offset,4);assert.equal(b.duration,5)});
test('RC at one time constant',()=>assert.ok(Math.abs(rcCharge(2,1000,.002,5)-5*(1-Math.exp(-1)))<1e-9));
test('recipe clamps and rejects arbitrary code',()=>{assert.equal(template('Buck 降压'),'buck');assert.equal(recipe({scene:'mosfet',duration:999}).duration,60);assert.throws(()=>recipe({scene:'eval'}))});

import {rcCycle,mosState,buckState,snapTime,fadeAt,endTime} from '../src/core';
test('RC continuity, signed discharge and time constant',()=>{const r=rcCycle(10,1000,.002,5);assert.equal(r.charging,false);assert.ok(r.current<0);assert.ok(Math.abs(r.voltage-5*(1-Math.exp(-5)))<1e-8)});
test('MOS cutoff and ideal buck ratio',()=>{assert.equal(mosState(0,5,2.5,5).ids,0);assert.ok(mosState(Math.PI/1.2,5,2.5,5).ids>0);assert.equal(buckState(0,12,.25).vout,3)});
test('snap, fades and short project duration',()=>{assert.equal(snapTime(2.04,[2],.1),2);assert.equal(fadeAt(.25,2,1,0),.25);assert.equal(endTime([{...c,start:0,duration:1}]),1)});

test('split preserves only outer visual fades and exact source position',()=>{
 const faded={...c,fadeIn:1,fadeOut:2};
 const [left,right]=split(faded,5);
 assert.equal(left.fadeIn,1);assert.equal(left.fadeOut,0);
 assert.equal(right.fadeIn,0);assert.equal(right.fadeOut,2);
 assert.equal(fadeAt(left.duration,left.duration,left.fadeIn,left.fadeOut),1);
 assert.equal(fadeAt(0,right.duration,right.fadeIn,right.fadeOut),1);
 assert.equal(right.offset,4);assert.equal(faded.fadeOut,2);assert.equal(faded.fadeIn,1);
 const [short,rest]=split({...faded,fadeIn:4,fadeOut:7},2.5);
 assert.equal(short.fadeIn,.5);assert.equal(short.fadeOut,0);assert.equal(rest.fadeOut,7);assert.equal(rest.fadeIn,0);
 assert.equal(fadeAt(.5,.5,short.fadeIn,short.fadeOut),1);
 const [unchanged]=split(c,5);assert.equal(Object.hasOwn(unchanged,'fadeIn'),false);
});
