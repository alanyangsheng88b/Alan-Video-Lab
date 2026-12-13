import test from 'node:test';
import assert from 'node:assert/strict';
import {stepTime, clipPoint, trimDelta, duplicateStart, marksAfterMove, marksAfterSplit, shortcut} from '../src/timeline-interaction.mjs';
import {canSplit, split} from '../src/core.ts';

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
