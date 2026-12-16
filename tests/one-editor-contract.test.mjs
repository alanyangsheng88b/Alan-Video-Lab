import test from 'node:test';
import assert from 'node:assert/strict';
import {EDITOR_CONTRACT_SCHEMA,EDITOR_MODULES,assistantOperation} from '../src/editor-contract.mjs';
import {createEditCommands} from '../src/edit-commands.mjs';
import {createProductionStudio} from '../src/production-studio.mjs';
import {naturalPerformanceScene} from '../src/natural-performance.mjs';
import {sample} from '../src/scene-ir.mjs';

const at=3, fps=30;
function annotation(id,clipId,track,objectId=null){
 return {id,clipId,track,objectId,fps,frame:90,startFrame:85,endFrame:115,tool:'box',text:'DO NOT SHARE NOTE',
  x1:.2,y1:.1,x2:.5,y2:.4};
}
function fixture(initialize={}){
 const state={project:1,epoch:0,ratio:'9:16',fps,time:at,selected:null,clips:[],notes:[],muted:new Set(),locked:new Set(),...initialize};
 let history=[];
 const commit=change=>{history.push(state.clips);Object.assign(state,change);state.epoch++};
 const undo=()=>{state.clips=history.pop();state.epoch++};
 const production=createProductionStudio({read:()=>state,commit,undo});
 const editor=createEditCommands({read:()=>state,commit:clips=>commit({clips}),undo,getProduction:()=>production});
 const api=editor.contract;
 const packet=(operation,args={})=>({schema:EDITOR_CONTRACT_SCHEMA,revision:api.context().revision,operation,args});
 return {api,editor,state,production,packet,get commits(){return history.length}};
}

test('discovery tells apart project review, manual actions, AI and compute without reading clips or making requests',()=>{
 const unavailable=createEditCommands({read:()=>{throw Error('should not read the project')}}).contract.discover();
 assert.equal(unavailable.operations.find(o=>o.id==='motion.insert').available,false);
 const {api}=fixture();
 const d=api.discover();
 assert.equal(d.schema,EDITOR_CONTRACT_SCHEMA);
 assert.deepEqual(d.modules.map(m=>m.id),['character','writing','motion','scene','electronics','three','voice','music','editing','assets','render','project']);
 assert.deepEqual(d.modules,d.modules.filter(x=>x.manual.length&&typeof x.description==='string'));
 assert.equal(EDITOR_MODULES.find(m=>m.id==='character').operations.includes('character.expression'),true);
 assert.deepEqual(d.modules.find(m=>m.id==='render').operations,[]);
 assert.deepEqual(d.modules.find(m=>m.id==='assets').operations,[]);
 assert.deepEqual(d.modules.find(m=>m.id==='project').operations,[]);
 assert.equal(d.boundaries.assistance.default,'off');
 assert.equal(d.boundaries.compute.preferred,'local');
 assert.equal(d.boundaries.compute.dispatch,false);
 assert.equal(api.accept,undefined);
 assert.equal(api.render,undefined);
 assert.equal(api.upload,undefined);
 assert.equal(d.operations.every(op=>op.effect==='propose-only'&&op.available),true);
 assert.throws(()=>EDITOR_MODULES[0].manual.push('替换视频'));
});

test('headless entry uses the existing production review and undo; no second draft can overwrite it',()=>{
 const f=fixture({time:0});
 const req=assistantOperation({op:'graphic',preset:'science',title:'充电从零开始'},f.api.context().revision);
 assert.equal(req.operation,'motion.insert');
 assert.equal(f.api.prepare(req).route,'production');
 assert.equal(f.production.pending(),null);
 const {proposal}=f.api.propose(req);
 assert.deepEqual(f.state.clips,[]);assert.equal(f.commits,0);
 assert.throws(()=>f.api.propose(req),/已有待审/);
 f.production.reject(proposal.id);
 const second=f.api.propose(req).proposal;
 f.production.accept(second.id);
 assert.equal(f.state.clips[0].track,2);
 assert.equal(f.state.clips[0].ir.motion.layers[0].title,'充电从零开始');
 assert.equal(f.state.clips[0].ir.motion.orientation,'portrait');
 assert.equal(f.commits,1);
 assert.throws(()=>f.api.propose(req),/变化/);
 f.production.rollback(second.id);
 assert.deepEqual(f.state.clips,[]);assert.throws(()=>f.production.accept(proposal.id));
});

