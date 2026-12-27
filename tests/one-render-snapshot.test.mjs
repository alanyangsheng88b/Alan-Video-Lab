import test from 'node:test';
import assert from 'node:assert/strict';
import {captureRenderSnapshot,assertRenderSnapshotCurrent,portableMediaPinReadiness} from '../src/render-snapshot.mjs';

const source=()=>[{id:'a',track:0,start:0,duration:1,kind:'video',asset:'asset-a',extra:{name:'original'}},
 {id:'b',track:5,start:0,duration:2,kind:'audio',asset:'asset-b'}];
const make=(o={})=>captureRenderSnapshot({revision:'7:3',duration:2,fps:30,ratio:'16:9',format:'webm',clips:source(),muted:new Set([5]),...o});
test('detached single timeline, muted clip still determines total duration',()=>{
 const clips=source(),muted=new Set([5]),s=make({clips,muted});
 clips[0].extra.name='changed';clips.push({id:'c',track:0});muted.clear();
 assert.equal(s.clips.length,2);assert.equal(s.clips[0].extra.name,'original');
 assert.deepEqual(s.enabledClips.map(c=>c.id),['a']);
 assert.equal(s.frames,60);assert.equal(s.totalSamples,96000);
 assert.ok(Object.isFrozen(s)&&Object.isFrozen(s.clips)&&Object.isFrozen(s.mutedTracks));
});
test('same frame/sample clock arithmetic, not permission for long export',()=>{
 assert.deepEqual([make({duration:600}).frames,make({duration:600}).totalSamples],[18000,28800000]);
 assert.equal(make({duration:600,fps:60}).frames,36000);
 assert.equal(make({duration:1.04}).frames,32); // ceil(1.04*30)
 assert.throws(()=>make({fps:24}),/fps/);assert.throws(()=>make({duration:Infinity}),/duration/);
});
test('revision guard: stale project cannot commit or continue render',()=>{
 const s=make();
 assert.doesNotThrow(()=>assertRenderSnapshotCurrent(s,'7:3'));
 assert.throws(()=>assertRenderSnapshotCurrent(s,'7:4'),/工程已变化/);
 assert.throws(()=>assertRenderSnapshotCurrent(make({revision:null}),null),/工程已变化/);
});
test('portable media pin must be present even for long media; no authority inferred',()=>{
 const bytes=70*1024*1024;
 assert.deepEqual(portableMediaPinReadiness({bytes,sha256:null}),{status:'HOLD',reason:'MISSING_MEDIA_SHA256'});
 assert.deepEqual(portableMediaPinReadiness(undefined),{status:'HOLD',reason:'MISSING_MEDIA_SHA256'});
 assert.deepEqual(portableMediaPinReadiness({bytes,sha256:'ab'.repeat(32)}),{status:'PIN_PRESENT_ONLY',reason:null});
 assert.deepEqual(portableMediaPinReadiness({bytes:0,sha256:'ab'.repeat(32)}),{status:'HOLD',reason:'INVALID_MEDIA_SIZE'});
});
