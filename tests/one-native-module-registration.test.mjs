import test from 'node:test';
import assert from 'node:assert/strict';
import {EDITOR_MODULES} from '../src/editor-contract.mjs';
import {createModuleToolLifecycle} from '../src/one-module-tool-lifecycle.mjs';
import {mountOneScienceTools} from '../src/one-pro-science-tools.mjs';
import {mountOneCharacterTools} from '../src/one-pro-character-tools.mjs';
import {mountOneEditingWorkspace,mountOneEditingMenuTools} from '../src/one-pro-editing-tools.mjs';

function fixture(){
 const doc={createComment:text=>new NativeNode('comment',text)};
 class NativeNode{
  constructor(tag,label=''){this.tag=tag;this.label=label;this.children=[];this.parentNode=null;this.ownerDocument=doc;this.attributes={}}
  get isConnected(){return this.parentNode!==null}
  detach(){if(!this.parentNode)return;const p=this.parentNode;this.parentNode=null;p.children.splice(p.children.indexOf(this),1)}
  append(node){node.detach();node.parentNode=this;this.children.push(node)}
  before(node){const parent=this.parentNode;node.detach();const i=parent.children.indexOf(this);node.parentNode=parent;parent.children.splice(i,0,node)}
  replaceWith(node){if(!this.parentNode)return;const parent=this.parentNode;node.detach();const i=parent.children.indexOf(this);this.parentNode=null;node.parentNode=parent;parent.children.splice(i,1,node)}
  replaceChildren(){for(const child of [...this.children])child.detach()}
  setAttribute(k,v){this.attributes[k]=v}
  getAttribute(k){return this.attributes[k]??null}
 }
 const actions=[],calls=[];
 const tools=new NativeNode('shared-tools'),drawer=new NativeNode('existing-drawer'),library=new NativeNode('existing-library');
 const nativeForm=new NativeNode('scienceModelControls'),before=new NativeNode('before'),after=new NativeNode('after');
 const characterPanel=new NativeNode('oneProCharacter'),editorPanel=new NativeNode('oneProEditing'),heading=new NativeNode('oneProEditingTitle'),search=new NativeNode('search');
 library.append(before);library.append(nativeForm);library.append(after);drawer.append(editorPanel);editorPanel.append(heading);
 const originalNativeHandler=()=>calls.push('native science input');nativeForm.oninput=originalNativeHandler;
 let charRefresh=0,editRefresh=0,clipCount=0;
 const characterTools={panel:characterPanel,refresh(){charRefresh++;calls.push('character refresh')}};
 const editorTools={panel:editorPanel,heading,refresh(){editRefresh++;calls.push('editing refresh')}};
 const timelineToggle=new NativeNode('timelineToggle');timelineToggle.setAttribute('aria-expanded','false');
 timelineToggle.click=()=>{timelineToggle.setAttribute('aria-expanded','true');calls.push('native timeline toggle')};
 const host={tools,characterTools,editorTools,
  add(id,label,action,mutates=false){const node=new NativeNode(id,label);node.action=action;node.mutates=mutates;actions.push(node);tools.append(node);return node},
  pop:id=>calls.push('native pop '+id),
  by:id=>id==='scienceModelControls'?nativeForm:id==='search'?search:null,
  getScience:()=>({previewEsp32Explosion(){calls.push('native ESP32 preview')}}),
  lookup:id=>id==='timelineToggle'?timelineToggle:null,
  showLeft:panel=>calls.push('show existing '+panel.tag),
  focusInDrawer:node=>calls.push('focus existing '+node.tag),
  leave:action=>{calls.push('shared dismiss');action()},
  timeline:()=>calls.push('shared focus timeline'),
  read:()=>({count:clipCount}),
  call:id=>calls.push('native command '+id)
 };
 return {host,tools,drawer,library,nativeForm,before,after,characterPanel,editorPanel,heading,calls,actions,originalNativeHandler,charRefresh:()=>charRefresh,editRefresh:()=>editRefresh,setCount:n=>{clipCount=n}};
}

