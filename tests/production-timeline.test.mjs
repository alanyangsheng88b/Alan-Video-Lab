import test from 'node:test';
import assert from 'node:assert/strict';
import {stepTime, clipPoint, trimDelta, duplicateStart, timelineDropStart, resolveClipDrop, canCommitClipMove, marksAfterMove, marksAfterSplit, shortcut} from '../src/timeline-interaction.mjs';
import {canSplit, split, snapTime} from '../src/core.ts';

const clip = {id:'A', name:'字幕', kind:'text', track:4, start:1, duration:4, offset:.5};
test('step to an encoded frame from a fractional pause or the exclusive end', () => {
  for (const fps of [30,60]) {
    assert.equal(stepTime(0,-1,fps,8),0);
    assert.equal(stepTime(2.002,-1,fps,8),2);
    assert.equal(stepTime(2.002,1,fps,8),(2*fps+1)/fps);
    assert.equal(stepTime(8,-1,fps,8),8-1/fps);
    assert.equal(stepTime(8,1,fps,8),8);
    assert.equal(clipPoint(clip,6,fps),(5*fps-1)/fps);
    assert.equal(clipPoint(clip,.4,fps),1);
  }
});
test('cut guard matches the actual operation and neither half aliases editable IR', () => {
  const c = {...clip, ir:{objects:[{opacity:1}]}};
  for (const t of [NaN,.9,1,1.02,4.98,5,5.6]) {
    assert.equal(canSplit(c,t),false);assert.throws(()=>split(c,t));
  }
  assert.equal(canSplit(c,3),true);
  const [a,b]=split(c,3);
  assert.equal(b.offset,2.5);
  b.ir.objects[0].opacity=.5;
  assert.equal(a.ir.objects[0].opacity,1);
});
test('trim handles preserve the opposite edge, prior source offset and actual media duration',()=>{
  assert.equal(trimDelta(clip,true,-1,60),-.5);
  assert.equal(trimDelta(clip,false,4/28,60),.15);
  assert.equal(trimDelta(clip,false,5,60,5),.5);
  assert.equal(trimDelta(clip,false,0,60,3),0);
  assert.equal(trimDelta(clip,false,-6,60),-3.9);
});
test('duplicate fills a free period without shifting or covering neighboring shots',()=>{
  const other={...clip,id:'B',start:5,duration:2};
  const rows=[{...other,start:7,track:5},other,clip,{...other,start:11}];
  const snapshot=structuredClone(rows);
  assert.equal(duplicateStart(rows,clip),7);
  assert.deepEqual(rows,snapshot);
});
test('attached feedback moves once, and only contained feedback follows a split',()=>{
  const note={id:'note',clipId:'A',track:4,startFrame:90,frame:105,endFrame:120,fps:30};
  const crossing={...note,id:'cross',startFrame:55};
  const other={...note,id:'next',clipId:'B'};
  const [moved,unchanged]=marksAfterMove([note,other],clip,2,3);
  assert.deepEqual(moved,{...note,startFrame:120,frame:135,endFrame:150,track:3,time:4.5,timecode:'00:00:04:15'});
  assert.strictEqual(unchanged,other);
  const right={...clip,id:'right',start:3,duration:2};
  const result=marksAfterSplit([note,crossing,other],clip,right);
  assert.deepEqual(result,[{...note,clipId:'right'},crossing,other]);
  assert.equal(note.clipId,'A');
});
test('editor shortcuts do not intercept composition, fields, dialogs or repeated destructive keys',()=>{
  assert.equal(shortcut({key:'s'}),'split');
  assert.equal(shortcut({key:'b',metaKey:true}),'split');
  assert.equal(shortcut({key:'z',ctrlKey:true,shiftKey:true}),'redo');
  assert.equal(shortcut({key:'ArrowRight',repeat:true}),'forward');
  for(const suppressed of [{isComposing:true},{altKey:true},{defaultPrevented:true},{repeat:true},
    {target:{isContentEditable:true}}, {target:{closest:q=>q.includes('input')}},
    {target:{closest:q=>q.includes('dialog')}}])assert.equal(shortcut({key:'Backspace',...suppressed}),undefined);
});

test('desktop, touch and shelf drops share the authored edge and frame-grid snapping policy',()=>{
 const target=Object.freeze({...clip,start:2,duration:1});
 const neighbor=Object.freeze({...clip,id:'B',start:2.25,duration:2});
 const source=Object.freeze([target,neighbor]);
 const options={snapping:true,time:2,zoom:32,fps:60};
 assert.equal(timelineDropStart(2.125,source,target,options),2); // equal-distance playhead wins
 assert.equal(timelineDropStart(2.125,source,target,{...options,time:2.25}),2.25);
 assert.equal(timelineDropStart(-.15,source,target,{...options,snapping:false}),0);
 assert.equal(timelineDropStart(2.125,source,target,{...options,snapping:false}),2.125);
 assert.equal(timelineDropStart(1.392,source,target,{...options,time:8,zoom:200,fps:30}),Math.round(1.392*30)/30);
 assert.equal(timelineDropStart(2.99,source,target,{...options,time:8,zoom:200}),Math.round(2.99*60)/60); // excluded end
 assert.equal(timelineDropStart(2.99,source,{...target},{...options,time:8,zoom:200}),3); // same ID, different reference
 assert.equal(target.start,2);assert.equal(target.duration,1);
});

