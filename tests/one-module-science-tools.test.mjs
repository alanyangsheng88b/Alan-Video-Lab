import test from 'node:test';
import assert from 'node:assert/strict';
import {EDITOR_MODULES} from '../src/editor-contract.mjs';
import {createModuleToolLifecycle} from '../src/one-module-tool-lifecycle.mjs';
import {mountOneScienceTools} from '../src/one-pro-science-tools.mjs';

function fixture({formPresent=true}={}){
 const document={createComment:text=>new NativeNode('comment',text)};
 class NativeNode{
  constructor(tag,label=''){this.tag=tag;this.label=label;this.children=[];this.parentNode=null;this.ownerDocument=document;this.attributes={}}
  detach(){if(!this.parentNode)return;const p=this.parentNode;this.parentNode=null;p.children.splice(p.children.indexOf(this),1)}
  append(node){node.detach();node.parentNode=this;this.children.push(node)}
  before(node){const parent=this.parentNode;node.detach();const i=parent.children.indexOf(this);node.parentNode=parent;parent.children.splice(i,0,node)}
  replaceWith(node){if(!this.parentNode)return;const parent=this.parentNode;node.detach();const i=parent.children.indexOf(this);this.parentNode=null;node.parentNode=parent;parent.children.splice(i,1,node)}
  replaceChildren(){for(const n of [...this.children])n.detach()}
  setAttribute(k,v){this.attributes[k]=v}
 }
 const parent=new NativeNode('native-library'),tools=new NativeNode('shared-tools');
 const first=new NativeNode('first'),form=new NativeNode('scienceModelControls'),last=new NativeNode('last'),search=new NativeNode('search');
 let nativeInvocations=0;
 const originalNativeHandler=()=>nativeInvocations++;form.oninput=originalNativeHandler;
 parent.append(first);if(formPresent)parent.append(form);parent.append(last);
 let native=null;
 const actions=[],calls=[];
 const host={
  add(id,label,action,mutates=false){const b=new NativeNode('button',label);b.id=id;b.action=action;b.mutates=mutates;actions.push(b);tools.append(b);return b},
  pop:id=>calls.push(['pop',id]),
  showLeft:id=>calls.push(['showLeft',id]),
  focusInDrawer:node=>calls.push(['focus',node]),
  by:id=>id==='scienceModelControls'?(formPresent?form:null):id==='search'?search:null,
  getScience:()=>native,tools
 };
 return {host,tools,parent,first,form,last,search,actions,calls,originalNativeHandler,invocations:()=>nativeInvocations,setNative:x=>{native=x}};
}

test('registered Electronics tools preserve exact order, names, native actions and ESP32 accessibility',()=>{
 assert.equal(EDITOR_MODULES.filter(x=>x.id==='electronics').length,1);
 const x=fixture(),slot=createModuleToolLifecycle();
 assert.equal(slot.mount(mountOneScienceTools,x.host),true);
 assert.deepEqual(x.actions.map(b=>[b.id,b.label,b.mutates]),[
  ['electronics-esp32-explode','爆炸预览 ESP32',false],
  ['electronics-cad','科学 CAD',false],
  ['electronics-shelf','电子科普示例',false]
 ]);
 const [preview,cad,shelf]=x.actions;
 assert.deepEqual(preview.attributes,{'aria-haspopup':'dialog','aria-controls':'scultaDialog'});
 assert.equal(preview.title,'用原科学 CAD 的三维视口拆解 ESP32-S3-DevKitC-1 v1.1；不会加入时间轴。');
 assert.throws(()=>preview.action(),/原科学 CAD 正在加载/);
 const realReceipt={scene:'native-preview'};
 x.setNative({previewEsp32Explosion(){x.calls.push(['preview']);return realReceipt}});
 assert.equal(preview.action(),realReceipt);
 cad.action();shelf.action();
 assert.deepEqual(x.calls,[['preview'],['pop','scultaLaunch'],['showLeft',null],['focus',x.search]]);
 assert.deepEqual(x.tools.children,[preview,cad,shelf,x.form]);
 assert.equal(x.form.oninput,x.originalNativeHandler);
});

test('one native science form and original input handler survive activate, repaint, switch and dismiss',()=>{
 const x=fixture(),slot=createModuleToolLifecycle();
 for(let round=0;round<3;round++){
  slot.release();x.tools.replaceChildren();
  assert.equal(slot.mount(mountOneScienceTools,x.host),true);
  assert.equal(x.tools.children.length,4);
  assert.equal(x.tools.children.filter(n=>n===x.form).length,1);
  assert.equal(x.parent.children.length,3);
  assert.equal(x.parent.children[1].tag,'comment');
  assert.equal(x.parent.children[1].label,'science-model-controls-return');
  x.form.oninput();
  slot.release();slot.release();
  assert.deepEqual(x.parent.children,[x.first,x.form,x.last]);
  assert.equal(x.form.oninput,x.originalNativeHandler);
  assert.equal(x.tools.children.includes(x.form),false);
 }
 assert.equal(x.invocations(),3);
 assert.equal(slot.mount(undefined,x.host),false);
 assert.deepEqual(x.parent.children,[x.first,x.form,x.last]);
});

test('unmigrated/missing native form mounts safely and each active disposer is executed only once',()=>{
 const x=fixture({formPresent:false}),slot=createModuleToolLifecycle();
 assert.equal(slot.mount(mountOneScienceTools,x.host),true);
 assert.deepEqual(x.tools.children.map(n=>n.id),['electronics-esp32-explode','electronics-cad','electronics-shelf']);
 slot.release();assert.deepEqual(x.parent.children,[x.first,x.last]);
 const calls=[],mount=tag=>()=>{calls.push('mount '+tag);return()=>calls.push('release '+tag)};
 assert.equal(slot.mount(mount('A'),{}),true);
 assert.equal(slot.mount(mount('B'),{}),true);
 assert.equal(slot.mount(undefined,{}),false);
 slot.release();slot.release();
 assert.deepEqual(calls,['mount A','release A','mount B','release B']);
});
