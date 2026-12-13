import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile} from 'node:fs/promises';
import {applyCinematicSet,cinematicSets,cinematicSetOf} from '../src/cinematic-sets.mjs';
import {validateScene} from '../src/scene-ir.mjs';
import {buildScultaScene} from '../src/sculta-scene.mjs';

const fixture=JSON.parse(await readFile(new URL('../public/sculta-examples/mosfet.json',import.meta.url)));
// Start at the same JSON boundary as a reopened project (signed zeros included).
const ir=JSON.parse(JSON.stringify(await buildScultaScene(fixture,{mode:'demo',view:'hybrid'})));
const stage={id:'lessonStage',name:'讲解台',shape:'box',position:[-.08,-.08,.04],
 scale:[6.25,.16,2.82],rotation:[0,0,0],color:'#19344d',opacity:1,metalness:.14,roughness:.78};
const lesson=validateScene({...ir,objects:[...ir.objects,stage]});

test('editable sets preserve CAD triangles, source record, section, camera and keyframes across a project round trip',()=>{
 const input=structuredClone(lesson);
 let result=input;
 for(const name of Object.keys(cinematicSets)){
  result=applyCinematicSet(result,name);
  assert.deepEqual(input,lesson);
  assert.notEqual(input,result);
  assert.equal(cinematicSetOf(result),name);
  assert.deepEqual(validateScene(JSON.parse(JSON.stringify(result))),result);
  assert.deepEqual({...result,objects:result.objects.slice(0,lesson.objects.length)},lesson);
  const parts=result.objects.slice(lesson.objects.length);
  assert.ok(parts.every(o=>o.shape!=='mesh'),'a prop cannot participate in CAD measurement');
  assert.ok(parts.length<=36);
  const textureBytes=parts.reduce((a,o)=>a+Object.values(o.maps??{}).reduce((n,t)=>n+t.width*t.height*4,0),0);
  assert.ok(textureBytes<=24576);
  if(name==='lab'){
   assert.equal(parts.find(o=>o.id==='cineSet_lab_ring').parent,'lessonStage');
   assert.equal(parts.find(o=>o.id==='cineSet_lab_trace').shape,'tube');
  }
 }
 assert.deepEqual(result,lesson);
 assert.equal(applyCinematicSet(lesson,'solid',{color:'#102030'}).background,'#102030');
});

test('same-set changes do not reset edited props, orphan user keyframes or invent a platform',()=>{
 const lab=applyCinematicSet(ir,'lab');
 assert.ok(!lab.objects.some(o=>o.id==='cineSet_lab_ring'));
 const lamp=lab.objects.find(o=>o.id==='cineSet_lab_rim');
 lamp.color='#ff8500';
 lab.tracks.push({object:lamp.id,property:'opacity',keys:[{time:0,value:1},{time:2,value:.3}]});
 const saved=structuredClone(lab);
 assert.deepEqual(applyCinematicSet(lab,'lab'),saved);
 assert.throws(()=>applyCinematicSet(lab,'studio'),/track target/);
 assert.deepEqual(lab,saved);
 assert.notEqual(applyCinematicSet(ir,'lab').objects.find(o=>o.id===lamp.id).color,lamp.color);
 const floor={...stage,id:'floor'};
 const withFloor=applyCinematicSet({...ir,objects:[...ir.objects,floor]},'lab');
 assert.deepEqual(withFloor.objects.find(o=>o.id==='floor'),floor);
 assert.ok(!withFloor.objects.some(o=>o.id==='cineSet_lab_floor'));
});

test('fail closed on reserved ID collision, invalid color or budget overflow',()=>{
 const collision={...stage,id:'cineSet_lab_wall'};
 const src={...ir,objects:[...ir.objects,collision]};
 assert.throws(()=>applyCinematicSet(src,'lab'),/ID/);
 assert.deepEqual(src.objects.at(-1),collision);
 assert.throws(()=>applyCinematicSet(ir,'__proto__'),/模板/);
 assert.throws(()=>applyCinematicSet(ir,'solid',{color:'invalid'}),/color/);
 const extra=Array.from({length:64},(_,i)=>({...stage,id:'user'+i}));
 const busy=validateScene({...ir,objects:ir.objects.concat(extra)});
 assert.throws(()=>applyCinematicSet(busy,'lab'),/100/);
 assert.equal(busy.objects.length,70);
});