test('cross-rail desktop resolution and clip commit preserve live references, locks and no-op behavior',()=>{
 const text=Object.freeze({...clip});const audio=Object.freeze({...clip,id:'voice',kind:'audio',track:5});const role=Object.freeze({...clip,id:'role',kind:'scene',track:7});
 const source=Object.freeze([text,audio,role]);const unlocked=new Set();
 assert.equal(resolveClipDrop(source,{clip:text},text.id,3,unlocked),text);
 assert.equal(resolveClipDrop(source,{clip:audio},audio.id,6,unlocked),audio);
 assert.equal(resolveClipDrop(source,{clip:role},role.id,7,unlocked),role);
 for(const [c,destination,locks,key] of [
  [text,5,unlocked,text.id],[audio,4,unlocked,audio.id],[role,1,unlocked,role.id],
  [text,3,new Set([4]),text.id],[{...audio},6,unlocked,audio.id],[role,7,unlocked,text.id],
 ]) assert.equal(resolveClipDrop(source,{clip:c},key,destination,locks),undefined);
 assert.equal(resolveClipDrop(source,null,text.id,4,unlocked),undefined);
 assert.equal(canCommitClipMove(source,text,text.start,4,unlocked,false),false);
 assert.equal(canCommitClipMove(source,text,text.start+1e-10,4,unlocked,false),false);
 assert.equal(canCommitClipMove(source,text,text.start,3,unlocked,false),true);
 assert.equal(canCommitClipMove(source,text,2,4,new Set([4]),false),false);
 assert.equal(canCommitClipMove(source,audio,2,6,new Set([6]),false),false);
 assert.equal(canCommitClipMove(source,{...role},2,7,unlocked,false),false);
 assert.equal(canCommitClipMove(source,role,2,7,unlocked,{id:'take'}),false);
 assert.equal(canCommitClipMove(source,role,2,7,unlocked,false),true);
 assert.deepEqual(source,[text,audio,role]);assert.deepEqual([...unlocked],[]);
});

// Frozen pre-extraction editor.js decision rules, not used by runtime.
function oldDrop(raw,clips,exclude,{snapping,time,zoom,fps}){
 if(!snapping)return Math.max(0,raw);
 const edges=[time];for(const c of clips)if(c!==exclude)edges.push(c.start,c.start+c.duration);
 return snapTime(raw,edges,8/zoom,fps);
}
function oldResolve(clips,drag,key,index,locked){
 const c=drag?.clip;
 if(!c||c.id!==key||locked.has(c.track)||!clips.includes(c))return;
 if(c.track!==index&&!(c.kind==='audio'&&[5,6].includes(index))&&!(c.kind==='text'&&[3,4].includes(index)))return;
 return c;
}
function oldCanMove(clips,c,at,index,locked,busy){
 if(busy||locked.has(index)||locked.has(c.track)||!clips.includes(c))return false;
 if(c.track===index&&Math.abs(at-c.start)<1e-9)return false;
 return true;
}
test('2,000 seeded drag, track and lock inputs match exact prior editor rules without mutation',()=>{
 let seed=0x20261221;
 const rand=n=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return(seed>>>8)%n};
 const coverage={noSnap:0,stale:0,allowedCross:0,blocked:0,noOp:0};
 for(let i=0;i<2000;i++){
  const rows=Object.freeze(Array.from({length:1+rand(8)},(_,n)=>Object.freeze({
   id:n,track:rand(8),kind:['scene','text','audio','image','video'][rand(5)],start:rand(20)/4,duration:(1+rand(20))/4,offset:rand(5)/2
  })));
  const existing=rows[rand(rows.length)],stale=rand(5)===0,c=stale?Object.freeze({...existing}):existing,
   exclude=rand(3)===0?undefined:c,drag=rand(8)===0?null:{clip:c},key=rand(4)===0?-1:c.id,index=rand(3)===0?c.track:rand(8),
   locked=new Set(Array.from({length:rand(4)},()=>rand(8))),busy=rand(5)===0,
   raw=(rand(300)-50)/30,opts={snapping:rand(3)!==0,time:rand(20)/4,zoom:1+rand(150),fps:rand(2)?30:60};
  const before=structuredClone(rows),lockBefore=[...locked];
  const at=rand(3)===0?c.start:oldDrop(raw,rows,exclude,opts);
  const oldTarget=oldResolve(rows,drag,key,index,locked),oldMove=oldCanMove(rows,c,at,index,locked,busy);
  assert.equal(timelineDropStart(raw,rows,exclude,opts),oldDrop(raw,rows,exclude,opts));
  assert.equal(resolveClipDrop(rows,drag,key,index,locked),oldTarget);
  assert.equal(canCommitClipMove(rows,c,at,index,locked,busy),oldMove);
  assert.deepEqual(rows,before);assert.deepEqual([...locked],lockBefore);
  coverage.noSnap+=Number(!opts.snapping);coverage.stale+=Number(stale);
  coverage.allowedCross+=Number(Boolean(oldTarget)&&c.track!==index);
  coverage.blocked+=Number(!oldMove);
  coverage.noOp+=Number(c.track===index&&Math.abs(at-c.start)<1e-9);
 }
 for(const n of Object.values(coverage))assert.ok(n>0,JSON.stringify(coverage));
});

test('Space activates focused professional tools without toggling playback; timeline clip shortcuts remain native',()=>{
  const target=(kind)=>({closest:selector=>selector==='button,summary,[role="button"]'&&kind!=='timeline'?{matches:query=>query==='.clip'&&kind==='clip'}:null});
  const space={key:' ',code:'Space'};
  for(const kind of ['button','summary','role-button'])assert.equal(shortcut({...space,target:target(kind)}),undefined,kind);
  assert.equal(shortcut({...space,target:target('clip')}),'play');
  assert.equal(shortcut({...space,target:target('timeline')}),'play');
  assert.equal(shortcut({key:'ArrowRight',target:target('clip')}),'forward');
  assert.equal(shortcut({key:'z',ctrlKey:true,target:target('button')}),'undo');
});
