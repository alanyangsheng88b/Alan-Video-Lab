import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readOneNativeCap,planOneNativeCap,installOneNativeCap} from '../src/one-pro-character-cap.mjs';
import {characterTake} from '../src/character-take.mjs';
import {validateScene} from '../src/scene-ir.mjs';

function fixture(){
 const ir=characterTake({duration:6,speed:1,acting:{action:'explain'},wardrobe:{cap:'studio',leftShoe:'studio',shirt:'off'}});
 ir.presenter.face.speech=[{time:0,value:.65},{time:3,value:.25}];
 ir.presenter.face.visemes=[{time:0,value:[.5,.2,.1,.3,.4,.6]}];
 ir.presenter.face.clips=[{id:'authored',preset:'happy',group:'eyes',start:.4,duration:1,entry:.1,exit:.2,intensity:.8}];
 ir.captions=[{start:1,end:4,text:'大A做电子'}];
 return validateScene(ir);
}
const planFields={id:'presenter-A',frame:75,revision:'project-2:5',modelRevision:12,reviewed:true,capAvailable:true,painted:true,modelBusy:false};

test('real SceneIR write changes only cap, and restoring original does not reset other garments',()=>{
 let source=fixture();const original=structuredClone(source);
 const state=readOneNativeCap({...planFields,source});
 assert(state.enabled);
 const edited=planOneNativeCap({source,current:state,stamp:state.stamp,style:'off'});
 const expected=structuredClone(source);expected.presenter.wardrobe.cap='off';
 assert.deepEqual(edited,expected);assert.deepEqual(source,original);
 source=edited;const same=readOneNativeCap({...planFields,source});
 assert.equal(planOneNativeCap({source,current:same,stamp:same.stamp,style:'off'}),null);
 assert.throws(()=>planOneNativeCap({source,current:same,stamp:same.stamp,style:'shirt'}),/有效/);
 const reset=planOneNativeCap({source,current:same,stamp:same.stamp,style:'original'});
 delete expected.presenter.wardrobe.cap;
 assert.deepEqual(reset,expected);
 assert.equal(source.presenter.wardrobe.cap,'off');
});

test('closed on explicit missing partition, basic asset, model loading, and stale source or stamped operation',()=>{
 const source=fixture(),old=readOneNativeCap({...planFields,source});
 for(const overrides of [{reviewed:false},{capAvailable:false},{painted:false},{modelBusy:true},{id:null},{source:null}]){
  const current=readOneNativeCap({...planFields,source,...overrides});
  assert(!current.enabled);assert(current.reason);
  assert.throws(()=>planOneNativeCap({source,current,stamp:old.stamp,style:'off'}),/变化/);
 }
 for(const overrides of [{revision:'another-project:5'},{revision:'project-2:6'},{modelRevision:13},{frame:76},{id:'presenter-B'}]){
  const current=readOneNativeCap({...planFields,source,...overrides});
  assert(current.enabled);
  assert.throws(()=>planOneNativeCap({source,current,stamp:old.stamp,style:'off'}),/变化/);
 }
 const unexpected=structuredClone(source);unexpected.presenter.wardrobe.cap='off';
 assert.throws(()=>planOneNativeCap({source:unexpected,current:old,stamp:old.stamp,style:'original'}),/变化/);
});

test('native operator sends the explicit choice once, reads application state, and propagates a refused edit',()=>{
 const before=global.document;
 function element(tag){
  return {tag,textContent:'',disabled:false,children:[],attrs:{},
   setAttribute(k,v){this.attrs[k]=v},getAttribute(k){return this.attrs[k]??null},
   append(...children){this.children.push(...children)}};
 }
 global.document={createElement:element};
 try{
  const host=element('div');let state={id:'a',scope:'p:a',style:'studio',stamp:'studio',enabled:true,reason:''},calls=[];
  const ui=installOneNativeCap(host,{
   read:()=>state,
   write(req){
    calls.push(req);
    if(req.style==='original')throw Error('人物已变化');
    state={...state,style:req.style,stamp:req.style};
    return true;
   }
  });
  const [section]=host.children,[,row,,status]=section.children;
  const [original,studio,off]=row.children;
  ui.refresh();
  assert.equal(studio.getAttribute('aria-pressed'),'true');assert(studio.disabled);
  studio.onclick();assert.equal(calls.length,0);
  off.onclick();assert.deepEqual(calls,[{stamp:'studio',style:'off'}]);
  assert.equal(status.textContent,'已卸下棒球帽，仅作用于选中片段 · 可撤销。');
  // The same real buttons remain in the DOM after updates.
  assert.equal(section.children[1].children[2],off);assert.equal(off.getAttribute('aria-pressed'),'true');
  original.onclick();assert.match(status.textContent,/变化/);assert.equal(off.getAttribute('aria-pressed'),'true');
  state={...state,scope:'q:b',enabled:false,reason:'当前已渲染模型没有独立帽子部件。'};
  ui.refresh();assert.equal(status.textContent,'');assert(original.disabled);
  original.onclick();assert.equal(calls.length,2);
 }finally{global.document=before}
});
