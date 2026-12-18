import test from 'node:test';
import assert from 'node:assert/strict';
import {createProductionStudio} from '../src/production-studio.mjs';
import {acknowledgeCue} from '../src/production-cue.mjs';
import {createEditCommands} from '../src/edit-commands.mjs';
import {compileFilm} from '../src/film-director.mjs';
import {electronicsScene} from '../src/electronics-library.mjs';
import {validateScene} from '../src/scene-ir.mjs';
import {applyCinematicSet} from '../src/cinematic-sets.mjs';

function fixture(initial={}){
 const state={epoch:0,project:1,ratio:'16:9',fps:30,clips:[],notes:[],muted:new Set(),locked:new Set(),...initial};
 const history=[];
 const studio=createProductionStudio({
  read:()=>state,
  commit:change=>{
   const {clips,notes,ratio,fps}=state;history.push({clips,notes,ratio,fps});
   Object.assign(state,change);state.epoch++;state.exported=false;
  },
  undo:()=>{Object.assign(state,history.pop());state.epoch++}
 });
 const editor=createEditCommands({read:()=>state,getProduction:()=>studio});
 const plan=packet=>studio.plan({revision:studio.describe().revision,...packet});
 const film=(options={})=>plan({op:'film',topic:'氮化镓为什么开关快？',duration:15,ratio:'16:9',fps:30,placement:'replace',...options});
 return {state,studio,editor,history,plan,film,apply:packet=>studio.accept(plan(packet).id)};
}
const voice={id:'personal-voice',track:5,kind:'audio',name:'private.wav',asset:'bundled-audio-key',start:0,offset:0,duration:15,gain:1};

test('native endpoint: review, decline, accept once, export truth and rollback on the real timeline',()=>{
 const {state,studio,editor,history,film}=fixture();
 assert.equal(editor.production,studio);
 assert.equal(createEditCommands({read:()=>state}).production,null);
 assert.equal(studio.describe().steps.length,7);
 assert.ok(studio.describe().steps.every(x=>!x.done));
 const rejected=film();
 assert.equal(studio.pending().id,rejected.id);
 studio.reject(rejected.id);
 assert.equal(studio.pending(),null);
 assert.throws(()=>studio.accept(rejected.id));
 assert.equal(history.length,0);
 const preview=film({fps:60,ratio:'9:16'}),first=preview.shots[0].text;
 preview.shots[0].text='不能改变待审工程';
 assert.equal(studio.pending().shots[0].text,first);
 assert.equal(state.clips.length,0);
 studio.accept(preview.id);
 const doc=studio.describe();
 assert.equal(doc.script[0].text,first);
 assert.equal(doc.fps,60);assert.equal(doc.ratio,'9:16');
 assert.equal(doc.actors.length,preview.shots.length);
 assert.equal(doc.scenes.length,1);
 assert.deepEqual(doc.steps.map(x=>x.done),[true,true,true,true,false,true,false]);
 assert.ok(doc.steps.every((x,i)=>x.id===i+1&&x.detail&&x.title));
 assert.ok(state.clips.filter(c=>c.track===7).every(c=>Number.isInteger(c.ir.presenter.face.performanceSeed)));
 assert.equal(history.length,1);assert.throws(()=>studio.accept(preview.id));
 studio.rollback(preview.id);
 assert.deepEqual(state.clips,[]);assert.equal(state.ratio,'16:9');
 assert.throws(()=>studio.rollback(preview.id));
});

test('six local templates produce valid editable geometry, timed shots and unique IDs on repeated append',()=>{
 for(const topic of ['GaN','SiC','MOSFET','运放','ADC','PCB']){
  const {state,studio,film}=fixture();
  const p=film({topic,duration:10});
  const lines=p.shots.map((x,i)=>i===0?'大A带你看器件！':x.text);
  studio.accept(film({topic,duration:10,lines}).id);
  const originals=state.clips.slice(),firstActor=originals.find(c=>c.track===7);
  const q=film({topic,duration:10,placement:'append'});studio.accept(q.id);
  assert.equal(q.shots[0].start,10);
  assert.equal(studio.describe().duration,20);assert.equal(studio.describe().script[0].text,lines[0]);
  assert.equal(state.clips.find(c=>c.track===7),firstActor);
  assert.equal(new Set(state.clips.map(c=>c.id)).size,state.clips.length);
  for(const c of state.clips)if(c.ir)assert.doesNotThrow(()=>validateScene(c.ir));
 }
});

