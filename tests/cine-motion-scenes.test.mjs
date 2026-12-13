import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import sharp from 'sharp';
import {MOTION_SCENES,applyMotionScene,makeMotionScene,motionSceneId} from '../src/motion-library-scenes.mjs';
import {applyCinematicSet,cinematicSetOf} from '../src/cinematic-sets.mjs';
import {validateScene} from '../src/scene-ir.mjs';
import {textureBytes} from '../src/texture-budget.mjs';

test('library cards map to separate, persisted 3D stages and independently rendered previews',async()=>{
 const pictures=new Set();
 for(const card of MOTION_SCENES){
  const scene=makeMotionScene(card.id,undefined,3.4);
  const reloaded=validateScene(JSON.parse(JSON.stringify(scene)));
  assert.equal(reloaded.duration,3.4);
  assert.equal(motionSceneId(reloaded),card.id);
  assert.deepEqual(reloaded.objects.find(o=>o.id==='pointTarget').position,[1.15,1.95,.32]);
  assert.equal(reloaded.objects.find(o=>o.id==='pointTarget').opacity,0);
  const stage=reloaded.objects.find(o=>o.id==='lessonStage');
  assert.equal(stage.position[1]+stage.scale[1]/2,0);
  assert.ok(!scene.presenter&&!scene.cad);
  assert.ok(scene.objects.length<=54&&textureBytes(scene)<65536);
  if(card.category!=='background'){
   assert.ok(scene.objects.length>12);
   assert.ok(scene.objects.some(o=>o.name.startsWith('布景 · ')));
  }
  const image=await readFile(new URL('../public'+card.thumbnail,import.meta.url));
  const {width,height,format}=await sharp(image).metadata();
  assert.deepEqual([width,height,format],[352,256,'webp']);
  pictures.add(createHash('sha256').update(image).digest('hex'));
 }
 assert.equal(pictures.size,7);
 assert.ok(makeMotionScene('classroom').objects.some(o=>o.id==='cineSet_classroom_board'));
 assert.ok(makeMotionScene('electronics').objects.some(o=>o.id==='cineSet_electronics_die'));
});

test('close-up variants are removable from both pickers, preserve prior subjects and do not overwrite keyed props',()=>{
 const stage=makeMotionScene('lab'),before=structuredClone(stage);
 assert.ok(stage.objects.some(o=>o.id==='cineSet_lab_leftDisplay'));
 const studio=applyMotionScene(stage,'studio');
 assert.ok(studio.objects.some(o=>o.id==='cineSet_studio_keyRing'));
 assert.ok(!studio.objects.some(o=>o.id.startsWith('cineSet_lab')));
 const unlit=applyCinematicSet(studio,'solid');
 assert.deepEqual(unlit.objects,stage.objects.slice(0,2));
 assert.deepEqual(unlit.camera,stage.camera);
 assert.equal(cinematicSetOf(unlit),'solid');
 assert.deepEqual(stage,before);
 stage.tracks.push({object:'cineSet_lab_leftDisplay',property:'opacity',keys:[{time:0,value:.3}]});
 assert.throws(()=>applyMotionScene(stage,'electronics'),/track target/);
 assert.deepEqual(applyMotionScene(stage,'lab').tracks,stage.tracks);
});

test('swatches and bounded imported photo bytes persist; arbitrary resources, malformed inputs and unknown scene IDs do not',()=>{
 const image={width:4,height:3,rgba:Buffer.alloc(4*3*4,128).toString('base64')};
 const photo=makeMotionScene('custom',{color:'#134679',image});
 const screen=photo.objects.find(o=>o.id==='cineSet_backdrop_screen');
 assert.equal(screen.scale[0]/screen.scale[1],4/3);
 assert.deepEqual(screen.maps.emissive,image);
 assert.equal(motionSceneId(photo),'custom');
 assert.deepEqual(validateScene(JSON.parse(JSON.stringify(photo))),photo);
 image.rgba='';
 assert.notEqual(screen.maps.emissive.rgba,'');
 const plain=applyMotionScene(photo,'custom','#736470');
 assert.equal(plain.background,'#736470');
 assert.ok(!plain.objects.some(o=>o.maps));
 for(const data of [null,'https://example.com/a.png',image,{...image,url:'x'},{width:513,height:1,rgba:''}]){
  assert.throws(()=>makeMotionScene('custom',{image:data}));
 }
 for(const id of ['constructor','__proto__','missing'])assert.throws(()=>makeMotionScene(id),/场景卡片/);
 assert.throws(()=>makeMotionScene('custom','red'),/color/);
 for(const duration of [Number.NaN,0,61])assert.throws(()=>makeMotionScene('lab',undefined,duration));
});
