import {test} from 'node:test';
import assert from 'node:assert/strict';
import {bind,deform,project} from './binding.mjs';
const rest=[[0,0,0],[1,0,0],[0,1,0]], bary=[.25,.25,.5], cov=[[9,0,0],[0,4,0],[0,0,1]];
const binding=()=>bind(rest,bary,cov,.1);
const eq=(a,b)=>a.flat(Infinity).forEach((x,i)=>assert.ok(Math.abs(x-b.flat(Infinity)[i])<1e-8));
test('rest pose round trip',()=>{const r=deform(binding(),rest);eq(r.center,[.25,.5,.1]);eq(r.cov,cov)});
test('rotation plus translation',()=>{const r=deform(binding(),[[2,3,4],[2,4,4],[1,3,4]]);eq(r.center,[1.5,3.25,4.1]);eq(r.cov,[[4,0,0],[0,9,0],[0,0,1]])});
test('anisotropic stretch + shear with retained normal thickness',()=>{const r=deform(binding(),[[0,0,0],[2,0,0],[1,3,0]]);eq(r.center,[1,1.5,.1]);eq(r.cov,[[40,12,0],[12,36,0],[0,0,1]])});
test('collapsed, skinny or nonfinite faces are culled',()=>{for (const a of [[[0,0,0],[1,0,0],[2,0,0]],[[0,0,0],[1e8,0,0],[1e8,1e-5,0]],[[0,0,0],[Infinity,0,0],[0,1,0]]])assert.equal(deform(binding(),a),null)});
test('invalid binding data is rejected',()=>{assert.throws(()=>bind(rest,[-1,1,1],cov));assert.throws(()=>bind(rest,bary,[[1,2,0],[2,1,0],[0,0,1]]));assert.throws(()=>bind(rest,bary,[[1,1,0],[0,1,0],[0,0,1]]));assert.throws(()=>bind(rest,bary,cov,NaN));});
test('projected ellipse and camera-space roll',()=>{const r=project(cov,[0,1,0],[-1,0,0]);eq(r.radii,[3,2]);assert.ok(Math.abs(Math.abs(r.angle)-Math.PI/2)<1e-8)});
test('order and repeated deformation have no drift',()=>{const b=binding(), b1=deform(b,rest);deform(b,[[0,0,0],[2,0,0],[1,3,0]]);assert.deepEqual(b1,deform(b,rest));});
test('direct screen-space projection equals full 3×3 covariance', async ()=>{
 const {projectFace}=await import('./binding.mjs');
 const b=binding();
 for(let i=0;i<24;i++){
  const t=[[0,0,0],[1+i*.02,0,.1],[.3,1+i*.01,.2]], a=i*.2;
  const x=[Math.cos(a),0,Math.sin(a)], y=[0,1,0];
  const ref=deform(b,t), slow=project(ref.cov,x,y), fast=projectFace(b,t,x,y);
  eq(fast.center,ref.center);eq(fast.radii,slow.radii);
  assert.ok(Math.abs(Math.sin(fast.angle-slow.angle))<1e-8);
 }
 assert.equal(projectFace(b,[[0,0,0],[1,0,0],[2,0,0]],[1,0,0],[0,1,0]),null);
});
