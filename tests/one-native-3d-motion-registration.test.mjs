import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {EDITOR_MODULES} from '../src/editor-contract.mjs';
import {createModuleToolLifecycle} from '../src/one-module-tool-lifecycle.mjs';
import {mountOneMotionTools} from '../src/one-pro-motion-tools.mjs';
import {mountOneThreeTools} from '../src/one-pro-three-tools.mjs';

function fixture(){
 class Node{
  constructor(id,label=''){this.id=id;this.label=label;this.parentNode=null;this.children=[]}
  get isConnected(){return this.root===true||this.parentNode?.isConnected===true}
  detach(){if(this.parentNode){const p=this.parentNode;this.parentNode=null;p.children.splice(p.children.indexOf(this),1)}}
  append(node){node.detach();node.parentNode=this;this.children.push(node)}
  replaceChildren(){for(const n of [...this.children])n.detach()}
 }
 const tools=new Node('shared-tools');tools.root=true;
 const editorPanel=new Node('oneProEditing'),drawer=new Node('existing-drawer');drawer.root=true;drawer.append(editorPanel);
 const motionPanel=new Node('oneProMotion'),threePanel=new Node('oneThreeTools');
 const titleField=new Node('oneProMotionText'),fadeField=new Node('fadeDuration'),transform=new Node('oneThreeTransform'),position=new Node('three-X'),importButton=new Node('import');
 titleField.value='draft 中文文字';fadeField.value='.7';transform.value='rotation';position.value='32';
 motionPanel.append(titleField);motionPanel.append(fadeField);threePanel.append(transform);threePanel.append(position);
 const calls=[];
 const motionApply=()=>calls.push('actual existing motion apply');
 const threeApply=()=>calls.push('actual existing three apply');
 titleField.onkeydown=motionApply;position.onchange=threeApply;
 const project={time:.5,frame:15,selected:'existing-clip',object:'gate',history:2,playing:false};
 let motionRefresh=0,threeRefresh=0,valid=true;
 const motionTools={panel:motionPanel,refresh(){motionRefresh++;calls.push('motion refresh')}};
 const threeTools={panel:threePanel,refresh(){threeRefresh++;calls.push('three refresh')}};
 const shelf=()=>calls.push('existing motion shelf');
 const host={tools,motionTools,threeTools,
  add(id,label,action,mutates=false){const n=new Node(id,label);n.action=action;n.mutates=mutates;tools.append(n);return n},
  inspect(filter){calls.push(['native inspect',filter]);return valid},
  showMotion:shelf,showLeft:section=>calls.push(['native show',section]),focusInDrawer:n=>calls.push(['focus existing',n.id]),
  by:id=>id==='import'?importButton:null
 };
 return {host,tools,editorPanel,drawer,motionPanel,threePanel,titleField,fadeField,transform,position,motionApply,threeApply,calls,project,
  shelf,counts:()=>[motionRefresh,threeRefresh],valid:v=>{valid=v}};
}
const buttons=tools=>tools.children.filter(n=>n.action).map(n=>[n.id,n.label,n.mutates]);
const activate=(slot,host,mount)=>{
 slot.release('module-panel');host.tools.replaceChildren();
 assert.equal(slot.mount(mount,host,'module-panel'),true);
};

