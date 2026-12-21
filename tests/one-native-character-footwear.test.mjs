import {test} from 'node:test';
import assert from 'node:assert/strict';
import {characterTake} from '../src/character-take.mjs';
import {readOneNativeFootwear,planOneNativeFootwear,installOneNativeFootwear} from '../src/one-pro-character-footwear.mjs';

const gates={id:'actor-A',project:1,revision:'1:4',frame:88,modelRevision:8,reviewed:true,painted:true,modelBusy:false,locked:false,parts:['leftShoe','rightShoe']};
const f=()=>characterTake({duration:6,speed:1,acting:{action:'explain'},wardrobe:{cap:'off',shirt:'studio',shorts:'studio',rightShoe:'off'}});
const state=(source,changes={})=>readOneNativeFootwear({...gates,source,...changes});
const choose=(s,part)=>s.items.find(x=>x.part===part);
const apply=(source,current,part,style,stamp=choose(current,part).stamp)=>planOneNativeFootwear({source,current,stamp,part,style});

test('left and right shoes use the same original native wardrobe write; only the chosen side changes',()=>{
 const source=f(),untouched=structuredClone(source);
 const read=state(source);
 assert.equal(choose(read,'leftShoe').style,'original');
 assert.equal(choose(read,'rightShoe').style,'off');
 const left=apply(source,read,'leftShoe','studio'),expected=structuredClone(source);
 expected.presenter.wardrobe.leftShoe='studio';
 assert.deepEqual(left,expected);
 assert.deepEqual(source,untouched);
 const restoredLeft=apply(left,state(left),'leftShoe','original');
 assert.deepEqual(restoredLeft,untouched);
 const restoredRight=apply(left,state(left),'rightShoe','original');
 delete expected.presenter.wardrobe.rightShoe;
 assert.deepEqual(restoredRight,expected);
 assert.equal(apply(restoredRight,state(restoredRight),'rightShoe','original'),null);
 assert.throws(()=>apply(source,read,'leftShoe','off'),/受支持/);
 assert.throws(()=>planOneNativeFootwear({source,current:read,part:'cap',style:'studio',stamp:'forged'}),/受支持/);
});

test('editing refuses stale or differently stamped feet, locks, unseen actor, basic originals and missing real parts',()=>{
 const source=f(),read=state(source),leftStamp=choose(read,'leftShoe').stamp;
 assert.throws(()=>apply(source,read,'rightShoe','studio',leftStamp),/变化/);
 for(const change of [{modelBusy:true},{reviewed:false},{painted:false},{locked:true},{id:null},{parts:['rightShoe']}]){
  const denied=state(source,change),choice=choose(denied,'leftShoe');
  assert(!choice.enabled);assert(choice.reason);
  assert.throws(()=>apply(source,denied,'leftShoe','studio'),/变化/);
 }
 assert.match(choose(state(source,{locked:true}),'leftShoe').reason,/锁定/);
 assert(choose(state(source,{parts:['rightShoe']}),'rightShoe').enabled);
 for(const change of [{project:2},{revision:'1:5'},{id:'actor-B'},{modelRevision:9},{frame:89}]){
  assert.throws(()=>apply(source,state(source,change),'leftShoe','studio',leftStamp),/变化/);
 }
 const other=structuredClone(source);other.presenter.wardrobe.leftShoe='studio';
 assert.throws(()=>apply(other,read,'leftShoe','studio',leftStamp),/变化/);
});

test('independent buttons disclose the pre-authored removal state and restore only the explicitly clicked side',()=>{
 const previous=global.document;
 function el(tag){return {tag,textContent:'',children:[],attributes:{},disabled:false,
  append(...v){this.children.push(...v)},setAttribute(k,v){this.attributes[k]=v},getAttribute(k){return this.attributes[k]??null}};}
 global.document={createElement:el};
 try{
  const root=el('div');let source=f(),project=1,disabled=false;
  const calls=[];
  const read=()=>state(source,{project,locked:disabled});
  const panel=installOneNativeFootwear(root,{read,write(req){calls.push(req);source=apply(source,read(),req.part,req.style,req.stamp);return !!source;}});
  panel.refresh();
  const [,,right,status]=root.children[0].children;
  const [label,actions]=right.children,[restore,recolor]=actions.children;
  assert.match(label.textContent,/右鞋 · 已卸下/);
  assert.equal(restore.getAttribute('aria-pressed'),'false');assert.equal(recolor.getAttribute('aria-pressed'),'false');
  restore.onclick();
  assert.equal(calls.length,1);assert.equal(calls[0].part,'rightShoe');
  assert.equal(source.presenter.wardrobe.leftShoe,undefined);assert.equal(source.presenter.wardrobe.rightShoe,undefined);
  assert.equal(source.presenter.wardrobe.cap,'off');
  assert.match(label.textContent,/右鞋 · 原装/);assert.equal(restore.getAttribute('aria-pressed'),'true');
  restore.onclick();assert.equal(calls.length,1);
  assert.match(status.textContent,/已切换为原装/);
  project++;disabled=true;panel.refresh();
  assert.equal(status.textContent,'');assert(recolor.disabled);assert.match(label.textContent,/锁定/);
  recolor.onclick();assert.equal(calls.length,1);
 }finally{global.document=previous}
});
