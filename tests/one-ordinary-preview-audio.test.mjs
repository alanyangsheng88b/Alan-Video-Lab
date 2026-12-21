import test from 'node:test';
import assert from 'node:assert/strict';
import{singlePreviewAudio,createSinglePreviewAudio,sampleSinglePreviewAudio}from '../src/ordinary-preview-audio.mjs';
const voice=(more={})=>({id:'one',asset:'speech',kind:'audio',track:5,start:0,offset:0,duration:1,gain:.95,...more});
function medium(more={}){
 const call=[],el={currentTime:0,duration:1,paused:true,ended:false,seeking:false,readyState:4,...more,
  play(){call.push(['play',this.currentTime,this.volume,this.muted]);this.paused=false;this.ended=false;return Promise.resolve()},
  pause(){call.push(['pause']);this.paused=true}};
 return{el,call};
}
test('one loaded enabled occurrence across the whole project; multiple stems or copies stay legacy even if not yet active',()=>{
 const a=medium(),b=medium(),assets=new Map([['speech',{el:a.el,kind:'audio'}],['score',{el:b.el,kind:'audio'}]]),mutes=new Set();
 const v=voice(),sc=voice({id:'music',asset:'score',track:6,start:3}),repeat=voice({id:'later',start:6});
 assert.equal(singlePreviewAudio([],assets,mutes),null);
 assert.equal(singlePreviewAudio([v,sc],assets,mutes),null);
 assert.equal(singlePreviewAudio([v,repeat],assets,mutes),null);
 assert.deepEqual(singlePreviewAudio([v,voice({asset:'missing'}),{kind:'video',asset:'score'}],assets,mutes),{clip:v,el:a.el});
 mutes.add(6);assert.deepEqual(singlePreviewAudio([v,sc],assets,mutes),{clip:v,el:a.el});
 mutes.add(5);assert.equal(singlePreviewAudio([v,sc],assets,mutes),null);
});
test('measured .5/1s failure: startup holds, eventual native end while preview at .7667 never replays from zero',async()=>{
 const {el,call}=medium(),clip=voice(),q=createSinglePreviewAudio({now:()=>0});
 q.begin({clip,el},.5);
 assert.deepEqual(q.sample(.5,.0167),{time:.5,hold:true});
 await Promise.resolve();
 el.currentTime=.5167;assert.deepEqual(q.sample(.5,.25),{time:.5167});
 Object.assign(el,{currentTime:1,ended:true,paused:true});
 assert.deepEqual(q.sample(.7667,.25),{time:1});
 assert.deepEqual(q.sample(1,.25),{time:1.25});
 assert.deepEqual(call,[['play',.5,.95,false]]);
});
test('muting/unmuting, explicit pause, replay and seek preserve clear ownership handoff',async()=>{
 const a=medium(),b=medium(),v=voice(),sc=voice({id:'music',asset:'score',track:6});
 const assets=new Map([['speech',{el:a.el,kind:'audio'}],['score',{el:b.el,kind:'audio'}]]),mutes=new Set([6]);
 const choice=()=>singlePreviewAudio([v,sc],assets,mutes),q=createSinglePreviewAudio({now:()=>0});
 q.begin(choice(),.5);await Promise.resolve();assert(q.matches(choice()));
 mutes.delete(6);assert(!q.matches(choice()));
 q.finish(false);assert(!a.el.paused);assert.deepEqual(a.call,[['play',.5,.95,false]]);
 mutes.add(6);assert(!q.matches(choice())); // no new clock during existing legacy run
 q.begin(choice(),.1);await Promise.resolve();assert(q.matches(choice()));q.finish();
 assert(a.el.paused);
 q.begin(choice(),0);assert.deepEqual(a.call.slice(-3),[['play',.1,.95,false],['pause'],['play',0,.95,false]]);
});
test('a frame step cannot skip a very short upcoming audio occurrence; in-point and source trim are exact',async()=>{
 const {el,call}=medium(),clip=voice({start:2,offset:.25,duration:.08}),q=createSinglePreviewAudio({now:()=>0});
 q.begin({clip,el},0);assert.deepEqual(q.sample(1.8,.25),{time:2,hold:true});
 assert.deepEqual(call,[['play',.25,.95,false]]);
 await Promise.resolve();el.currentTime=.29;
 assert.equal(q.sample(2,.25).time,2.04);
 el.currentTime=.37;assert.equal(q.sample(2.04,.25).time,2.08);assert(el.paused);
});
test('short file inside a longer authored segment leaves silence without parking the clock or replaying',()=>{
 const clip=voice({duration:4}),el=medium({currentTime:1,ended:true}).el;
 assert.equal(sampleSinglePreviewAudio(.9,.25,clip,el),1);
 assert.equal(sampleSinglePreviewAudio(1,.25,clip,el),1.25);
});
test('bounded startup and recovery hold the picture, regain observed clock, and fail observably rather than hiding audio',async()=>{
 const {el}=medium(),clip=voice();let at=0;
 const q=createSinglePreviewAudio({now:()=>at,waitMs:50});
 q.begin({clip,el},.2);await Promise.resolve();
 assert.deepEqual(q.sample(.2,.1),{time:.2});
 el.readyState=1;
 assert.deepEqual(q.sample(.2,.1),{time:.2,hold:true});
 at=35;el.currentTime=.34;el.readyState=4;
 assert.deepEqual(q.sample(.2,.1),{time:.34});
 el.readyState=1;
 assert.deepEqual(q.sample(.34,.1),{time:.34,hold:true});
 at=86;
 assert.deepEqual(q.sample(.34,.1),{time:.34,error:true});
});
test('rejected decode/permission and stale pending completions cannot resurrect another playback intent',async()=>{
 const {el}=medium(),clip=voice(),q=createSinglePreviewAudio({now:()=>0,waitMs:10});
 let reject;
 el.play=()=>new Promise((_,r)=>reject=r);
 q.begin({clip,el},.2);q.finish();reject(new Error('old intent cancelled'));await Promise.resolve();
 el.play=()=>Promise.reject(new Error('new intent not playable'));
 q.begin({clip,el},.3);await Promise.resolve();
 assert.deepEqual(q.sample(.3,.25),{time:.3,error:true});
});


