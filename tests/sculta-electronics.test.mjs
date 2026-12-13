import test from 'node:test';
import assert from 'node:assert/strict';
import {electronicsCatalog,electronicsParts} from '../src/sculta-electronics.mjs';

import {compileScultaRequest} from '../src/sculta-model.mjs';

const ids=['gan','igbt','diode','resistor','capacitor','inductor','ic','pcb','connector'];
test('nine original teaching templates: stable IDs and non-degenerate corner dimensions',()=>{
  assert.deepEqual(Object.keys(electronicsCatalog).sort(),[...ids].sort());
  for(const id of ids){
    const catalog=electronicsCatalog[id], fields=Object.entries(catalog.parameters);
    const defaults=Object.fromEntries(fields.map(([k,f])=>[k,f.default]));
    const parts=electronicsParts(id,defaults);
    const names=parts.map(p=>p.id);
    assert.ok(names.includes('body')&&names.length<=12);
    assert.equal(new Set(names).size,names.length);
    assert.ok(catalog.description && catalog.category);
    for(let mask=0;mask<2**fields.length;mask++){
      const params=Object.fromEntries(fields.map(([k,f],i)=>[k,(mask>>i)&1?f.max:f.min]));
      const q=electronicsParts(id,Object.freeze(params));
      assert.deepEqual(q.map(p=>p.id),names);
      assert.ok(q.flatMap(p=>p.primitives).length<=24);
      for(const part of q){
        assert.ok(part.visible && part.name && part.primitives.length<=6);
        assert.ok(part.metallic>=0 && part.metallic<=1);
        assert.match(part.color,/^#[0-9A-F]{6}$/);
        for(const [i,solid] of part.primitives.entries()){
          assert.equal(solid.op,i===0?'add':'cut');
          const dims=solid.shape==='box'?solid.size:[solid.diameter,solid.height];
          assert.ok(dims.every(n=>n>=.25 && n<=200),id+'/'+part.id+' '+dims);
          assert.ok(solid.center.every(n=>Number.isFinite(n)&&Math.abs(n)<=300));
        }
      }
    }
    for(const [key,field] of fields){
      const altered=electronicsParts(id,{...defaults,[key]:field.max});
      const changed=parts.filter((p,i)=>JSON.stringify(p)!==JSON.stringify(altered[i])).map(p=>p.id);
      assert.deepEqual(changed.sort(),[...field.linkedParts].sort(),id+'.'+key);
      assert.ok(field.targets.every(n=>names.includes(n)));
    }
  }
});

test('all declared controls produce edited Sculta source, no shape/ID drift',()=>{
  for(const template of ids){
    const input={template,parameters:{}};
    const base=compileScultaRequest(input);
    for(const [key,f] of Object.entries(electronicsCatalog[template].parameters)){
      const result=compileScultaRequest({template,parameters:{[key]:f.max}});
      assert.deepEqual(result.model.parts.map(p=>p.id),base.model.parts.map(p=>p.id));
      assert.notEqual(base.source,result.source);
      // A dimension edit changes the scalar declaration, not the modeling program.
      const edited=base.source.replace('\n'+key+' = '+f.default+'\n','\n'+key+' = '+f.max+'\n');
      assert.equal(edited,result.source,template+'.'+key);
      assert.throws(()=>compileScultaRequest({template,parameters:{[key]:f.max+1}}));
      assert.throws(()=>compileScultaRequest({template,parameters:{[key]:f.min-1}}));
    }
  }
});
