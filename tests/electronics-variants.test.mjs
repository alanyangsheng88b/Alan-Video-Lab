import test from 'node:test';
import assert from 'node:assert/strict';
import {VARIANT_ASSETS,sampleVariantClip} from '../src/electronics-variants.mjs';
import {validateElectronics,createElectronicsScene} from '../src/electronics-assets.mjs';
import {validateScene} from '../src/scene-ir.mjs';
import {appendElectronicsSpecimen} from '../src/electronics-compose.mjs';
const [to,mlcc,res]=VARIANT_ASSETS;
const make=(a,variant,motion)=>createElectronicsScene({id:a.id,title:a.label,background:'#101726'},{version:a.version,sha256:a.variants[variant].model.sha256,variant},motion,6);
test('part variants and semantic modes persist through the original single and multiple scene formats',()=>{
 const a=make(to,'package','reveal'), b=make(mlcc,'charge','charge');
 assert.equal(validateScene(JSON.parse(JSON.stringify(b))).electronics.variant,'charge');
 const x=appendElectronicsSpecimen(a,b,{start:0});
 assert.deepEqual(x.electronicsInstances.map(o=>[o.variant,o.motion]),[['package','reveal'],['charge','charge']]);
 assert.equal(make(res,'exposed','still').electronics.variant,'exposed');
 assert.equal(sampleVariantClip(b.electronics,3,6),3);
 assert.throws(()=>validateElectronics({...b.electronics,variant:'section'}));
 assert.throws(()=>validateElectronics({...b.electronics,motion:'disassemble'}));
});
