import test from 'node:test';
import assert from 'node:assert/strict';
import {createMotionLibraryCommands,motionStart,validateMotionSettings} from '../src/motion-library-commands.mjs';

const opts={scene:'lab',motion:'wave',duration:3,speed:1.25,loop:true,startPose:'idle',endPose:'show',color:'#123456',sequence:['wave','point']};
test('motion library validates a closed vocabulary and does not accept caller-controlled source assets',()=>{
 assert.deepEqual(validateMotionSettings(opts),opts);
 for(const invalid of [{motion:'video'}, {color:'url(https://evil.invalid)'}, {duration:NaN}, {startPose:'hold'}, {loop:1}, {speed:100}, {sequence:['wave',null]}, {duration:1}, {duration:2.222}, {photo:{}}, {sequence:Array(4)}])assert.throws(()=>validateMotionSettings({...opts,...invalid}));
});
test('first whole-frame gap reserves both scene and actor tracks but ignores untouched audio',()=>{
 const rows=[{track:1,start:0,duration:2.01},{track:7,start:3,duration:4},{track:5,start:0,duration:40}];
 assert.equal(motionStart(rows,0,30,2),210);
 assert.equal(motionStart(rows,0,30,.9),61);
 assert.equal(motionStart(rows,240,30,2),240);
 assert.throws(()=>motionStart(rows,108000,30,2),/时长/);
});
test('library plans without mutating, inserts atomically, and undoes/redoes on the same ledger',()=>{
 const s={epoch:0,project:1,frame:0,selected:null,fps:30,locked:new Set(),muted:new Set(),blocked:false,clips:[{id:'keep',track:1,start:0,duration:2}]};
 const before=s.clips.slice(), future=[];let nonce=0;
 const api=createMotionLibraryCommands({read:()=>s,makeParts:()=>({backdrop:{title:'实验室'},actor:{title:'挥手'}}),id:()=>String(++nonce),
  commit:(batch)=>{s.epoch++;s.clips.push(...batch)},
  shift:op=>{s.epoch++;if(op==='undo')future.push(...s.clips.splice(1));else s.clips.push(...future.splice(0))}
 });
 const prepare=()=>api.plan({revision:api.describe().revision,op:'insert',settings:opts});
 const plan=prepare();assert.deepEqual(s.clips,before);assert.equal(plan.start,2);assert.equal(plan.moved,true);
 s.frame=1;assert.throws(()=>api.apply(plan.token),/过期/);
 let next=prepare();s.locked.add(7);assert.throws(()=>api.apply(next.token),/解锁/);s.locked.clear();
 next=prepare();const {clipIds,revision}=api.apply(next.token);assert.equal(clipIds.length,2);
 assert.deepEqual(s.clips.slice(1).map(c=>[c.track,c.start,c.duration,c.name]),[[1,2,3,'实验室'],[7,2,3,'挥手']]);
 assert.equal(s.clips[0],before[0]);assert.throws(()=>api.apply(next.token),/过期/);
 const undoRevision=api.undo(revision);assert.deepEqual(s.clips,before);
 assert.equal(api.redo(undoRevision),api.describe().revision);assert.equal(s.clips.length,3);
 s.epoch++;assert.throws(()=>api.undo(api.describe().revision),/最近/);
});
