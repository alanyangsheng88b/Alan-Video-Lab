import assert from 'node:assert/strict';
import {test} from 'node:test';
import {sourceAudioEnabled, sourceGain, normalizedVideoSourceGain, packetCopySpan, mergeSourceRanges} from '../src/clip-audio.mjs';
test('only explicitly opted-in video clips carry source sound, not old saved footage',()=>{
 assert.equal(sourceAudioEnabled({kind:'video'}),false);
 assert.equal(sourceAudioEnabled({kind:'video',sourceAudio:false}),false);
 assert.equal(sourceAudioEnabled({kind:'video',sourceAudio:true}),true);
 assert.equal(sourceAudioEnabled({kind:'image',sourceAudio:true}),false);
 assert.equal(sourceGain({kind:'video',sourceAudio:true,gain:.4}),.4);
 assert.equal(sourceGain({kind:'video',gain:1}),0);
 assert.equal(sourceGain({kind:'audio',gain:.7}),.7);
});
test('packet copy trims both sides, preserves original timing after clip offset and skips gaps',()=>{
 assert.deepEqual(packetCopySpan(100,20,110,15),{from:10,to:0,length:10});
 assert.deepEqual(packetCopySpan(124,10,110,15),{from:0,to:14,length:1});
 assert.equal(packetCopySpan(125,10,110,15),null);
 assert.equal(packetCopySpan(90,10,110,15),null);
});
test('decoder ranges merge only overlapping/touching intervals, so far apart trims do not decode unused source',()=>{
 assert.deepEqual(mergeSourceRanges([[100,200],[10,20],[20,30],[150,250],[3000,3020]]),[[10,30],[100,250],[3000,3020]]);
});
test('portable JSON keeps legacy absence and rejects invalid sound switch/gain; offline sound stays gated',async()=>{
 const {prepareEditableProject}=await import('../src/project-document.mjs');
 const {planPortableLocalMedia}=await import('../src/local-media-plan.mjs');
 const clip={id:'v',kind:'video',track:0,asset:'file',name:'footage',start:0,duration:1,offset:0,gain:.4};
 const doc={projectSchema:'alan.video-project.v2',ratio:'16:9',fps:30,clips:[clip]};
 assert.equal(Object.hasOwn(prepareEditableProject(doc,{}).clips[0],'sourceAudio'),false);
 assert.equal(prepareEditableProject({...doc,clips:[{...clip,sourceAudio:true}]},{}).clips[0].sourceAudio,true);
 assert.throws(()=>prepareEditableProject({...doc,clips:[{...clip,sourceAudio:'true'}]},{}),/原声开关/);
 assert.throws(()=>prepareEditableProject({...doc,clips:[{...clip,sourceAudio:true,gain:2}]},{}),/原声音量/);
 assert.throws(()=>planPortableLocalMedia({...doc,clips:[{...clip,sourceAudio:true}]}),/explicitly silent video/);
});

// Synthetic silent 64x64 VP8 fixture from the browser acceptance test.
test('overlapping copies of a genuinely silent video do not require audio decoding or reject export',async()=>{
 const {prepareVideoAudio,disposeVideoAudio}=await import('../src/video-source-audio.mjs');
 const file=new Blob([Buffer.from('GkXfo59ChoEBQveBAULygQRC84EIQoKEd2VibUKHgQJChYECGFOAZwEAAAAAAATCEU2bdLpNu4tTq4QVSalmU6yBoU27i1OrhBZUrmtTrIHYTbuMU6uEElTDZ1OsggElTbuMU6uEHFO7a1OsggSs7AEAAAAAAABZAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAVSalmsirXsYMPQkBNgI1MYXZmNjIuMTIuMTAyV0GNTGF2ZjYyLjEyLjEwMkSJiECPQAAAAAAAFlSua8iuAQAAAAAAAD/XgQFzxYh/yRI8l8j3gJyBACK1nIN1bmSIgQCGhVZfVlA4g4EBI+ODhAH8oFXgkLCBQLqBQJqBAlWwhFW5gQESVMNn/HNzoGPAgGfImkWjh0VOQ09ERVJEh41MYXZmNjIuMTIuMTAyc3PWY8CLY8WIf8kSPJfI94BnyKFFo4dFTkNPREVSRIeUTGF2YzYyLjI4LjEwMiBsaWJ2cHhnyKFFo4hEVVJBVElPTkSHkzAwOjAwOjAxLjAwMDAwMDAwMAAfQ7Z1QwDngQCjw4EAAICQAwCdASpAAEAAAEcIhYWIhYSIAgICdaoD+AIG6EFcMdITAFVYAP7/TRL//FhX8WFfxYV/8WFf/PzO7cX85gCjloEAIQDRAQABEBAAGAAYWC/0AAiOgACjloEAQwDRAQABEBAAGAAYWC/0AAiOgACjloEAZADRAQABEBAAGAAYWC/0AAiOgACjloEAhQDRAQABEBAAGAAYWC/0AAiOgACjloEApwDRAQABEBAAGAAYWC/0AAiOgACjloEAyADRAQABEBAAGAAYWC/0AAiOgACjloEA6QDRAQABEBAUYABhYL/QACI6AACjloEBCwDRAQABEBAAGAAYWC/0AAiOgACjloEBLADRAQABEBAAGAAYWC/0AAiOgACjloEBTQDRAQABEBAAGAAYWC/0AAiOgACjloEBbwDRAQABEBAAGAAYWC/0AAiOgACjloEBkADRAQABEBAAGAAYWC/0AAiOgACjloEBsQDRAQABEBAAGAAYWC/0AAiOgACjloEB0wDRAQABEBAAGAAYWC/0AAiOgACjloEB9ADRAQABEBAAGAAYWC/0AAiOgACjloECFQDRAQABEBAAGAAYWC/0AAiOgACjloECNwDRAQABEBAAGAAYWC/0AAiOgACjloECWADRAQABEBAUYABhYL/QACI6AACjloECeQDRAQABEBAAGAAYWC/0AAiOgACjloECmwDRAQABEBAAGAAYWC/0AAiOgACjloECvADRAQABEBAAGAAYWC/0AAiOgACjloEC3QDRAQABEBAAGAAYWC/0AAiOgACjloEC/wDRAQABEBAAGAAYWC/0AAiOgACjloEDIADRAQABEBAAGAAYWC/0AAiOgACjloEDQQDRAQABEBAAGAAYWC/0AAiOgACjloEDYwDRAQABEBAAGAAYWC/0AAiOgACjloEDhADRAQABEBAAGAAYWC/0AAiOgACjloEDpQDRAQABEBAAGAAYWC/0AAiOgACjloEDxwDRAQABEBAUYABhYL/QACI6AAAcU7trkbuPs4EAt4r3gQHxggGm8IED','base64')],{type:'video/webm'});
 const clip={id:'a',kind:'video',asset:'silent',start:0,duration:1,offset:0,gain:1,sourceAudio:true};
 const groups=await prepareVideoAudio([clip,{...clip,id:'b',start:.5}],new Map([['silent',{file}]]),()=>{});
 try{assert.equal(groups.get('silent').track,null);assert.equal(groups.get('silent').clips.length,0)}finally{disposeVideoAudio(groups)}
});

test('old invalid/silent gain becomes valid only on explicit video audio opt-in',()=>{for(const [input,expected] of [[null,1],[undefined,1],[2,1],[-1,0],[.4,.4],['bad',1]])assert.equal(normalizedVideoSourceGain(input),expected)});
