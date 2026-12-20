import assert from 'node:assert/strict';
import {test} from 'node:test';
import {isMotionTextLayer,withMotionLayerTitle} from '../src/motion-layer-title.mjs';
import {motionLayer} from '../src/alan-motion.mjs';
import {createMotionScene} from '../src/motion-studio-project.mjs';
import {validateScene} from '../src/scene-ir.mjs';

test('a native title command updates only one layer and retains scene identity data and keyframes',()=>{
 const source=createMotionScene('type');
 const sibling=motionLayer('subtitle','subtitle-added',source.duration);
 source.motion.layers[0].keys=[{time:.5,opacity:.75,ease:'smooth'}];
 source.motion.layers.push(sibling);
 const before=structuredClone(source);
 const next=withMotionLayerTitle(source,'mg1','电路就是这样流动');
 assert.equal(next.title,source.title);
 assert.equal(next.duration,source.duration);
 assert.strictEqual(next.motion.layers[1],sibling);
 assert.strictEqual(next.motion.layers[0].keys,source.motion.layers[0].keys);
 assert.equal(validateScene(next).motion.layers[0].title,'电路就是这样流动');
 assert.deepEqual(source,before);
 assert.strictEqual(withMotionLayerTitle(source,'mg1',source.motion.layers[0].title),source);
});

test('only actual visible-text layer kinds get a quick text control; bad writes are rejected',()=>{
 for(const kind of ['text','subtitle','type','ui','science','cinema'])assert.equal(isMotionTextLayer({kind}),true);
 for(const kind of ['shape','group','particles','future'])assert.equal(isMotionTextLayer({kind}),false);
 assert.equal(isMotionTextLayer(undefined),false);
 const source=createMotionScene('science');
 assert.throws(()=>withMotionLayerTitle(source,'unknown','新文字'),/图层已变化/);
 assert.throws(()=>withMotionLayerTitle(source,'mg1','字'.repeat(101)),/100 字/);
 assert.throws(()=>withMotionLayerTitle(source,'mg1',null),/100 字/);
 assert.equal(validateScene(withMotionLayerTitle(source,'mg1','')).motion.layers[0].title,'');
});