test('MG and Three share one lifecycle without remounting native inputs, writing project or refreshing inactive panels',()=>{
 const x=fixture(),slot=createModuleToolLifecycle(),before=structuredClone(x.project);
 for(const id of ['motion','three'])assert.equal(EDITOR_MODULES.filter(m=>m.id===id).length,1);
 activate(slot,x.host,mountOneMotionTools);
 assert.deepEqual(x.tools.children.map(n=>n.id),['motion-shelf','oneProMotion','motion-edit']);
 assert.deepEqual(buttons(x.tools),[['motion-shelf','原生动效素材',false],['motion-edit','编辑当前动效',false]]);
 assert.equal(x.tools.children[1],x.motionPanel);
 assert.equal(x.tools.children[0].action,x.shelf);
 slot.refresh('module-panel');assert.deepEqual(x.counts(),[2,0]);
 activate(slot,x.host,mountOneThreeTools);
 assert.equal(x.motionPanel.isConnected,false);
 assert.deepEqual(x.tools.children.map(n=>n.id),['three-inspector','oneThreeTools','three-library']);
 assert.deepEqual(buttons(x.tools),[['three-inspector','对象与材质',false],['three-library','导入素材',false]]);
 assert.equal(x.tools.children[1],x.threePanel);
 slot.refresh('module-panel');slot.refresh('editing-panel');
 assert.deepEqual(x.counts(),[2,2]);assert.equal(x.motionPanel.children[0],x.titleField);
 assert.equal(x.motionPanel.children[1],x.fadeField);
 // Direct host dismissal releases while the old hidden drawer still owns its
 // DOM; a stale observer cannot refresh it or the next dedicated Editing panel.
 slot.release('module-panel');slot.refresh('module-panel');
 assert.deepEqual(x.counts(),[2,2]);
 assert.equal(slot.mount(()=>({refresh(){x.calls.push('editing refresh')}}),{},'editing-panel'),true);
 slot.release('module-panel');slot.refresh('module-panel');slot.refresh('editing-panel');
 assert.equal(x.calls.at(-1),'editing refresh');assert.equal(x.editorPanel.parentNode,x.drawer);
 activate(slot,x.host,mountOneMotionTools);
 assert.equal(x.threePanel.isConnected,false);assert.equal(x.tools.children[1],x.motionPanel);
 assert.equal(x.titleField.value,'draft 中文文字');assert.equal(x.fadeField.value,'.7');
 assert.equal(x.titleField.onkeydown,x.motionApply);assert.deepEqual(x.counts(),[3,2]);
 activate(slot,x.host,mountOneThreeTools);
 assert.equal(x.tools.children[1],x.threePanel);assert.equal(x.transform.value,'rotation');
 assert.equal(x.position.value,'32');assert.equal(x.position.onchange,x.threeApply);
 slot.refresh('module-panel');assert.deepEqual(x.counts(),[3,4]);
 assert.deepEqual(x.project,before);
 // Reopening current route reuses exactly one panel and one refresh owner.
 activate(slot,x.host,mountOneThreeTools);
 assert.equal(x.tools.children.filter(n=>n===x.threePanel).length,1);
 slot.refresh('module-panel');assert.deepEqual(x.counts(),[3,6]);
});

test('native MG and Three routes preserve ordering, exact inspector filters, failure messages and import focus',()=>{
 const x=fixture(),slot=createModuleToolLifecycle();
 activate(slot,x.host,mountOneMotionTools);
 const [shelf,,motionEdit]=x.tools.children;
 shelf.action();motionEdit.action();
 assert.deepEqual(x.calls.slice(-2),['existing motion shelf',['native inspect',{hasMotion:true}]]);
 x.valid(false);assert.throws(()=>motionEdit.action(),/请先加入一个可编辑动效/);
 activate(slot,x.host,mountOneThreeTools);
 const [inspector,,importer]=x.tools.children;
 assert.throws(()=>inspector.action(),/请先在时间轴添加一个三维场景/);
 x.valid(true);inspector.action();importer.action();
 assert.deepEqual(x.calls.slice(-3),[['native inspect',{kind:'scene',generated:true,useObject:true}],['native show',null],['focus existing','import']]);
 // If the native panel is not available, old navigation actions still exist;
 // do not construct an empty replacement or advertise nonexistent controls.
 activate(slot,{...x.host,motionTools:null},mountOneMotionTools);
 slot.refresh('module-panel');assert.deepEqual(x.tools.children.map(n=>n.id),['motion-shelf','motion-edit']);
 activate(slot,{...x.host,threeTools:null},mountOneThreeTools);
 slot.refresh('module-panel');assert.deepEqual(x.tools.children.map(n=>n.id),['three-inspector','three-library']);
});

test('integrated shell registers MG and Three once, with no old switch cases or separate frame refresh branches',()=>{
 const modules=readFileSync(new URL('../src/one-modules.js',import.meta.url),'utf8');
 const workspace=readFileSync(new URL('../src/one-workspace.js',import.meta.url),'utf8');
 for(const [id,fn] of [['motion','mountOneMotionTools'],['three','mountOneThreeTools']]){
  assert.equal([...modules.matchAll(new RegExp("\\['"+id+"',"+fn+"\\]","g"))].length,1);
  assert.doesNotMatch(modules,new RegExp("case '"+id+"':"));
 }
 assert.match(modules,/mountedTools\.mount\(mount,/);
 assert.match(workspace,/mountedTools\.refresh\('module-panel'\)/);
 assert.doesNotMatch(workspace,/motionTools\.refresh\(|threeTools\.refresh\(/);
});
