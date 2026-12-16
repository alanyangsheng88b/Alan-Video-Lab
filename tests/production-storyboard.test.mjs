import test from 'node:test';
import assert from 'node:assert/strict';
import {createProductionStudio} from '../src/production-studio.mjs';
import {validateScene} from '../src/scene-ir.mjs';
function fixture(){
 const s={project:1,epoch:0,clips:[],fps:30,ratio:'16:9',locked:new Set(),muted:new Set(),notes:[]},history=[];
 const api=createProductionStudio({read:()=>s,commit:change=>{
  history.push(s.clips);Object.assign(s,change);s.epoch++;
 },undo:()=>{s.clips=history.pop();s.epoch++}});
 const plan=p=>api.plan({revision:api.describe().revision,...p});
 api.accept(plan({op:'film',topic:'氮化镓',duration:30,ratio:s.ratio,fps:s.fps,placement:'replace'}).id);
 const script=api.describe().script;
 const board=(action,p={},id=script[0].id)=>plan({op:'board',action,id,...p});
 return {s,api,script,board};
}
test('shot move slices the shared science scene and narration in source time, keeps actor IDs and music, and rolls back as one edit',()=>{
 const {s,api,script,board}=fixture();
 const music={id:'song',track:6,kind:'audio',asset:'music',duration:30,start:0,offset:0};
 s.clips.push({id:'read',track:5,kind:'audio',asset:'speech',duration:30,start:0,offset:2},music);s.epoch++;
 const before=structuredClone(s.clips),a=script[0],b=script[1],originalActor=api.describe().actors[1];
 const proposal=board('move',{to:b.id});assert.deepEqual(s.clips,before);api.accept(proposal.id);
 const now=api.describe();assert.equal(now.script[0].id,b.id);assert.equal(now.actors[0].id,originalActor.id);
 assert.equal(now.script[1].start,b.end-b.start);assert.equal(now.duration,30);
 for(const track of [1,4,5,7]){
  const cuts=s.clips.filter(c=>c.track===track);
  assert.equal(cuts.length,script.length);
  assert.equal(cuts[0].duration,b.end-b.start);
  if(track===1||track===5)assert.equal(cuts[0].offset,(track===5?2:0)+b.start);
 }
 assert.equal(s.clips.find(c=>c.id==='song'),music);
 assert.equal(new Set(s.clips.map(c=>c.id)).size,s.clips.length);
 api.rollback(proposal.id);assert.deepEqual(s.clips,before);
});
test('new shot copies the selected shot as independent media handles; resize, remove and reopen keep native IDs and valid IR',()=>{
 const {s,api,script,board}=fixture();
 api.accept(board('duplicate').id);
 const {script:next}=api.describe();assert.equal(next.length,script.length+1);
 assert.equal(next[1].text,next[0].text);assert.notEqual(next[0].id,next[1].id);
 const id=next[1].id;
 api.accept(board('resize',{duration:2.43},id).id);
 const cue=api.describe().script[1];
 assert.ok(Math.abs((cue.end-cue.start)*30-73)<1e-6);
 assert.ok(s.clips.filter(c=>c.start===cue.start).every(c=>c.duration===73/30));
 for(const c of JSON.parse(JSON.stringify(s.clips)))if(c.ir)validateScene(c.ir);
 api.accept(board('remove',{},id).id);
 assert.deepEqual(api.describe().script,script);
});
test('reject stale, locked, muted, annotated, ambiguous ranges and malformed board edits before mutation',()=>{
 const {s,api,script,board}=fixture(),before=structuredClone(s.clips);
 const proposal=board('remove');s.locked.add(7);
 assert.throws(()=>api.accept(proposal.id),/失效/);
 assert.throws(()=>board('remove'),/解锁/);s.locked.clear();
 s.muted.add(1);assert.throws(()=>board('remove'),/启用/);s.muted.clear();
 s.notes=[{clipId:script[0].id}];assert.throws(()=>board('duplicate'),/批注/);s.notes=[];
 assert.throws(()=>board('resize',{duration:NaN}));assert.throws(()=>board('resize',{duration:60}));
 assert.throws(()=>board('move',{to:script[0].id}));assert.throws(()=>board('remove',{extra:1}));
 assert.deepEqual(s.clips,before);
 s.clips.find(c=>c.id===script[1].id).start+=0.2;
 assert.throws(()=>board('remove'),/连续/);
});
