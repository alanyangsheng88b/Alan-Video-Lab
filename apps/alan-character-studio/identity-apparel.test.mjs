import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { makeIdentityApparel, makeIdentityHair } from './identity-apparel.mjs';

function bindRig() {
  const bones = new Map();
  const add = (name,x,y,z=0) => {
    const b = new T.Bone();
    b.name=name;
    b.position.set(x,y,z);
    b.updateMatrixWorld(true);
    bones.set(name,b);
  };
  add('Hips',0,.337); add('Spine',0,.38); add('Spine1',0,.45); add('Spine2',0,.54);
  add('Neck',0,.612); add('Head',0,.65);
  for(const side of ['Left','Right']){
    const s=side==='Left'?1:-1;
    add(side+'Shoulder',s*.04,.569);add(side+'Arm',s*.11,.57);
    add(side+'ForeArm',s*.241,.57);add(side+'Hand',s*.35,.57);
    add(side+'UpLeg',s*.058,.34);add(side+'Leg',s*.058,.19);
    add(side+'Foot',s*.058,.045);add(side+'ToeBase',s*.058,.018,.065);
  }
  return {bones,skeleton:new T.Skeleton([...bones.values()])};
}
const chibi={style:'chibi',palette:{hair:'#152132',shirt:'#ffc026',pants:'#527fa9',shoes:'#0066cc'},
  proportions:{headHeight:.33,headWidth:.30},face:{widthHeight:.91,depth:.96,eyeY:.555},
  hair:{length:.23,volume:.78,curl:.32,fringe:.81,part:.23},
  clothing:{top:'hoodie',bottom:'jeans',bag:true,bagColor:'#ef7529',sleeveLength:.98,
    colorBlocks:['#22c6b6','#ed4813','#e62812'],shoeColors:['#006eee','#eeee44','#ffffee']}};

function inspect(o) {
  const result={vertices:0, triangles:0, slots:new Set(),points:[]};
  o.traverse(n=>{
    if(!n.isMesh)return;
    const g=n.geometry, {position,normal,color,skinWeight,skinIndex}=g.attributes;
    assert.ok(n.userData.slot);
    result.slots.add(n.userData.slot);
    result.vertices+=position.count;
    result.triangles+=g.index.count/3;
    assert.ok(g.index.array.every(v=>v<position.count));
    assert.ok([position,normal,color].every(a=>a.count===position.count && a.array.every(Number.isFinite)));
    assert.ok(color.array.every(v=>v>=0&&v<=1));
    if(n.userData.slot!=='hair'){
      assert.ok(n.isSkinnedMesh);
      assert.equal(skinWeight.count,position.count);
      assert.ok(skinIndex.array.every(v=>v<n.skeleton.bones.length));
      for(let i=0;i<position.count;i++){
        const w=new T.Vector4().fromBufferAttribute(skinWeight,i);
        assert.ok(Math.abs(w.x+w.y+w.z+w.w-1)<1e-5);
      }
    }
    result.points.push(...position.array);
  });
  return result;
}
test('hood, sleeves, full legs, sneakers and removable satchel are genuine skinned geometry',()=>{
  const rig=bindRig();
  const outfit=makeIdentityApparel(T,chibi,rig), report=inspect(outfit);
  assert.deepEqual([...report.slots].sort(),['bag','leftShoe','pants','rightShoe','shirt']);
  const altered=makeIdentityApparel(T,{...chibi,clothing:{top:'shirt',bottom:'shorts',sleeveLength:.33}},rig);
  const shorts=inspect(altered);
  assert.ok(!shorts.slots.has('bag'));
  const bounds=(o,slot)=>{
    const box=new T.Box3();
    o.traverse(n=>{if(n.isMesh&&n.userData.slot===slot){n.geometry.computeBoundingBox();box.union(n.geometry.boundingBox)}});
    return box;
  };
  assert.ok(bounds(outfit,'pants').min.y<.09);
  assert.ok(bounds(altered,'pants').min.y>.13);
  assert.ok(bounds(altered,'shirt').max.x<bounds(outfit,'shirt').max.x-.05);
  let maxFollow=0;
  const limb=rig.bones.get('LeftForeArm');
  limb.rotation.z=.6;limb.updateMatrixWorld(true);
  outfit.traverse(n=>{if(n.isMesh&&n.userData.slot==='shirt'){
    const p=n.geometry.attributes.position;
    for(let i=0;i<p.count;i++) if(p.getX(i)>.32) {
      const q=n.applyBoneTransform(i,new T.Vector3().fromBufferAttribute(p,i));
      maxFollow=Math.max(maxFollow,q.y-p.getY(i));
    }
  }});
  assert.ok(maxFollow>.035,'garment must bend with the forearm');
});
test('hair shape follows observed length, part and fringe, not just palette',()=>{
  const hair=makeIdentityHair(T,chibi), first=inspect(hair);
  const longer=makeIdentityHair(T,{...chibi,hair:{...chibi.hair,length:.89,part:.75,fringe:.19}});
  const second=inspect(longer);
  assert.ok(new T.Box3().setFromObject(longer).min.y<new T.Box3().setFromObject(hair).min.y-.15);
  assert.notDeepEqual(first.points,second.points);
  assert.ok(first.slots.has('hair'));
  assert.deepEqual(first.points,inspect(makeIdentityHair(T,chibi)).points,'identity is reproducible');
});
test('geometry detail is tiered while preserving the outfit',()=>{
  const rig=bindRig();
  let triangles=0;
  for(const quality of ['low','medium','high','ultra']){
    const outfit=inspect(makeIdentityApparel(T,chibi,{...rig,quality}));
    const hair=inspect(makeIdentityHair(T,chibi,{quality}));
    assert.ok(triangles<outfit.triangles+hair.triangles);
    assert.equal(outfit.slots.size,5);
    triangles=outfit.triangles+hair.triangles;
  }
});
