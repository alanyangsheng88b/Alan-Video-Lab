import test from 'node:test';
import assert from 'node:assert/strict';
import {preferredSentence} from '../src/voice-sentence-context.mjs';
test('native selection wins and direct Voice entry respects the playhead and half-open spans',()=>{
 const cues=[{id:'one',start:0,end:3},{id:'two',start:3,end:8}];
 assert.equal(preferredSentence(cues,'two',0),'two');
 assert.equal(preferredSentence(cues,'actor',3),'two');
 assert.equal(preferredSentence(cues,'actor',8),'one');
 assert.equal(preferredSentence([],'two',2),'');
});
