// Optional round-trip: this probe needs the editor's existing OCCT dependency,
// never installed by the independent provider-only npm ci.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import initOcct from 'occt-import-js';
import {stepScene} from '../src/step-import.mjs';
import {generateSculta} from '../server/sculta/provider.mjs';

test('native 0.4.6 AP214 output survives the existing millimetre STEP importer',async()=>{
 const occt=await initOcct();
 for(const [template,parameters,size] of [
  ['flange',{},[40,20,4]],['mosfet',{},[10,4,28]],['mosfet',{leadLength:15},[10,4,30]]
 ]){
  const result=await generateSculta({template,parameters});
  const bytes=Buffer.from(result.files.step.base64,'base64');
  const parsed=occt.ReadStepFile(bytes,{linearUnit:'millimeter',linearDeflectionType:'bounding_box_ratio',linearDeflection:.005,angularDeflection:.6});
  assert.equal(parsed.success,true);
  const scene=stepScene(parsed,template+'.step');
  assert.deepEqual(scene.cad.dimensionsMm,size);
  assert.equal(scene.objects.length,result.model.parts.length);
  // OCCT reports the standalone single plate under the product name sculta_part.
  if(template==='mosfet')assert.deepEqual(scene.objects.map(o=>o.name).sort(),result.model.parts.map(p=>p.id).sort());
 }
});
