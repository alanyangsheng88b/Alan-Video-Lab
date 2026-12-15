import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {bakeCap, readCapSource} from '../tools/alan-v11/bake-cap.mjs';
import {createPresenter} from '../src/presenter.js';
import {inspectModel,readGlb} from '../tools/alan-v11/audit-tiers.mjs';

test('tailored trim follows the 65-joint cap and hides independently, without rebinding the face',async()=>{
  const input=readFileSync(new URL('../public/models/Alan_textured.glb',import.meta.url));
  const result=await bakeCap(input);
  const before=inspectModel(input),after=inspectModel(result);
  assert.equal(before.rig,after.rig);
  assert.deepEqual(before.morphNames,after.morphNames);
  assert.equal(after.skinnedDraws,before.skinnedDraws+2);
  assert.ok(readGlb(result).bin.subarray(0,readGlb(input).bin.length).equals(readGlb(input).bin));
  await assert.rejects(bakeCap(result),/already/);
  const actor=createPresenter(await readCapSource(result));
  try{
    const seams=actor.skins.find(m=>m.material.name==='Alan_CapStitch');
    const buckle=actor.skins.find(m=>m.material.name==='Alan_CapBrass');
    assert.ok(seams&&buckle&&buckle.material.metalness>.5);
    for(const m of [seams,buckle]){
      const a=m.geometry.attributes;
      assert.ok(a.position.array.every(Number.isFinite)&&a.normal.array.every(Number.isFinite));
      for(let i=0;i<a.position.count;i++){
        const w=a.skinWeight;
        assert.ok(Math.abs(w.getX(i)+w.getY(i)+w.getZ(i)+w.getW(i)-1)<1e-5);
        assert.ok(m.skeleton.bones[a.skinIndex.getX(i)].name.endsWith('Head'));
      }
    }
    for(const [state,expected] of [[{},true],[{cap:'off'},false],[{shirt:'off'},true],
      [{cap:'studio'},false],[{leftShoe:'off',rightShoe:'studio'},true],[{cap:'off'},false],[{},true]]){
      actor.wardrobe.apply(state);
      assert.equal(seams.visible,expected);
      assert.equal(buckle.visible,expected);
    }
  }finally{actor.dispose()}
});
