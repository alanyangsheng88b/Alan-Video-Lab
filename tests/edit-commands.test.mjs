import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createEditCommands} from '../src/edit-commands.mjs';
import {sample,validateScene} from '../src/scene-ir.mjs';
import {naturalPerformanceScene} from '../src/natural-performance.mjs';

function fixture(changes={},options={}){
 const ir=naturalPerformanceScene();
 ir.tracks=[];ir.camera.follow='off';
 const object=ir.objects[0];object.opacity=.85;
 const clip={id:'active',track:1,kind:'scene',scene:'generated',name:'动画',start:2,duration:5,offset:3,ir,...changes};
 const note={id:'mark1',tool:'box',x1:.2,y1:.1,x2:.5,y2:.4,text:'透明度改成 60%',frame:90,startFrame:85,endFrame:115,
   fps:30,track:clip.track,clipId:clip.id,objectId:clip.ir?object.id:null,...options};
 const state={clips:[clip,{...structuredClone(clip),id:'other',start:8}],notes:[note],locked:new Set(),muted:new Set(),fps:30,time:3,epoch:0,
  faceCapabilities:{boundChannels:['mouthSmile'],arkitChannels:[]}};
 const undo=[];
 const api=createEditCommands({
  read:()=>state,
  commit:clips=>{undo.push(state.clips);state.clips=clips;state.epoch++},
  undo:()=>{state.clips=undo.pop();state.epoch++},
  renderComparison:async({before,after})=>{before[0].name='render';after[0].name='render';return ['a','b']}
 });
 const op=(action='object.opacity',value=.6)=>({op:action,clipId:'active',...(note.objectId?{objectId:note.objectId}:{}),value});
 const request=(...operations)=>({revision:api.revision(),noteId:note.id,operations:operations.length?operations:[op()]});
 return {state,note,api,request,op,undo};
}
test('copied brief, preview and comparison are isolated; acceptance edits just the scoped frames once',async()=>{
 const {state,api,note,request,undo}=fixture();
 const before=structuredClone(state.clips);
 const brief=api.brief(note);
 assert.equal(brief.target.opacity,.85);assert.equal(brief.annotation.startFrame,85);
 assert.deepEqual(api.suggest(note),request());
 const reply=api.propose(request(),note);assert.deepEqual(state.clips,before);assert.equal(undo.length,0);
 assert.equal(reply.diff[0].after,.6);reply.diff[0].after=.08;
 assert.deepEqual(await api.renderComparison(reply.id),['a','b']);assert.deepEqual(state.clips,before);
 api.accept(reply.id);
 assert.deepEqual(state.clips[1],before[1]);assert.equal(state.clips[0].name,before[0].name);assert.equal(undo.length,1);
 const scene=validateScene(state.clips[0].ir),keys=scene.tracks[0].keys;
 for(let f=60;f<210;f++){
  const expected=f<85||f>115?.85:.6;
  assert.ok(Math.abs(sample(keys,(f/30-2)+3)-expected)<1e-8,'frame '+f);
 }
 assert.throws(()=>api.accept(reply.id));
 assert.equal(api.history()[0].canRollback,true);api.rollback(reply.id);
 assert.deepEqual(state.clips,before);assert.equal(api.history()[0].status,'rolledBack');
});
test('reject unknown keys, unsupported actions, malformed mixed batches and forged targets atomically',()=>{
 const {api,request,note,state,op,undo}=fixture();
 const before=structuredClone(state.clips);
 for(const patch of [{clipId:'other'},{objectId:'other'},{op:'clip.remove'},{value:Infinity},{value:null},{value:-.01},{value:1.2},
    {value:'0.7'},{field:'objects[0]'},{op:'camera.fov'},{__unexpected:true},JSON.parse('{"__proto__":{"value":0}}')]){
  const packet=request(op(),{...op(),...patch});
  assert.throws(()=>api.propose(packet,note));
 }
 const altered=Object.create({path:'x'});Object.assign(altered,op());
 assert.throws(()=>api.propose(request(altered),note));
 assert.throws(()=>api.propose(request(op(),op()),note));
 assert.throws(()=>api.propose({...request(),revision:'old'},note));
 assert.throws(()=>api.propose(request(),{...note,startFrame:0}));
 assert.throws(()=>api.propose({...request(),noteId:'different'},note));
 assert.throws(()=>api.propose(request(op('object.color','#aaccff')),note));
 assert.deepEqual(state.clips,before);assert.equal(undo.length,0);
});
test('rejection, locking, changing the live mark or newer history invalidates approval',()=>{
 for(const invalidate of [(x,id)=>x.api.reject(id),x=>x.state.locked.add(1),x=>x.note.endFrame++,
  x=>x.state.epoch++,x=>x.state.notes=[],x=>x.state.clips[0].duration=4,x=>x.state.blocked=true]){
  const x=fixture(),{id}=x.api.propose(x.request(),x.note);invalidate(x,id);
  assert.throws(()=>x.api.accept(id));assert.equal(x.undo.length,0);
 }
 const x=fixture(),{id}=x.api.propose(x.request(),x.note);x.api.accept(id);x.state.epoch++;
 assert.throws(()=>x.api.rollback(id));assert.equal(x.undo.length,1);
});
test('partial subtitle, gain and teaching voltage are isolated with matching source offsets',()=>{
 for(const [kind,track,op,field,value,base] of [['text',4,'subtitle.text','text','清晰字幕','旧字幕'],['audio',5,'audio.gain','gain',.37,1],['scene',1,'science.voltage','voltage',12,5]]){
  const {state,api,note,request,op:action}=fixture({kind,track,scene:kind==='scene'?'mosfet':undefined,ir:undefined,[field]:base},{objectId:null});
  const plan=api.propose(request(action(op,value)),note);api.accept(plan.id);
  const [left,c,right]=state.clips;assert.equal(c.id,'active');assert.equal(c[field],value);assert.equal(left[field],base);assert.equal(right[field],base);
  assert.equal(c.start,85/30);assert.equal(right.start,116/30);
  assert.ok(Math.abs(c.offset-(85/30+1))<1e-8);assert.ok(Math.abs(right.offset-(116/30+1))<1e-8);
  assert.ok(Math.abs(left.duration+c.duration+right.duration-5)<1e-8);
 }
});
test('actor smile, camera position and timeline trim are real, scoped changes',()=>{
 const actor=fixture({track:7},{objectId:'@presenter',text:'微笑 60%'});
 const p=actor.api.propose(actor.api.suggest(actor.note),actor.note);actor.api.accept(p.id);
 const face=actor.state.clips[0].ir.presenter.face;
 assert.ok(Math.abs(sample(face.expressionKeys,4)[0]-.6)<1e-8);assert.equal(sample(face.expressionKeys,3)[0],0);
 const camera=fixture({},{objectId:'@camera',text:'镜头拉近 10%'});
 const q=camera.api.propose(camera.api.suggest(camera.note),camera.note);camera.api.accept(q.id);
 assert.equal(camera.state.clips[0].ir.tracks[0].object,'@camera');
 const t=fixture({},{objectId:null,text:'从开头裁掉 0.2 秒',startFrame:60,endFrame:209});
 const r=t.api.propose(t.api.suggest(t.note),t.note);t.api.accept(r.id);
 assert.equal(t.state.clips[0].start,2.2);assert.equal(t.state.clips[0].offset,3.2);
});