test('one shared tool lifecycle switches native character → science → dedicated editing and back with no second panel or stale teardown',()=>{
 const x=fixture(),slot=createModuleToolLifecycle();
 for(const id of ['character','electronics','editing'])assert.equal(EDITOR_MODULES.filter(m=>m.id===id).length,1);
 const mountModule=registered=>{
  // Exactly the shell sequence: release native ownership before clearing
  // the reused module panel, then activate the registered module tools.
  slot.release('module-panel');x.tools.replaceChildren();
  assert.equal(slot.mount(registered,x.host,'module-panel'),true);
 };
 mountModule(mountOneCharacterTools);
 assert.equal(x.tools.children[0],x.characterPanel);
 assert.deepEqual(x.tools.children.slice(1).map(n=>[n.tag,n.label,n.mutates]),[
  ['character-studio','人物、换装与精度',false],
  ['character-face','表情与口型',false],
  ['character-motion','场景与动作库',false]
 ]);
 x.tools.children.slice(1).forEach(n=>n.action());
 assert.deepEqual(x.calls.slice(-3),['native pop openCharacterStudio','native pop openFacePro','native pop openMotionLibrary']);
 assert.equal(x.charRefresh(),1);slot.refresh('module-panel');assert.equal(x.charRefresh(),2);
 mountModule(mountOneScienceTools);
 assert.equal(x.characterPanel.parentNode,null);
 assert.equal(x.tools.children.at(-1),x.nativeForm);assert.equal(x.library.children[1].tag,'comment');
 slot.refresh('module-panel');assert.equal(x.charRefresh(),2);
 x.tools.children[0].action();assert.equal(x.calls.at(-1),'native ESP32 preview');
 // Dedicated Editing remains in the same drawer; activating it releases
 // the module-panel-owned science relocation before opening the old view.
 assert.equal(slot.mount(mountOneEditingWorkspace,x.host,'editing-panel'),true);
 assert.deepEqual(x.library.children,[x.before,x.nativeForm,x.after]);
 assert.equal(x.nativeForm.oninput,x.originalNativeHandler);
 assert.deepEqual(x.calls.slice(-4),['native timeline toggle','show existing oneProEditing','editing refresh','focus existing oneProEditingTitle']);
 assert.equal(x.editorPanel.parentNode,x.drawer);assert.equal(x.editRefresh(),1);
 // Simulate delayed hidden-module observer after new Editing mount.
 slot.release('module-panel');slot.refresh('module-panel');slot.refresh('editing-panel');
 assert.equal(x.editRefresh(),2);assert.equal(x.charRefresh(),2);
 mountModule(mountOneCharacterTools);
 assert.equal(x.editorPanel.parentNode,x.drawer);assert.equal(x.tools.children[0],x.characterPanel);
 assert.equal(x.charRefresh(),3);
 slot.release('editing-panel');slot.refresh('module-panel');slot.refresh('editing-panel');
 assert.equal(x.charRefresh(),4);assert.equal(x.editRefresh(),2);
 slot.release('module-panel');slot.refresh('module-panel');assert.equal(x.charRefresh(),4);
});

test('legacy Editing picker keeps its original user actions, native command conditions and ordering',()=>{
 const x=fixture(),slot=createModuleToolLifecycle();
 assert.equal(slot.mount(mountOneEditingMenuTools,x.host,'module-panel'),true);
 assert.deepEqual(x.tools.children.map(n=>[n.tag,n.label,n.mutates]),[
  ['editing-timeline','返回多轨时间轴',false],
  ['editing-fit','适应全片',false],
  ['editing-review','画面批注',false]
 ]);
 const [timeline,fit,review]=x.tools.children;
 timeline.action();fit.action();
 assert.deepEqual(x.calls,['shared dismiss','shared focus timeline','shared dismiss','shared focus timeline']);
 x.setCount(2);fit.action();review.action();
 assert.deepEqual(x.calls.slice(-4),['shared dismiss','shared focus timeline','native command fitTimeline','native pop oneMark']);
 // The already expanded timeline needs no second toggle when entering the
 // dedicated professional Editing panel; tests never replace that panel.
 x.host.lookup('timelineToggle').setAttribute('aria-expanded','true');
 slot.mount(mountOneEditingWorkspace,x.host,'editing-panel');
 assert.deepEqual(x.calls.slice(-3),['show existing oneProEditing','editing refresh','focus existing oneProEditingTitle']);
 assert.equal(x.editorPanel.parentNode,x.drawer);
});
