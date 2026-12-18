// Run with the isolated provider package installed. Neither test imports a
// user script; both routes compile the identical typed millimetre recipe.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {compileScultaRequest} from '../src/sculta-model.mjs';
import {exampleRecipe} from '../src/sculta-recipe.mjs';
import {generateSculta} from '../server/sculta/provider.mjs';
import {checkCompilation,checkOutputs} from '../server/sculta/checks.mjs';
import {createCadWorker} from '../server/sculta-edge/api.mjs';
import {loadSculta} from '../server/sculta/node_modules/sculta-3d/lib/index.mjs';

const frontendOrigin='https://editor.example.test';
const service=createCadWorker({frontendOrigin,compile:compileScultaRequest,loadEngine:loadSculta});
const wire=body=>new Request('https://engine.example.test/api/sculta/generate',{
 method:'POST',body,headers:{Origin:frontendOrigin,'Content-Type':'text/plain;charset=UTF-8'}
});
const recipe={template:'recipe',parameters:exampleRecipe()};
const boolean={template:'recipe',parameters:{version:1,unit:'mm',solids:[{id:'tab',features:[
 {op:'add',shape:'box',size:[12,4,8],center:[0,0,0]},
 {op:'cut',shape:'cylinder',diameter:4,height:6,axis:'y',center:[0,0,0]},
 {op:'add',shape:'box',size:[2,2,2],center:[5,2,0]},
 {op:'intersect',shape:'box',size:[10,10,10],center:[0,0,0]}
]}]}};
async function compare(input){
 const local=await generateSculta(input);
 const response=await service.fetch(wire(' '.repeat(4100)+JSON.stringify(input)));
 assert.equal(response.status,200);
 const body=await response.text();
 assert.ok(body===JSON.stringify(local),'provider bytes differ: '+input.template);
 assert.equal(Object.keys(local.files).length,5);
 return local;
}

test('real profile extrusion, revolution, bore and constructive booleans match both adapters',async()=>{
 const first=await compare(recipe);
 assert.match(first.source,/extrude2d\(/);assert.match(first.source,/revolve\(/);
 const solid=await compare(boolean);
 for(const op of ['cut','add','intersect'])assert.ok(solid.source.includes('| '+op+'('));
 // Do not accept a malformed export just because the native evaluation succeeded.
 const engine=await loadSculta(),session=engine.createSession();
 try{
  session.setUnit('mm');
  const {parts}=session.eval(first.source,{strict:true});
  assert.equal(parts.plate.genus,2);assert.equal(parts.bushing.genus,1);
  const raw=Object.fromEntries(Object.entries(first.files).map(([k,f])=>[k,Buffer.from(f.base64,'base64')]));
  checkOutputs(first.model,parts,raw);
  assert.throws(()=>checkOutputs(first.model,parts,{...raw,step:raw.step.subarray(0,120)}));
  assert.throws(()=>checkOutputs(first.model,parts,{...raw,glb:raw.glb.subarray(1)}));
  assert.throws(()=>checkOutputs(first.model,parts,{...raw,png:new Uint8Array(1048577)}));
 }finally{session.free()}
});

test('all reviewed electronics shapes pass and both original fixture bundles stay byte exact',async()=>{
 for(const template of ['gan','igbt','diode','resistor','capacitor','inductor','ic','pcb','connector','mosfet','flange']){
  const result=await compare({template,parameters:{}});
  if(template==='mosfet'||template==='flange'){
   const stored=await readFile(new URL('../public/sculta-examples/'+template+'.json',import.meta.url),'utf8');
   assert.ok(stored===JSON.stringify(result),'changed legacy '+template);
  }
 }
});

test('bounded recipe compilation fails before starting WASM',async()=>{
 let calls=0;
 const worker=createCadWorker({frontendOrigin,compile:compileScultaRequest,loadEngine:async()=>{calls++;throw Error()}});
 for(const request of [
  {...recipe,source:'load("x")'},
  {...recipe,parameters:{...recipe.parameters,path:'other'}},
  {...recipe,parameters:{...recipe.parameters,solids:Array(13).fill({})}},
  {...recipe,parameters:{...recipe.parameters,solids:[{id:'base',features:[{op:'add',shape:'load',uri:'x'}]}]}}
 ]){
  assert.equal((await worker.fetch(wire(JSON.stringify(request)))).status,400);
  await assert.rejects(generateSculta(request),{code:'INVALID_REQUEST'});
 }
 assert.equal(calls,0);
 const candidate=compileScultaRequest(recipe);
 assert.throws(()=>checkCompilation({...candidate,source:'x'.repeat(16385)}));
 const parts=Array.from({length:9},(_,i)=>({id:'lathe'+i,primitives:[{shape:'revolve',sketch:{points:Array(16)}}]}));
 assert.throws(()=>checkCompilation({...candidate,model:{...candidate.model,parts}}));
});
