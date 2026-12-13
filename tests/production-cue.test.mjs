import assert from 'node:assert/strict';
import test from 'node:test';
import {createProductionStudio} from '../src/production-studio.mjs';
import {planGuidedFilm} from '../src/guided-science.mjs';
import {encodeVoice,VOICE_RATE as hz,canonicalVoice} from '../src/production-pcm.mjs';

const caption={id:'line',kind:'text',track:4,start:3,duration:3,offset:0,text:'原来的字幕'};
const voice={id:'narration',kind:'audio',track:5,asset:'original',gain:.8,start:1,duration:9,offset:2};
const music={...voice,id:'music',track:6};
const previous={...caption,id:'other',start:0};
const take=seconds=>new File([encodeVoice(Float32Array.from({length:seconds*hz},(_,i)=>.1*Math.sin(i/6)))],
 'test.wav',{type:'audio/wav'});

test('script and undo report a changed line separately from physical audio coverage',()=>{
 const s={clips:[caption,voice,music],epoch:0,fps:30,ratio:'16:9'};
 const history=[],api=createProductionStudio({read:()=>s,
  commit:({clips})=>{history.push(s.clips);s.clips=clips;s.epoch++},
  undo:()=>{s.clips=history.pop();s.epoch++}});
 const edit=api.plan({op:'script',revision:api.describe().revision,lines:[{id:caption.id,text:'新台词'}]});
 api.accept(edit.id);
 assert.equal(api.describe().counts.staleCaptions,1);
 assert.equal(api.describe().script[0].voiceStale,true);
 assert.equal(api.describe().counts.voicedCaptions,1);
 assert.match(api.describe().steps[4].detail,/旁白需更新/);
 assert.equal(s.clips[1],voice);assert.equal(s.clips[2],music);
 api.rollback(edit.id);
 assert.equal(api.describe().counts.staleCaptions,0);
 assert.deepEqual(s.clips,[caption,voice,music]);
});

import {clearVoicedCaptions,prepareCue,voiceStale,writeCaption} from '../src/production-cue.mjs';
import {createEditCommands} from '../src/edit-commands.mjs';

test('annotations mark only the accepted caption slice with an overlapping voice',()=>{
 const note={id:'mark',tool:'box',text:'字幕改为新的讲解',fps:30,track:4,clipId:caption.id,
  objectId:null,x1:.1,y1:.2,x2:.9,y2:.7,frame:125,startFrame:120,endFrame:149};
 const s={clips:[caption,voice,music],notes:[note],fps:30,epoch:0,locked:new Set(),muted:new Set()};
 const api=createEditCommands({read:()=>s,commit:clips=>{s.clips=clips;s.epoch++}});
 const draft=api.propose(api.suggest(note),note);
 assert.equal(s.clips[0],caption);
 api.accept(draft.id);
 assert.deepEqual(s.clips.filter(voiceStale).map(k=>[k.start,k.duration,k.text]),[[4,1,'新的讲解']]);
 assert.equal(s.clips.at(-2),voice);assert.equal(s.clips.at(-1),music);
});

test('manual text edits preserve first transcript through save, and reverting it clears status',()=>{
 const c={...caption};writeCaption(c,'版本二',[voice]);writeCaption(c,'版本三',[voice]);
 const restored=JSON.parse(JSON.stringify(c));assert.equal(restored.voiceBaseline,caption.text);
 assert.equal(voiceStale(restored),true);
 writeCaption(restored,caption.text,[voice]);assert.deepEqual(restored,caption);
 for(const items of [[],[music],[{...voice,start:6}],[{...voice,duration:2}]]){
  const edited=writeCaption({...caption},'无旁白',items);assert.equal(voiceStale(edited),false);
 }
 assert.equal(voiceStale(writeCaption({...caption,track:3},'标注',[voice])),false);
 const rev=writeCaption({...previous},'前一句',[voice]);
 const covered=clearVoicedCaptions([c,rev,music],0,3);
 assert.equal(covered[0],c);assert.equal(voiceStale(covered[1]),false);assert.equal(covered[2],music);
});

test('replace only the selected cue, preserve exact source offsets, other clips, sound and facial controls',async()=>{
 const actors=planGuidedFilm('氮化镓',6).clips.filter(a=>a.track===7);
 const first={...actors[0],id:'first'},target={...actors[1],id:'actor'};
 target.ir.presenter.face.expression='curious';
 const c=writeCaption({...caption},'新的讲解',[voice]);
 const clips=[previous,c,voice,music,first,target],before=structuredClone(clips);
 const draft=await prepareCue(c,{clips,locked:new Set()},take(1.5));
 assert.deepEqual(clips,before);assert.equal(draft.alignment,'estimated');assert.equal(draft.lipSync,true);
 assert.equal(draft.clips[0],previous);assert.equal(voiceStale(draft.clips[1]),false);
 assert.ok(draft.clips.includes(first));assert.ok(draft.clips.includes(music));
 const revised=draft.clips.find(k=>k.id===target.id);
 assert.equal(revised.ir.presenter.face.expression,'curious');
 assert.notDeepEqual(revised.ir.presenter.face.speech,target.ir.presenter.face.speech);
 const audio=draft.clips.filter(k=>k.track===5).sort((a,b)=>a.start-b.start);
 assert.equal(new Set(draft.clips.map(a=>a.id)).size,draft.clips.length);
 assert.deepEqual(audio.map(k=>[k.start,k.duration,k.offset,k.gain,k.asset]),
  [[1,2,2,.8,'original'],[3,3,0,.8,draft.key],[6,4,7,.8,'original']]);
 const pcm=canonicalVoice(await draft.file.arrayBuffer(),hz*3);
 assert.ok(pcm.some(x=>x>.05));assert.ok(pcm.slice(hz*1.5).every(x=>x===0));
});

test('unsafe replacements reject before mutation: locks, multiple voices, marks, overlap, overlong or silent file',async()=>{
 const actor={id:'actor',track:7,start:3,duration:3,ir:{presenter:{}}};
 const state={clips:[caption,voice,actor],locked:new Set()},before=structuredClone(state);
 for(const track of [4,5,7])await assert.rejects(prepareCue(caption,{...state,locked:new Set([track])},take(1)),/解锁/);
 for(const [other,pattern] of [[caption,/字幕有重叠/],[actor,/多位/],[voice,/多段旁白/]]){
  const clips=[...state.clips,{...other,id:'ambiguous'}];
  await assert.rejects(prepareCue(caption,{...state,clips},take(1)),pattern);
 }
 await assert.rejects(prepareCue(caption,{...state,notes:[{clipId:voice.id}]},take(1)),/批注/);
 await assert.rejects(prepareCue(caption,state,take(3.5)),/超过/);
 await assert.rejects(prepareCue(caption,state,new File([encodeVoice(new Float32Array(hz))],'silent.wav',{type:'audio/wav'})),/有效声音/);
 assert.deepEqual(state,before);
});
