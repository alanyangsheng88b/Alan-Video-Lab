import {test} from 'node:test';
import assert from 'node:assert/strict';
import {compileScultaRequest,createScultaStudio} from '../src/sculta-model.mjs';
const build=(template='mosfet',parameters={})=>compileScultaRequest({template,parameters});
test('canonical named models: dimensions, unit, solid order and no user instructions',()=>{
 const {model,source}=build('flange');
 assert.equal(model.unit,'mm');assert.equal(model.parts[0].id,'plate');
 assert.deepEqual(model.parts[0].primitives[0].size,[40,4,20]);
 assert.equal(model.parts[0].primitives.filter(x=>x.op==='cut').length,5);
 assert.match(source,/^units\("mm"\)\n/);
 assert.deepEqual(build('mosfet').model.parts.map(p=>p.id),['body','tab','die','gate','drain','source']);
 assert.deepEqual(build('flange',{height:20,width:40}),build('flange'));
});
test('untrusted model requests fail closed',()=>{
 for(const q of [null,[],{}, {template:'__proto__',parameters:{}},{template:'mosfet',parameters:{},source:'extra'},
  {template:'mosfet',parameters:{bodyWidth:'14'}},{template:'mosfet',parameters:{leadPitch:Infinity}},
  {template:'mosfet',parameters:{leadLength:4}},{template:'flange',parameters:{width:1e3}},
  JSON.parse('{"template":"mosfet","parameters":{"__proto__":{}}}')]){
  assert.throws(()=>compileScultaRequest(q));
 }
});
test('an edit is only a proposal; changed or rejected requests cannot be replayed after undo/redo',()=>{
 const s=createScultaStudio(),a=s.read(),request=s.suggest('把引脚长度改为 15 mm'),p=s.propose(request);
 assert.deepEqual(s.read(),a);
 s.reject(p.id);assert.throws(()=>s.accept(p.id));
 const ok=s.propose(request);s.accept(ok.id);
 assert.equal(s.read().model.parameters.leadLength,15);
 assert.throws(()=>s.propose(request));
 assert.equal(s.undo().source,a.source);assert.notEqual(s.read().revision,a.revision);
 assert.equal(s.redo().source,ok.source);
});

test('part targeting is externally scoped, exposes linked effects, and never trusts an imported target or object',()=>{
 const s=createScultaStudio(),r=s.read(),brief=s.brief('gate');
 assert.equal(brief.targetId,'gate');assert.deepEqual(brief.allowed,['leadLength','leadPitch']);
 assert.deepEqual(brief.limits.leadLength.linkedParts,['gate','drain','source']);
 assert.throws(()=>s.brief('die'));assert.throws(()=>s.brief('missing'));
 const q=s.suggest('把引脚长度改为 18 mm','gate');
 assert.throws(()=>s.propose(q,'tab'));assert.throws(()=>s.propose(q));
 assert.throws(()=>s.propose({...q,changes:{holeDiameter:3.4}},'gate'));
 assert.throws(()=>s.propose({...q,changes:{leadLength:18,bodyWidth:9}},'gate'));
 assert.throws(()=>s.propose({...q,path:'other'},'gate'));
 const p=s.propose(q,'gate');assert.deepEqual(p.affectedParts,['gate','drain','source']);
 assert.deepEqual(p.diff.map(x=>x.path),['leadLength']);
 p.after.parameters.leadLength=20;p.diff[0].after=1;q.changes.leadLength=0;r.model.parameters.bodyWidth=9;
 const next=s.accept(p.id);assert.equal(next.model.parameters.leadLength,18);assert.equal(next.model.parameters.bodyWidth,10);
});
test('valid numeric declaration edits recompile source; rejected script bodies leave the study unchanged',()=>{
 const s=createScultaStudio(),a=s.read(),text=a.source.replace('bodyWidth = 10','bodyWidth = 11.2');
 for(const bad of [text+'extra',text.replace('body = box','body = foo'),text.replace('units("mm")','units("m")'),
  text.replace('11.2','10+1.2'),text.replace('11.2','NaN'),text.replace('11.2','1e1'),'x'.repeat(8193)]){
  assert.throws(()=>s.editSource(bad));assert.deepEqual(s.read(),a);
 }
 const p=s.editSource(text.replaceAll('\n','\r\n'),a.revision);
 assert.deepEqual(p.affectedParts,['body','tab']);assert.deepEqual(s.read(),a);
 assert.deepEqual(p.after,build('mosfet',{bodyWidth:11.2}).model);
 assert.equal(s.accept(p.id).source,text);
 assert.throws(()=>s.editSource(a.source,a.revision),/版本/);
});
test('Chinese aliases, relative quantities and dimensions reject ambiguous changes',()=>{
 const s=createScultaStudio();
 assert.deepEqual(s.suggest('请把引脚加长 2 毫米，安装孔直径设为 3.3 mm。').changes,{leadLength:15,holeDiameter:3.3});
 assert.deepEqual(s.suggest('将引脚长度增加２０％').changes,{leadLength:15.6});
 for(const text of ['裸芯片放大','使全部的东西变大 2 mm','引脚加长 30 mm','引脚长度 0.9cm','引脚 3%，引脚 5%','引脚长度 15.1256 mm','安装孔径加长 999999 mm'])assert.throws(()=>s.suggest(text));
 const p=s.template('五孔法兰');assert.equal(p.before.template,'mosfet');assert.equal(p.after.template,'flange');
 assert.equal(s.accept(p.id).model.template,'flange');
 assert.equal(s.suggest('中心孔直径改为 10 毫米').changes.centerDiameter,10);
 assert.equal(s.accept(s.template('TO-220',{leadLength:18}).id).model.parameters.leadLength,18);
 assert.equal(s.accept(s.template('mosfet').id).model.parameters.leadLength,13);
});
test('superseded proposals, history and rollback never reuse old identifiers',()=>{
 const s=createScultaStudio(),a=s.template('flange'),b=s.template('mosfet',{leadPitch:2.8});
 assert.throws(()=>s.accept(a.id));s.accept(b.id);assert.throws(()=>s.accept(b.id));
 const c=s.template('flange');s.undo();assert.throws(()=>s.accept(c.id));
 s.accept(s.template('mosfet',{leadLength:18}).id);assert.throws(()=>s.redo());
 for(let i=0;i<37;i++)s.accept(s.template('mosfet',{bodyWidth:i%2?9:11}).id);
 let n=0;while(s.read().canUndo){s.undo();n++}
 assert.equal(n,32);assert.throws(()=>s.undo());
});
test('bounded records reject getters, unknown templates and non-finite dimensions before compiling',()=>{
 let reads=0;
 for(const input of [{template:'mosfet',get parameters(){reads++}},
  {template:'mosfet',parameters:{get leadLength(){reads++}}},
  {template:'constructor',parameters:{}},{template:'mosfet',parameters:{bodyHeight:NaN}},
  {template:'mosfet',parameters:{leadLength:21.01}},{template:'flange',parameters:{width:34.1231}}]){
  assert.throws(()=>compileScultaRequest(input));
 }
 assert.equal(reads,0);
});
test('the shared frozen editor API resolves the separately installed CAD workspace lazily',async()=>{
 const {createEditCommands}=await import('../src/edit-commands.mjs');
 let cad=null;
 const api=createEditCommands({read:()=>({clips:[]}),getCad:()=>cad});
 assert.equal(api.cad,null);
 cad=createScultaStudio();assert.equal(api.cad,cad);
 const p=api.cad.propose(cad.brief().example);api.cad.reject(p.id);
 assert.ok(Object.isFrozen(api));
});
