import test from 'node:test';
import assert from 'node:assert/strict';
import {active} from '../src/core.ts';
import {planFrameLayers} from '../src/frame-layer-plan.mjs';

const clip=(id,track,fields={})=>Object.freeze({
 id,track,start:0,duration:2,offset:0,kind:'scene',...fields
});
const presenter=Object.freeze({presenter:Object.freeze({})});
const motion=Object.freeze({motion:Object.freeze({})});
const refs=(actual,expected)=>{
 assert.equal(actual.length,expected.length);
 actual.forEach((entry,i)=>assert.equal(entry,expected[i],`clip identity/order at ${i}`));
};

test('paint layers preserve half-open source-time boundaries and mute precedence',()=>{
 const previous=clip('previous',1,{duration:1,scene:'generated'});
 const next=clip('next',1,{start:1,scene:'generated',offset:3});
 const music=clip('music',6,{kind:'audio'});
 const input=Object.freeze([previous,next,music]),muted=new Set([6]);
 for(const [time,expect] of [[0,[previous]],[1,[next]],[3,[]]]){
  const planned=planFrameLayers(input,time,muted);
  refs(planned.activeClips,expect);
  refs(planned.drawOrder,expect);
  assert.equal(planned.base,expect[0]);
  assert.equal(planned.actor,undefined);
 }
 refs(input,[previous,next,music]);
 assert.deepEqual([...muted],[6]);
 assert.equal(next.offset,3); // No edit, retiming, or source-window change.
});

test('generated base picks original input order; enabled NLA actors keep stable temporal order',()=>{
 const laterStart=clip('later start',1,{start:.25,scene:'generated'});
 const winningBase=clip('last listed',1,{scene:'generated'});
 const ungenerated=clip('old scene',1);
 const alternate=clip('actor first at tie',7,{start:.5,ir:presenter});
 const earlier=clip('actor before tie',7,{ir:presenter});
 const actor=clip('actor last at tie',7,{start:.5,ir:presenter});
 const disabled=clip('disabled actor',7,{start:.75,ir:presenter,nla:Object.freeze({disabled:true})});
 const title=clip('title',2,{ir:motion});
 const captionA=clip('caption A',4,{kind:'text'});
 const captionB=clip('caption B',4,{kind:'text'});
 const source=Object.freeze([captionA,laterStart,alternate,ungenerated,earlier,winningBase,actor,disabled,title,captionB]);
 const planned=planFrameLayers(source,1,new Set());
 assert.equal(planned.base,winningBase);
 assert.equal(planned.actor,actor);
 refs(planned.actors,[earlier,alternate,actor]);
 refs(planned.drawOrder,[winningBase,title,captionA,captionB]);
 assert.ok(planned.activeClips.includes(disabled)); // Active isn't synonymous with eligible actor.
 const muted=planFrameLayers(source,1,new Set([7]));
 assert.equal(muted.actor,undefined);
 refs(muted.actors,[]);
 refs(muted.drawOrder,planned.drawOrder);
});

test('without generated base only the latest eligible actor paints, before or after legacy T1 as before',()=>{
 const subject=clip('actor',7,{start:.25,ir:presenter});
 const legacy=clip('legacy T1',1);
 const second=clip('earlier actor',7,{ir:presenter});
 const notAnActor=clip('no presenter',7,{start:.5});
 const title=clip('native motion',2,{start:.5,duration:.5,ir:motion});
 const source=Object.freeze([subject,legacy,second,notAnActor,title]);
 refs(planFrameLayers(source,.25,new Set()).drawOrder,[subject,legacy]);
 refs(planFrameLayers(source,.5,new Set()).drawOrder,[legacy,subject,title]);
 refs(planFrameLayers(source,.5,new Set([2])).drawOrder,[subject,legacy]);
 refs(planFrameLayers(source,1,new Set()).drawOrder,[subject,legacy]); // End time no longer changes depth.
});

// Frozen pre-extraction draw expression from PR #49 tree 328c576c; independent
// oracle kept here, not imported from editor.js or used by runtime.
function legacyPlan(source,t,muted){
 const activeClips=source.filter(c=>active(c,t)&&!muted.has(c.track)),
  actors=activeClips.filter(c=>c.track===7&&c.ir?.presenter&&!c.nla?.disabled).sort((a,b)=>a.start-b.start),
  actor=actors.at(-1),base=activeClips.filter(c=>c.track===1&&c.scene==='generated').at(-1);
 const drawOrder=activeClips.filter(c=>(c.track!==7||(!base&&c===actor))&&(!base||c.track!==1||c===base))
  .sort((a,b)=>(a.track===7?(activeClips.some(c=>c.ir?.motion)?1.5:1):a.track)
   -(b.track===7?(activeClips.some(c=>c.ir?.motion)?1.5:1):b.track));
 return {activeClips,actors,actor,base,drawOrder};
}

test('seeded differential: 10,000 frozen frame inputs match every original clip reference and order',()=>{
 let seed=0x58022de;
 const rand=mod=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return (seed>>>8)%mod};
 const make=(label,n)=>Object.freeze(Array.from({length:n},(_,i)=>clip(`${label}-${i}`,rand(8),{
  start:rand(64)/30,duration:(1+rand(45))/30,offset:rand(15)/30,
  kind:['scene','scene','text','image','audio'][rand(5)],scene:rand(3)===0?'generated':undefined,
  ir:[undefined,presenter,motion][rand(3)],nla:rand(6)===0?Object.freeze({disabled:true}):undefined
 })));
 const coverage={start:0,end:0,actor:0,base:0,both:0,compare:0,noInput:0};
 for(let i=0;i<10000;i++){
  const project=make(i,rand(22));
  const compare=rand(3)===0?null:make(-i,rand(22));
  const source=compare??project,at=source[rand(source.length||1)],mode=rand(5);
  const time=at&&mode<2?(mode===0?at.start:at.start+at.duration):rand(90)/30;
  if(at&&mode<2)coverage[mode===0?'start':'end']++;
  coverage.compare+=Number(compare!==null);
  coverage.noInput+=Number(source.length===0);
  const muted=new Set(Array.from({length:rand(6)},()=>rand(8)));
  const expected=legacyPlan(source,time,muted),actual=planFrameLayers(source,time,muted);
  for(const key of ['activeClips','actors','drawOrder'])refs(actual[key],expected[key]);
  assert.equal(actual.actor,expected.actor);
  assert.equal(actual.base,expected.base);
  coverage.actor+=Number(!!actual.actor);
  coverage.base+=Number(!!actual.base);
  coverage.both+=Number(!!actual.actor&&!!actual.base);
 }
 for(const [branch,count] of Object.entries(coverage))assert.ok(count>0,branch+' was not exercised');
});