test('script replaces only intended captions and unvoiced matching visemes; real audio is never overwritten',()=>{
 const {state,studio,film,plan}=fixture();studio.accept(film().id);
 const original=state.clips.slice(),voiceActor=original.find(c=>c.track===7);
 const {id}=studio.describe().script[0];
 const edit=plan({op:'script',lines:[{id,text:'芯片中，栅极控制沟道。'}]});
 assert.equal(state.clips.find(c=>c.id===id).text,original.find(c=>c.id===id).text);
 studio.accept(edit.id);
 const after=state.clips.find(c=>c.id===voiceActor.id);
 assert.notDeepEqual(after.ir.presenter.face.speech,voiceActor.ir.presenter.face.speech);
 assert.notDeepEqual(after.ir.presenter.face.visemes,voiceActor.ir.presenter.face.visemes);
 assert.equal(state.clips.at(-1),original.at(-1));
 state.clips.push(voice);state.epoch++;
 const voiced=plan({op:'script',lines:[{id,text:'保留实录，不重写口型。'}]});
 assert.match(voiced.summary,/配音/);
 studio.accept(voiced.id);
 assert.equal(state.clips.find(c=>c.id===after.id),after);
 assert.equal(state.clips.at(-1),voice);
 // Coverage is not consent. After changing a voiced line it must be
 // acknowledged before leaving the narration stage, even for old projects.
 const pending=studio.describe();
 assert.equal(pending.counts.voicedCaptions,pending.script.length);
 assert.equal(pending.counts.staleCaptions,1);
 assert.equal(pending.steps[4].done,false);
 const line=state.clips.find(c=>c.id===id);
 const kept=acknowledgeCue(line,state);
 state.clips=state.clips.map(c=>c===line?kept:c);state.epoch++;
 assert.equal(studio.describe().counts.staleCaptions,0);
 assert.equal(studio.describe().script[0].voiceRetained,true);
 assert.equal(state.clips.find(c=>c.id===after.id),after);
 assert.equal(state.clips.at(-1),voice);
 assert.equal(studio.describe().steps[4].done,true);
 assert.equal(studio.describe().exported,false);
 state.exported=true;assert.equal(studio.describe().steps[6].done,true);
 assert.doesNotMatch(JSON.stringify(studio.describe()),/private\.wav|bundled-audio-key/);
 state.muted.add(5);assert.equal(studio.describe().steps[4].done,false);
});

test('scoped 3D set, gesture and camera changes preserve other tracks, marks, speech, root and light keys',()=>{
 const {studio,state,film,apply}=fixture();studio.accept(film().id);
 const {actors,scenes}=studio.describe();
 const actor=state.clips.find(c=>c.id===actors[0].id);
 const base=state.clips.find(c=>c.id===scenes[0].id);
 apply({op:'scene',id:base.id,set:'studio'});
 assert.equal(studio.describe().scenes[0].set,'studio');
 assert.equal(state.clips.find(c=>c.id===actor.id),actor);
 const scene=state.clips.find(c=>c.id===base.id);
 assert.deepEqual(scene.ir,applyCinematicSet(base.ir,'studio'));
 apply({op:'motion',id:actor.id,motion:'think'});
 const performer=state.clips.find(c=>c.id===actor.id).ir.presenter;
 assert.equal(performer.take[0].mode,'think');
 assert.deepEqual(performer.face,actor.ir.presenter.face);
 assert.deepEqual(performer.take[0].position,actor.ir.presenter.take[0].position);
 assert.equal(performer.take[0].yaw,actor.ir.presenter.take[0].yaw);
 apply({op:'camera',id:base.id,fov:47,grade:.52});
 const changed=state.clips.find(c=>c.id===base.id);
 assert.equal(changed.ir.camera.fov,47);
 assert.equal(changed.ir.cinema.grade,.52);
 assert.equal(changed.ir.cinema.exposure,base.ir.cinema.exposure);
 assert.deepEqual(changed.ir.tracks,base.ir.tracks);
 state.notes=[{clipId:base.id,objectId:changed.ir.objects.find(o=>o.id.startsWith('cineSet_')).id}];state.epoch++;
 assert.throws(()=>apply({op:'scene',id:base.id,set:'solid'}));
});

test('replacement removes stale annotations only on accept, protects locked tracks, and obeys the 60s limit',()=>{
 const notes=[{id:'reviewed',clipId:voice.id}];
 const {state,studio,film}=fixture({clips:[voice],notes});
 assert.throws(()=>film({placement:'append',duration:46}));
 assert.throws(()=>film({placement:'append',fps:60}));
 state.locked.add(5);assert.throws(()=>film());
 const append=film({placement:'append'});studio.accept(append.id);
 assert.equal(state.notes,notes);assert.equal(state.clips[0],voice);
 state.locked.clear();const replace=film();
 assert.equal(state.notes,notes);studio.accept(replace.id);
 assert.deepEqual(state.notes,[]);studio.rollback(replace.id);
 assert.equal(state.notes,notes);assert.equal(state.clips[0],voice);
});

