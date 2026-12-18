import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createEditCommands} from '../src/edit-commands.mjs';
import {validateScene} from '../src/scene-ir.mjs';
import {buildScultaScene} from '../src/sculta-scene.mjs';
import {objects,inScope,validateMarks} from '../src/review-marks.mjs';

const source=JSON.parse(await readFile(new URL('../public/sculta-examples/mosfet.json',import.meta.url),'utf8'));
const ir=await buildScultaScene(source,{mode:'demo',view:'hybrid'});
function fixture(objectId='@lighting',text='主光改为 120%'){
 const c={id:'shot',track:1,kind:'scene',scene:'generated',start:2,duration:6,offset:3,ir:structuredClone(ir)};
 const [note]=validateMarks([{id:'n',tool:'arrow',text,x1:.7,y1:.2,x2:.5,y2:.5,
  frame:210,startFrame:120,endFrame:479,fps:60,track:c.track,clipId:c.id,objectId}]);
 const s={clips:[c,{...structuredClone(c),id:'next',start:8}],fps:60,epoch:0,notes:[note],locked:new Set(),muted:new Set()};
 const undo=[];
 const api=createEditCommands({read:()=>s,commit:clips=>{undo.push(s.clips);s.clips=clips;s.epoch++},
  undo:()=>{s.clips=undo.pop();s.epoch++},renderComparison:async x=>x});
 const packet=(...ops)=>({noteId:note.id,revision:api.revision(),
  operations:ops.map(([op,value])=>({op,value,clipId:c.id,objectId:note.objectId}))});
 return {api,s,c,note,packet,undo};
}
const body=c=>c.ir.objects.find(o=>o.id==='body');

test('real MOSFET PBR edit is local, reversible and does not reveal the mesh in the brief',async()=>{
 const {note,s,api,c,undo,packet}=fixture('body','把环氧塑封体的粗糙度调到 32%');
 const brief=api.brief(note);
 assert.equal(brief.target.roughness,body(c).roughness);
 assert.equal(brief.target.metalness,body(c).metalness);
 assert.ok(!JSON.stringify(brief).includes('positions')&&!JSON.stringify(brief).includes('centersMm'));
 assert.deepEqual(api.suggest(note),packet(['material.roughness',.32]));
 const before=structuredClone(s.clips),expected=structuredClone(before);
 Object.assign(body(expected[0]),{roughness:.32,metalness:.1});
 const p=api.propose(packet(['material.roughness',.32],['material.metalness',.1]),note);
 const compared=await api.renderComparison(p.id);
 assert.deepEqual(compared.after,expected);assert.deepEqual(s.clips,before);
 api.accept(p.id);assert.equal(undo.length,1);
 assert.deepEqual(s.clips,expected);assert.deepEqual(validateScene(s.clips[0].ir),expected[0].ir);
 api.rollback(p.id);assert.deepEqual(s.clips,before);
});

test('scene rig edits: absolute light gains, exposure and environment preserve geometry and timing',()=>{
 const {note,s,api,c,undo,packet}=fixture();
 assert.ok(objects(c).some(o=>o.id==='@lighting'));assert.ok(inScope(note,s));
 assert.equal(api.describe().clips[0].hasLighting,true);
 const {target,example,allowed}=api.brief(note);
 assert.deepEqual([target.keyGain,target.fillGain,target.rimGain],[1,1,1]);
 assert.equal(target.environment,ir.cinema.environment);
 assert.ok(!JSON.stringify(target).includes('section'));
 for(const op of ['lighting.keyGain','lighting.fillGain','lighting.rimGain','lighting.environment',
  'lighting.exposure','lighting.bloom','lighting.grade','lighting.ssao'])assert.ok(allowed.some(a=>a.op===op));
 assert.deepEqual(api.suggest(note),packet(['lighting.keyGain',1.2]));
 const before=structuredClone(s.clips),expected=structuredClone(before);
 const ignored=api.propose(example,note);api.reject(ignored.id);
 assert.deepEqual(s.clips,before);assert.equal(undo.length,0);
 const fields={keyGain:1.2,fillGain:0,rimGain:2,exposure:.75,environment:.83,bloom:.3};
 Object.assign(expected[0].ir.cinema,fields);
 const p=api.propose(packet(...Object.entries(fields).map(([key,v])=>['lighting.'+key,v])),note);
 assert.deepEqual(p.diff.map(d=>d.before),[1,1,1,ir.cinema.exposure,ir.cinema.environment,ir.cinema.bloom]);
 api.accept(p.id);assert.equal(undo.length,1);assert.deepEqual(s.clips,expected);
 api.rollback(p.id);assert.deepEqual(s.clips,before);
});

test('light schema is bounded, optional and closed',()=>{
 assert.deepEqual(validateScene(ir),ir);
 const scene=structuredClone(ir);scene.cinema.keyGain=0;
 assert.equal(validateScene(scene).cinema.keyGain,0);
 for(const k of ['keyGain','fillGain','rimGain'])for(const value of [null,'1',false,NaN,Infinity,2.01,-.01]){
  assert.throws(()=>validateScene({...ir,cinema:{...ir.cinema,[k]:value}}));
 }
 assert.throws(()=>validateScene({...ir,cinema:{...ir.cinema,arbitraryGain:1}}));
});

test('partial marks never broaden to static look edits; actor overlays, legacy shots and diagnostic passes cannot claim a rendered rig',()=>{
 for(const [id,action] of [['@lighting','lighting.keyGain'],['body','material.metalness']]){
  const {s,note,api,packet,undo}=fixture(id);note.startFrame++;
  assert.throws(()=>api.propose(packet([action,.21]),note));
  assert.equal(undo.length,0);assert.equal(s.clips.length,2);
 }
 for(const change of [x=>x.track=7,x=>x.ir.version=1,x=>delete x.ir.cinema,x=>x.style='wire']){
  const {s,note,c,api}=fixture();change(c);note.track=c.track;
  assert.equal(inScope(note,s),false);assert.throws(()=>api.brief(note));
 }
 const x=fixture('body');body(x.c).material='glass';
 assert.throws(()=>x.api.propose(x.packet(['material.metalness',.8]),x.note));
});

test('no mixed scope, silent no-op, stale acceptance or field injection; a rig mark protects the shot during trim',()=>{
 const {s,note,api,packet,undo}=fixture(),before=structuredClone(s.clips);
 for(const invalid of [['lighting.grade',1.3],['lighting.ssao',-.02],['lighting.fillGain','1.5'],
  ['lighting.environment',NaN],['material.metalness',.11],['lighting.keyGain',.7],['lighting.exposure',.2],
  ['lighting.fillGain',1],['lighting.__proto__',.2],['lighting.environmentSource','local']]){
  assert.throws(()=>api.propose(packet(['lighting.keyGain',.9],invalid),note));
 }
 const pending=api.propose(api.suggest(note),note);
 s.locked.add(1);assert.throws(()=>api.accept(pending.id));s.locked.clear();
 const trim={...note,id:'trim',objectId:null,text:'从开头裁掉 0.2 秒'};s.notes.push(trim);
 assert.throws(()=>api.propose(api.suggest(trim),trim),/其他批注/);
 assert.deepEqual(s.clips,before);assert.equal(undo.length,0);
});
