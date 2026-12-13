import test from 'node:test';
import assert from 'node:assert/strict';
import {compileScultaRequest,createScultaStudio} from '../src/sculta-model.mjs';
import {featureBounds,solidBounds} from '../src/sculta-recipe.mjs';
const compile=parameters=>compileScultaRequest({template:'recipe',parameters});
const original=()=>createScultaStudio().recipeBrief().example.parameters;
test('general recipe compiles descriptive named solids and bounded high-level features',()=>{
 const params=original(),{model,source}=compile(params);
 assert.equal(model.template,'recipe');assert.equal(model.unit,'mm');
 assert.match(source,/extrude2d\(/);assert.match(source,/revolve\(/);assert.match(source,/\| cut\(/);
 assert.deepEqual(compile(model.parameters),{model,source});
 const first=model.parts[0];
 assert.deepEqual(featureBounds(first.primitives[0]),solidBounds(first.primitives));
});
test('per-solid brief excludes peers; explicit review, stale rejection and undo never replace unrelated parts',()=>{
 const s=createScultaStudio(),initial=s.read(),p=s.proposeRecipe(s.recipeBrief().example);
 assert.deepEqual(s.read(),initial);s.accept(p.id);
 const state=s.read(),[a,b]=state.model.parameters.solids,q=s.recipeBrief(b.id).example;
 assert.deepEqual(q.parameters.solids,[b]);
 const changes=structuredClone(q);changes.parameters.solids[0].color='#5ad967';
 assert.throws(()=>s.proposeRecipe(changes));assert.throws(()=>s.proposeRecipe(changes,a.id));
 assert.throws(()=>s.proposeRecipe({...changes,parameters:state.model.parameters},b.id));
 const patch=s.proposeRecipe(changes,b.id);assert.deepEqual(patch.affectedParts,[b.id]);
 patch.after.parts[0].id='rescoped';assert.deepEqual(s.read(),state);
 s.accept(patch.id);assert.deepEqual(s.read().model.parameters.solids[0],a);
 assert.throws(()=>s.proposeRecipe(q,b.id));
 assert.equal(s.undo().source,state.source);assert.equal(s.redo().source,patch.source);
});

const request=solids=>({version:1,unit:'mm',solids});
const box=(op='add',center=[0,0,0])=>({op,shape:'box',center,size:[18,5,12]});
const cylinder=(op='cut')=>({op,shape:'cylinder',axis:'y',center:[0,0,0],diameter:3,height:8});
const named=(id,...features)=>({id,features});
test('construct a new solid from independent data; preserve right-handed Y-up centers and all three CSG operations',()=>{
 const params=request([named('mount_2',box(),box('add',[3,1,0]),cylinder(),{...box('intersect'),size:[19,20,20]})]);
 const result=compile(params);
 assert.deepEqual(result.model.parts.map(p=>p.id),['mount_2']);
 assert.match(result.source,/mount_2 = box\(18, 12, 5, at=\(0, 0, 0\)\)/);
 assert.match(result.source,/\| add\(box\(18, 12, 5, at=\(3, 0, 1\)\)\)/);
 assert.match(result.source,/\| cut\(cyl\(1.5, 8, axis=z,/);
 assert.match(result.source,/\| intersect\(box\(19, 20, 20,/);
 assert.deepEqual(solidBounds(result.model.parts[0].primitives),{min:[-9,-2.5,-6],max:[9.5,3.5,6]});
 assert.deepEqual(compile(result.model.parameters),result);
});
test('reject extra fields, invalid dimensions, topology and budgets before any model mutation',()=>{
 const studio=createScultaStudio(),initial=studio.read();
 const change=(f)=>{const p=original();f(p);return p};
 const invalid=[
  null,[],{...original(),version:2},{...original(),unit:'in'},{...original(),source:'extra'},
  request([]),request(Array.from({length:13},(_,i)=>named('p'+i,box()))),
  request([named('x',...Array.from({length:7},()=>box()))]),
  request(Array.from({length:5},(_,i)=>named('p'+i,...Array.from({length:5},()=>box())))),
  request([named('x',box()),named('x',box())]),request([named('recipe',box())]),
  request([named('constructor',box())]),request([named('untrusted/name',box())]),
  request([named('z',{...box(),shape:'load'})]),request([named('part',box('cut'))]),
  request([named('x',box(),box('cut',[200,0,0]))]),request([named('x',box(),box('unsupported'))]),
  request([named('x',{...cylinder('add'),axis:'z-up'})]),
  request([named('x',{...box(),size:[1e10,1,1]})]),request([named('x',{...box(),size:[1.1111,1,1]})]),
  request([named('x',box('add',[0,Infinity,1]))]),request([named('x',box('add',[0,0]))]),
  request([named('x',{...box(),extra:true})]),request([named('x',{...box(),size:[null,1,1]})]),
  change(p=>p.solids[0].color='green'),change(p=>p.solids[0].name='file'),
  change(p=>p.solids[0].features[0].sketch.plane='xy'),
  change(p=>p.solids[0].features[0].sketch.points=[[-5,-5],[5,5],[-5,5],[5,-5]]),
  change(p=>p.solids[0].features[0].sketch.points=[[0,0],[1,0],[2,0]]),
  change(p=>p.solids[0].features[0].sketch.points=[[0,0],[1,0],[1,1],[0,0]]),
  change(p=>p.solids[1].features[0].sketch.points=[[2,0],[1,-2],[1,2]]),
  change(p=>p.solids[1].features[0].sketch.points=[[0,0],[2,2],[3,4]]),
  change(p=>p.solids[1].features[0].sketch.points=Array.from({length:17},(_,i)=>[3,i]))
 ];
 for(const p of invalid){assert.throws(()=>studio.recipe(p));assert.deepEqual(studio.read(),initial)}
 let touched=0;
 const extra=change(p=>Object.defineProperty(p.solids[0],'color',{get(){touched++}}));
 assert.throws(()=>compile(extra));assert.equal(touched,0);
});
test('explicit creation, removal and rollback retain complete versioned scope',()=>{
 const s=createScultaStudio(),first=s.recipe(request([named('first',box()),named('second',cylinder('add'))]));
 const reviewed=s.accept(first.id),scope=s.recipeBrief('second').example;
 const other=s.recipe(request([named('first',box())]));
 assert.deepEqual(other.removedParts,['second']);assert.deepEqual(other.affectedParts,['second']);
 s.reject(other.id);assert.deepEqual(s.read(),reviewed);assert.throws(()=>s.accept(other.id));
 const p=s.recipe(request([named('first',box())]));s.accept(p.id);
 assert.throws(()=>s.proposeRecipe(scope,'second'),/版本/);
 assert.equal(s.undo().source,reviewed.source);assert.equal(s.redo().source,p.source);
 assert.throws(()=>s.editSource(reviewed.source),/只读/);
 const next=s.accept(s.template('resistor').id);
 assert.equal(next.model.template,'resistor');
 assert.equal(s.suggest('陶瓷宽度改为 6.3 毫米').changes.bodyWidth,6.3);
});
test('exact existing templates and independently generated CAD fixture pass canonical source and asset checks',async()=>{
 const {readFileSync}=await import('node:fs'),{createHash}=await import('node:crypto');
 for(const name of ['mosfet','mosfet-long','flange','recipe']){
  const saved=JSON.parse(readFileSync(new URL('../public/sculta-examples/'+name+'.json',import.meta.url)));
  const {template,parameters}=saved.model;
  const current=compileScultaRequest({template,parameters});
  assert.deepEqual(current.model,saved.model);assert.equal(current.source,saved.source);
  if(name==='recipe')assert.deepEqual(current.model.parameters,original());
  assert.deepEqual(Object.keys(saved.files).sort(),['glb','png','step','stl','svg']);
  for(const f of Object.values(saved.files)){
   const bytes=Buffer.from(f.base64,'base64');assert.equal(bytes.length,f.bytes);
   assert.equal(createHash('sha256').update(bytes).digest('hex'),f.sha256);
  }
 }
});