test('revisions cover project, track state, intervening edits and busy gestures; old approvals cannot consume history',()=>{
 for(const mutate of [s=>s.epoch++,s=>s.project++,s=>s.muted.add(7),s=>s.locked.add(4),s=>s.ratio='1:1',s=>s.fps=60]){
  const {state,studio,film}=fixture();const proposal=film();
  mutate(state);assert.throws(()=>studio.accept(proposal.id));assert.equal(studio.pending(),null);
 }
 const {state,studio,film,history}=fixture();const proposal=film();
 state.blocked=true;assert.throws(()=>studio.accept(proposal.id));
 state.blocked=false;studio.accept(proposal.id);state.epoch++;
 assert.throws(()=>studio.rollback(proposal.id));assert.equal(history.length,1);
});

test('the closed packet vocabulary rejects getters, malformed lines, bad IDs, stale plans and silent partial writes',()=>{
 const {state,studio,film,plan}=fixture();
 let runs=0;
 assert.throws(()=>studio.plan({get op(){runs++;return 'film'}}));assert.equal(runs,0);
 const old=film();
 for(const invalid of [{extra:'text'},{topic:'其他'},{ratio:'png'},{fps:25},{placement:'wipe'},{lines:[]},{duration:2},{duration:70},{duration:'15'}])
  assert.throws(()=>film(invalid));
 studio.accept(old.id);
 const id=studio.describe().script[0].id,prior=JSON.stringify(state.clips);
 const line={id,text:'安全的修改'};
 for(const lines of [[line,line],[line,{id:'missing',text:'不允许'}],[{id,text:''}],[{id,text:'A'.repeat(181)}],[{...line,op:'script'}],Array(2)])
  assert.throws(()=>plan({op:'script',lines}));
 const scene=studio.describe().scenes[0].id;
 for(const operation of [{op:'scene',id:scene,set:'__proto__'},{op:'camera',id:scene,grade:.2,fov:200},{op:'motion',id:scene,motion:'wave'}])
  assert.throws(()=>plan(operation));
 assert.equal(JSON.stringify(state.clips),prior);
});

test('a native /film or FILM_SPEC storyboard produces a reviewed shot without allowing arbitrary remote timeline payloads',()=>{
 const raw={title:'原理演示',shots:[{duration:8,motion:'explain',narration:'沿着线路看信号。',target:null,scene:electronicsScene('pcb',{duration:8})}]};
 const film=compileFilm(raw,8,'16:9',30);
 const {state,studio,plan}=fixture();
 const propose=doc=>plan({op:'storyboard',ratio:'16:9',fps:30,duration:8,placement:'replace',source:JSON.stringify(doc)});
 for(const input of [raw,film]){
  const p=propose(input);assert.equal(p.shots[0].text,raw.shots[0].narration);studio.accept(p.id);
  assert.equal(state.clips.length,3);assert.equal(studio.describe().scenes.length,1);
 }
 for(const mutate of [x=>x.clips.push(voice),x=>x.clips[1].start=.1,x=>x.clips[0].ir.objects[0].url='https://example.test',x=>x.narration[0].text='其他']){
  const bad=structuredClone(film);mutate(bad);assert.throws(()=>propose(bad));
 }
});

test('stage five does not mark missing assets or a silent appended section as voiced',()=>{
 const {studio,state,film}=fixture({hasAsset:key=>key===voice.asset});
 studio.accept(film().id);state.clips.push(voice);state.epoch++;
 assert.equal(studio.describe().steps[4].done,true);
 state.hasAsset=()=>false;assert.equal(studio.describe().steps[4].done,false);
 state.hasAsset=()=>true;studio.accept(film({placement:'append'}).id);
 const partial=studio.describe();
 assert.equal(partial.steps[4].done,false);assert.equal(partial.counts.voicedCaptions,4);
 state.clips.push({...voice,id:'next',start:15});state.epoch++;
 assert.equal(studio.describe().steps[4].done,true);
});

