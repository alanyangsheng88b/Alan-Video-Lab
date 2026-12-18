import test from 'node:test';
import assert from 'node:assert/strict';
import {parseMIDI,decodeNote,createMidiPerformance,sampleMidi} from './midi.mjs';
import {createDeviceAdapter} from './device-events.mjs';
test('real SMF event stream respects PPQ timing, two simultaneous pitches and note-offs',()=>{
 const events=parseMIDI(sampleMidi);
 assert.deepEqual(events.map(e=>[e.time,e.note,e.velocity]),[[0,52,96],[0,64,84],[.25,52,0],[.25,64,0],[.375,67,112],[.625,67,0]]);
 assert.deepEqual(decodeNote([0x82,64,99]),{channel:2,note:64,velocity:0});
 assert.equal(decodeNote([176,64,127]),null);
 const bad=sampleMidi.slice();bad[21]=250;
 assert.throws(()=>parseMIDI(bad));
});
test('pitch, velocity and note-off actually drive different hand and finger bindings',()=>{
 const offsets={};let time=1;
 const midi=createMidiPerformance({setBones(v){Object.assign(offsets,v)}},()=>time);
 midi.event({note:52,velocity:40,channel:0});
 const first=midi.frame();assert.ok(first.left>0);assert.equal(first.right,0);
 midi.event({note:64,velocity:120,channel:0});
 const chord=midi.frame();assert.equal(chord.active,2);assert.ok(chord.right>chord.left);
 assert.ok(Object.keys(offsets).some(k=>/^LeftHand.+[1-3]$/.test(k)&&offsets[k]));
 assert.ok(Object.keys(offsets).some(k=>/^RightHand.+[1-3]$/.test(k)&&offsets[k]));
 midi.event({note:64,velocity:0,channel:0});time+=.2;
 assert.equal(midi.frame().right,0);
 midi.reset();assert.ok(Object.entries(offsets).filter(([k])=>/[1-3]$/.test(k)).every(([,v])=>v===null));
});
test('structured device events route temperature and reject malformed or stale inputs',()=>{
 const changes=[];
 const receive=createDeviceAdapter(e=>changes.push(e));
 const event={schema:'alan.device.event/1',deviceId:'RDK01',sequence:4,metric:'temperature',unit:'C',value:68};
 assert.equal(receive(event).mode,3);assert.equal(changes[0].temperature,68);
 assert.throws(()=>receive({...event,value:12}),/乱序|重复/);
 assert.throws(()=>receive({...event,sequence:5,unit:'F'}),/无效/);
 assert.equal(receive({...event,sequence:6,value:49}).mode,2);
});
