import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {checkActor,frameCount} from '../server/private-film.mjs';

test('private actor accepts an embedded skinned GLB but never follows model links',async()=>{
  const data=await readFile(new URL('../public/models/Alan_textured.glb',import.meta.url));
  assert.equal(checkActor(data).joints,65);
  const parsed=JSON.parse(data.toString('utf8',20,20+data.readUInt32LE(12)));
  parsed.images[0].uri='https://example.invalid/outside.png';
  const j=Buffer.from(JSON.stringify(parsed)),modified=Buffer.concat([data.subarray(0,20),j]);
  modified.writeUInt32LE(modified.length,8);modified.writeUInt32LE(j.length,12);
  assert.throws(()=>checkActor(modified),/embedded/);
  assert.throws(()=>checkActor(Buffer.alloc(20)),/GLB/);
});

test('private actor render rejects hidden sound changes or a mismatched frame clock',()=>{
  const project={ratio:'16:9',fps:30,clips:[{kind:'scene',start:0,duration:60,ir:{presenter:{}}}]};
  assert.equal(frameCount(project),1800);
  assert.throws(()=>frameCount({...project,fps:60}),/30/);
  assert.throws(()=>frameCount({...project,clips:[...project.clips,{kind:'audio',start:0,duration:60}]}),/scene/);
  assert.throws(()=>frameCount({...project,clips:[{...project.clips[0],duration:61}]}),/duration/);
});