test('enabled native motion conservatively excludes the single-stem clock, even before the motion occurrence starts',()=>{
 const a=medium(),v=voice(),motion={id:'native',kind:'scene',track:2,start:30,duration:3,ir:{motion:{}}};
 const plain={...motion,ir:{objects:[]}};
 const assets=new Map([['speech',{el:a.el,kind:'audio'}]]),mutes=new Set();
 assert.deepEqual(singlePreviewAudio([v,plain],assets,mutes),{clip:v,el:a.el});
 assert.equal(singlePreviewAudio([v,motion],assets,mutes),null);
 assert.equal(singlePreviewAudio([motion,v],assets,mutes),null);
 mutes.add(2);
 assert.deepEqual(singlePreviewAudio([v,motion],assets,mutes),{clip:v,el:a.el});
});

test('unmuting a native motion layer relinquishes single-stem clock without interrupting current media; re-mute is picked up only on next Play',async()=>{
 const a=medium(),v=voice(),motion={id:'native',kind:'scene',track:2,ir:{motion:{}}};
 const assets=new Map([['speech',{el:a.el,kind:'audio'}]]),mutes=new Set([2]);
 const choice=()=>singlePreviewAudio([v,motion],assets,mutes),q=createSinglePreviewAudio({now:()=>0});
 q.begin(choice(),.5);await Promise.resolve();assert(q.matches(choice()));
 mutes.delete(2);assert.equal(choice(),null);assert(!q.matches(choice()));
 q.finish(false);assert(!a.el.paused);assert.deepEqual(a.call,[['play',.5,.95,false]]);
 mutes.add(2);assert(!q.matches(choice()));
 q.begin(choice(),.2);assert(q.matches(choice()));
 assert.deepEqual(a.call,[['play',.5,.95,false],['play',.2,.95,false]]);
});
