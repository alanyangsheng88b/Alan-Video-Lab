import test from 'node:test';import assert from 'node:assert/strict';
import {windowSpans,mixPcmWindow} from '../src/audio-window.mjs';
import {exportMp4} from '../src/export.js';
const source={sampleRate:48000,numberOfChannels:1,length:5,getChannelData:()=>Float32Array.from([.1,.2,.3,.4,.5])};
const spans=[{start:2,offset:1,length:4,gain:.5,buffer:source},{start:4,offset:0,length:2,gain:.25,buffer:source}];
test('sample windows preserve exact clip offsets and overlap from fixed clock',()=>{
 assert.deepEqual(windowSpans(spans,4,3).map(({start,offset,length})=>[start,offset,length]),[[0,3,2],[0,0,2]]);
 const full=mixPcmWindow(spans,0,8);
 for(const ch of [0,1])assert.deepEqual([...mixPcmWindow(spans,0,4)[ch],...mixPcmWindow(spans,4,4)[ch]],[...full[ch]]);
 assert.equal(full[0][0],0);assert.equal(full[0][7],0);assert.deepEqual(full[0],full[1]);
});
test('reject unsupported or invalid PCM before claiming successful output',()=>{
 assert.throws(()=>mixPcmWindow(spans,0,3,44100));assert.throws(()=>mixPcmWindow([{...spans[0],offset:5}],0,8));assert.throws(()=>mixPcmWindow([{...spans[0],gain:-1}],0,8));
});
test('legacy blob-only API rejects destination lifecycle it cannot return',async()=>{await assert.rejects(exportMp4({destinationFactory:()=>{throw Error('unexpected')}}),/exportVideo/)});
