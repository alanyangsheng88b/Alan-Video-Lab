/**
 * Optional real-pixel test. Run after npm ci --prefix server/motion-renderer.
 * No renderer, assets or credentials downloaded during testing. Compare within
 * one machine (different OS font stacks can legitimately change antialiasing).
 */
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {motionTemplate,motionLayer,drawMotion,validateMotion} from '../src/alan-motion.mjs';

const {createCanvas}=createRequire(new URL('../server/motion-renderer/package.json',import.meta.url))('@napi-rs/canvas');
const digest=x=>createHash('sha256').update(x).digest('hex');
let editCount=0, caseCount=0;
for(const kind of ['type','science','ui','cinema']){
  for(const orientation of ['portrait','landscape']) {
    const [w,h]=orientation==='portrait'?[540,960]:[960,540];
    const cv=createCanvas(w,h),ctx=cv.getContext('2d');
    const frame=(motion,at=90)=>{
      ctx.fillStyle='#081326'; ctx.fillRect(0,0,w,h);
      drawMotion(ctx,motion,at/30);
      return digest(ctx.getImageData(0,0,w,h).data);
    };
    const m=motionTemplate(kind,orientation), save=JSON.stringify(m);
    const src=frame(m), reopened=validateMotion(JSON.parse(save),6);
    assert.notEqual(frame(m,24),src);
    assert.equal(frame(reopened),src);
    const edits={
      title:'低通测试 · LOW‑PASS',subtitle:'RC / SIGNAL LAB',color:'#f46633',
      intensity:1.7,speed:.64,x:.1,y:.2,opacity:.77,mask:'circle',font:'mono'
    };
    if(kind==='type')edits.labels=['输入','输出','比较'];
    if(kind==='ui')Object.assign(edits,{station:'TEST',sampleRate:22.05,buffer:512});
    if(kind==='science')Object.assign(edits,{resistance:2200,capacitance:1.5,voltage:3.3,windowMs:2});
    if(kind==='cinema')edits.particleCount=160;
    for (const [key,value] of Object.entries(edits)){
      const test=structuredClone(m);
      test.layers[0][key]=value;
      assert.notEqual(frame(validateMotion(test,6)),src,kind+' '+orientation+' '+key);
      editCount++;
    }
    const child=structuredClone(m);
    child.layers.push({...motionLayer('group','g'),x:.2});
    child.layers[0].parent='g';
    assert.notEqual(frame(validateMotion(child,6)),src);
    assert.equal(frame(reopened),src);
    assert.equal(JSON.stringify(m),save);
    caseCount++;
    console.log(kind,orientation,w,h,'F090',src);
  }
}
console.log({caseCount,editCount});
