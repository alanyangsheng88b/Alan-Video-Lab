import test from 'node:test';import assert from 'node:assert/strict';import {active,localTime,split,rcCharge,recipe,template,type Clip} from '../src/core';
const c:Clip={id:'a',track:1,kind:'scene',name:'MOS',start:2,duration:8,offset:1};
test('timeline boundary and split preserve source position',()=>{assert.equal(active(c,10),false);assert.equal(localTime(c,5),4);const [a,b]=split(c,5);assert.equal(a.duration,3);assert.equal(b.offset,4);assert.equal(b.duration,5)});
test('RC at one time constant',()=>assert.ok(Math.abs(rcCharge(2,1000,.002,5)-5*(1-Math.exp(-1)))<1e-9));
test('recipe clamps and rejects arbitrary code',()=>{assert.equal(template('Buck 降压'),'buck');assert.equal(recipe({scene:'mosfet',duration:999}).duration,60);assert.throws(()=>recipe({scene:'eval'}))});