test('an annotation edit binds to saved object/frames and preserves other objects and time ranges',()=>{
 const ir=naturalPerformanceScene();ir.tracks=[];
 const object=ir.objects[0];object.opacity=.85;
 const clip={id:'actor',name:'SECRET filename',track:1,kind:'scene',scene:'generated',start:2,duration:5,offset:3,ir};
 const note=annotation('opaque','actor',1,object.id);
 const {api,editor,state,packet}=fixture({clips:[clip],notes:[note],selected:'actor'});
 const ctx=api.context({noteId:note.id}),encoded=JSON.stringify(ctx);
 assert.ok(ctx.mark.operations.includes('three.opacity'));
 assert.ok(!ctx.mark.operations.includes('three.color'));
 assert.equal(ctx.selection.id,'actor');
 assert.ok(!encoded.includes('SECRET')&&!encoded.includes('DO NOT SHARE'));
 const {route,proposal}=api.propose(packet('three.opacity',{noteId:note.id,value:.6}));
 assert.equal(route,'annotation');
 assert.equal(state.clips[0],clip);assert.equal(clip.ir.objects[0].opacity,.85);
 assert.throws(()=>api.propose(packet('motion.insert',{preset:'science'})),/已有待审/);
 editor.accept(proposal.id);
 const keys=state.clips[0].ir.tracks.find(x=>x.object===object.id&&x.property==='opacity').keys;
 for(let frame=61;frame<=207;frame++){
  const opacity=sample(keys,frame/30+1);
  assert.ok(Math.abs(opacity-(frame<85||frame>115?.85:.6))<1e-7,'frame '+frame);
 }
 assert.deepEqual(state.clips[0].ir.objects.slice(1),clip.ir.objects.slice(1));
 editor.rollback(proposal.id);
 assert.equal(state.clips[0],clip);
});

test('music / voice tracks remain separate; electronics uses the teaching parameter edit',()=>{
 const a={id:'voice',name:'PRIVATE.wav',asset:'file:private',track:5,kind:'audio',start:2,duration:5,offset:0,gain:1};
 const b={id:'music',name:'LOCAL.wav',asset:'file:music',track:6,kind:'audio',start:2,duration:5,offset:0,gain:1};
 const c={id:'mosfet',track:1,kind:'scene',scene:'mosfet',start:2,duration:5,offset:0,voltage:5};
 const {api,editor,state,packet}=fixture({clips:[a,b,c],notes:[annotation('note-a',a.id,5),annotation('note-b',b.id,6),annotation('note-c',c.id,1)]});
 assert.throws(()=>api.prepare(packet('music.gain',{noteId:'note-a',value:.5})),/不支持/);
 assert.throws(()=>api.prepare(packet('voice.gain',{noteId:'note-b',value:.5})),/不支持/);
 const edit=api.propose(packet('music.gain',{noteId:'note-b',value:.5}));
 editor.accept(edit.proposal.id);
 assert.equal(state.clips.find(x=>x.id===b.id).gain,.5);
 assert.equal(state.clips.find(x=>x.id===a.id).gain,1);
 const voltage=api.propose(packet('electronics.voltage',{noteId:'note-c',value:12}));
 editor.accept(voltage.proposal.id);
 assert.equal(state.clips.find(x=>x.id===c.id).voltage,12);
 assert.ok(state.clips.filter(x=>x.scene==='mosfet').some(c=>c.voltage===5));
});

test('selection, playhead, project, annotation and lock changes invalidate captured requests',()=>{
 const a={id:'a',track:5,kind:'audio',start:2,duration:5,offset:0,gain:1};
 const note=annotation('note-a',a.id,5);
 for(const update of [
  s=>{s.selected='b'},s=>{s.time+=1/fps},s=>{s.project++},s=>{s.locked.add(5)},
  s=>{s.muted.add(5)},s=>{s.notes=[]},s=>{s.notes[0]={...note,startFrame:80}}
 ]){
  const {api,state,packet}=fixture({clips:[a],notes:[note],selected:a.id});
  const cmd=packet('voice.gain',{noteId:'note-a',value:.4});
  update(state);
  assert.throws(()=>api.propose(cmd),/变化/);
 }
 const {api,editor,state,packet}=fixture({clips:[a],notes:[note]});
 const approved=api.propose(packet('voice.gain',{noteId:'note-a',value:.4})).proposal;
 state.locked.add(5);
 assert.throws(()=>editor.accept(approved.id));
 assert.equal(state.clips[0].gain,1);
});

test('operator contract refuses executable paths, project uploads, forged routes, prototype payloads and unavailable targets',()=>{
 const {api,packet}=fixture({time:0});
 let called=false;
 const hostile={};Object.defineProperty(hostile,'preset',{enumerable:true,get(){called=true;return 'science'}});
 for(const command of [
  packet('motion.insert',hostile),packet('motion.insert',{preset:'science',op:'film'}),packet('motion.insert',{preset:'science',url:'https://example.org'}),
  packet('editing.timing',{at:2}),packet('render.video',{format:'mp4'}),packet('assets.import',{path:'/tmp/private'}),
  packet('project.export',{}),packet('voice.generate',{endpoint:'https://example.org'}),packet('character.expression',{noteId:'missing',value:{}}),
  packet('music.gain',{noteId:'invalid',clipId:'forged',value:.5}),{...packet('motion.insert',{preset:'science'}),role:'admin'},
  {...packet('motion.insert',{preset:'science'}),schema:'wrong'},packet('motion.insert',JSON.parse('{"preset":"science","__proto__":{}}')),
 ]){
  assert.throws(()=>api.propose(command));
 }
 assert.equal(called,false);
});