test('silent script changes preserve custom lip keys; gesture clock preserves sub-frame root animation',()=>{
 const {studio,state,film,apply}=fixture();studio.accept(film().id);
 const actor=state.clips.find(c=>c.track===7),p=actor.ir.presenter;
 const t=.147;
 const authored={...p.take[1],time:t,position:[-7.25,-2.8,2.52]};
 p.take.splice(2,0,authored);
 p.face.speech=[{time:0,value:0},{time:.5,value:.5},{time:1,value:0}];
 state.epoch++;
 apply({op:'script',lines:[{id:studio.describe().script[0].id,text:'不同的字幕，保留手工调整。'}]});
 assert.equal(state.clips.find(c=>c.id===actor.id),actor);
 apply({op:'motion',id:actor.id,motion:'explain'});
 const changed=state.clips.find(c=>c.id===actor.id).ir.presenter;
 assert.deepEqual(changed.take.find(k=>k.time===t)?.position,authored.position);
 assert.deepEqual(changed.face.speech,p.face.speech);
});

test('structured narration and rendering require a current reviewed timeline and actual local results',async()=>{
 const fx=fixture();fx.studio.accept(fx.film().id);
 const {state}=fx;let voiceCalls=0,renders=0,release;
 const api=createProductionStudio({
  read:()=>state,undo:()=>{state.clips=state.clips.filter(c=>c.track!==5);state.epoch++},
  narrate:async({script,duration,revision})=>{
   voiceCalls++;
   assert.equal(revision,api.describe().revision);assert.equal(script.length,4);assert.equal(duration,15);
   script[0].text='不得影响工程';await new Promise(done=>release=done);
   state.clips=[...state.clips.filter(c=>c.track!==5),{...voice,id:'made-'+voiceCalls}];state.epoch++;
   return {duration,lipSync:true,alignment:'native',asset:'not exposed'};
  },
  render:async({format,quality})=>{
   renders++;assert.equal(quality,720);assert.equal(format,'webm');
   state.exported=true;return {format,bytes:13456,blob:'not exposed'};
  }
 });
 const rev=()=>api.describe().revision;
 const render=()=>api.render({revision:rev(),format:'webm',quality:720});
 await assert.rejects(fx.studio.narrate({revision:fx.studio.describe().revision}));
 await assert.rejects(fx.studio.render({revision:fx.studio.describe().revision,format:'mp4',quality:720}));
 await assert.rejects(api.narrate({revision:rev(),provider:'remote'}));
 await assert.rejects(api.render({revision:rev(),format:'gif',quality:720}));
 await assert.rejects(api.render({revision:rev(),format:'webm',quality:2160}));
 const revision=rev(),narration=api.narrate({revision});
 await assert.rejects(render());await assert.rejects(api.narrate({revision}));
 release();const heard=await narration;
 assert.equal(heard.duration,15);assert.equal(heard.alignment,'native');assert.ok(!('asset' in heard));
 assert.notEqual(api.describe().script[0].text,'不得影响工程');
 await assert.rejects(api.narrate({revision}));
 await assert.rejects(api.narrate({revision:rev()}));assert.equal(voiceCalls,1);
 const rendered=await render();
 assert.equal(rendered.bytes,13456);assert.equal(renders,1);assert.ok(!('blob' in rendered));
 assert.equal(api.describe().exported,true);
 api.rollback(heard.id);assert.equal(api.describe().counts.voice,0);
 state.clips.push(voice);state.epoch++;
 const replacement=api.narrate({revision:rev(),replace:true});release();await replacement;
 assert.equal(voiceCalls,2);
});

test('host failures, stale project, pending review, cancelled or empty exports never report success',async()=>{
 const fx=fixture();fx.studio.accept(fx.film().id);
 const {state}=fx;
 const setup=hooks=>createProductionStudio({read:()=>state,...hooks});
 const render=api=>api.render({revision:api.describe().revision,format:'mp4',quality:1080});
 for(const result of [null,{format:'mp4',bytes:0},{format:'webm',bytes:3000},{format:'mp4',bytes:3000}]){
  state.exported=false;await assert.rejects(render(setup({render:async()=>result})));
 }
 const failing=setup({render:async()=>{throw Error('取消导出')},narrate:async()=>({duration:15})});
 await assert.rejects(render(failing),/取消导出/);
 await assert.rejects(failing.narrate({revision:failing.describe().revision}));
 const stale=setup({render:async()=>{state.epoch++;state.exported=true;return {format:'mp4',bytes:30}}});
 await assert.rejects(render(stale));
 const pending=stale.plan({op:'motion',motion:'show',id:stale.describe().actors[0].id,revision:stale.describe().revision});
 await assert.rejects(render(stale));
 assert.equal(stale.pending().id,pending.id);
});
