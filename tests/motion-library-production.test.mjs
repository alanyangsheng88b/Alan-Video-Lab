import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {Quaternion} from 'three';
import {authorMotion} from '../src/motion-controller.mjs';
import {createPresenter} from '../src/presenter.js';

// Keep the actual skin, bind matrices and geometry. Only the textures are
// removed from this in-memory copy for the DOM-free kinematics tests.
async function actorFromRig(){
 const bytes=readFileSync(new URL('../public/models/Alan_textured.glb',import.meta.url));
 const n=bytes.readUInt32LE(12),gltf=JSON.parse(bytes.subarray(20,20+n));
 delete gltf.images;delete gltf.textures;delete gltf.materials;
 for(const m of gltf.meshes)for(const part of m.primitives)delete part.material;
 const body=Buffer.from(JSON.stringify(gltf));assert.ok(body.length<=n);
 bytes.fill(32,20,20+n);body.copy(bytes,20);
 return createPresenter(await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),''));
}

const settings={height:1.8,position:[0,0,0],motion:'walk',yaw:.7,footLock:1};
const dist=(a,b)=>Math.hypot(...a.map((x,i)=>x-b[i]));
const target=[1,1,2];

test('walk without a take plants shoes after the root hits its stage limit',async t=>{
 const actor=await actorFromRig();t.after(()=>actor.dispose());
 const first=actor.pose(settings,3.1,target),second=actor.pose(settings,3.2,target);
 assert.equal(first.bones.length,65);
 assert.deepEqual(first.rootPosition,second.rootPosition);
 const slide=dist(first.controls.LeftFoot,second.controls.LeftFoot);
 assert.ok(slide<1e-5,'planted drift: '+slide);
 assert.ok(second.contacts.Left.locked);
 const goal=[...first.controls.LeftFoot];goal[1]+=.05;
 const authored=actor.pose(settings,3.1,target,{LeftFoot:goal});
 assert.equal(authored.contacts.Left.locked,false);
 assert.ok(dist(authored.controls.LeftFoot,goal)<1e-6);
});

test('planted foot keeps its world-space heading while the torso turns',async t=>{
 const actor=await actorFromRig();t.after(()=>actor.dispose());
 const take=authorMotion('walk',{duration:3}).map(k=>({...k,yaw:.4*k.time,position:[0,0,.14*k.time]}));
 const p={...settings,take};
 let shoe;actor.root.traverse(b=>{if(b.isBone&&b.name.endsWith('LeftFoot'))shoe=b});
 const at=time=>{
  const frame=actor.pose(p,time,target);
  assert.ok(frame.contacts.Left.locked);
  return shoe.getWorldQuaternion(new Quaternion());
 };
 const drift=at(.1).angleTo(at(.4));
 assert.ok(drift<1e-6,'shoe yaw drift (rad): '+drift);
 const replay=at(1.1);at(.1);
 assert.ok(replay.angleTo(at(1.1))<1e-6);
});

test('swing lift has zero endpoint velocity without losing mid-stride clearance',async t=>{
 const actor=await actorFromRig();t.after(()=>actor.dispose());
 const pose=time=>actor.pose(settings,time,target);
 const y=time=>pose(time).contacts.Left.target[1];
 assert.ok(y(.775)-y(.55)>.054*settings.height);
 const dt=1e-4;
 for(const [edge,sign] of [[.55,1],[1,-1]]){
  const rate=Math.abs(y(edge+sign*dt)-y(edge))/dt;
  assert.ok(rate<.005*settings.height,'shoe impact velocity: '+rate);
 }
 const hip=time=>pose(time).pelvis[1];
 const cusp=Math.abs(hip(1+dt)+hip(1-dt)-2*hip(1))/dt;
 assert.ok(cusp<.005*settings.height,'pelvis velocity jump: '+cusp);
});

test('explicit hand pin survives an idle-to-show blend on the real skeleton',async t=>{
 const actor=await actorFromRig();t.after(()=>actor.dispose());
 const take=authorMotion('idle',{duration:3}).map(k=>({...k,mode:k.time<1?'idle':'show'}));
 const p={...settings,take,blendDuration:.54,speechAccent:.87,face:{speech:[{time:0,value:0},{time:.85,value:1},{time:3,value:0}]}};
 const at=1.27,frame=actor.pose(p,at,target);
 assert.equal(frame.blendFrom,'idle');
 const [shoulder,,wrist]=frame.limbs.LeftHand.points;
 const pin=wrist.map((x,i)=>x+.08*(shoulder[i]-x));
 const actual=actor.pose(p,at,target,{LeftHand:pin}).controls.LeftHand;
 assert.ok(dist(pin,actual)<1e-6,'blend pin error: '+dist(pin,actual));
});

import {gestureTransitionWeight,phraseGesture,strideAt} from '../src/production-performance.mjs';

test('gesture curves anticipate phrases, follow through and suppress intra-word gaps',()=>{
 const keys=[{time:0,value:0},{time:1,value:1},{time:3,value:0}];
 const gap=[...keys.slice(0,2),{time:1.42,value:0},{time:1.46,value:1},keys.at(-1)];
 const sample=t=>phraseGesture(keys,t,4,1);
 assert.ok(sample(.88).rise>0);
 assert.ok(sample(1.37).curl>sample(1.07).curl);
 assert.deepEqual(sample(0),sample(3.97));
 for(let i=0;i<=400;i++){
  const t=i/100,d=sample(t);
  assert.deepEqual(d,phraseGesture(gap,t,4,1));
  assert.ok(Math.abs(d.rise)<=.017&&Math.abs(d.forward)<=.012);
  assert.ok(Math.abs(d.curl)<=.039&&Math.abs(d.lean)<=.018);
 }
});

test('heading crosses the ±π seam by the short arc and expressive easing preserves edit times',()=>{
 const {heading}=strideAt(.775,.55,Math.PI-.1,-Math.PI+.1);
 assert.ok(Math.abs(heading-Math.PI)<1e-12);
 for(const x of [0,.5,1])assert.equal(gestureTransitionWeight(x),x);
 for(let i=1;i<=500;i++)assert.ok(gestureTransitionWeight(i/500)>gestureTransitionWeight((i-1)/500));
});
