import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { makeIdentityApparel, makeIdentityHair, sampleForeheadCurve } from './identity-apparel.mjs';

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

test('a measured asymmetric forehead arc shapes actual hair geometry without raising the opposite side',()=>{
  const trace=[.371,.356,.328,.298,.25,.244,.255];
  assert.ok(Math.abs(sampleForeheadCurve(trace,-.15)-.342)<1e-6);
  assert.equal(sampleForeheadCurve([.21,null,.26,.28,.29,.30,null],-.2),null);
  assert.equal(sampleForeheadCurve(trace,.42),null);
  const h={...chibi.hair,foreheadProfile:trace,observedFringe:chibi.hair.fringe};
  const mesh=(profile=h)=>makeIdentityHair(T,{...chibi,hair:profile},{quality:'medium'});
  const current=mesh(),mirrored=mesh({...h,foreheadProfile:[...trace].reverse()});
  const p=o=>o.getObjectByName('IdentityHair_Base').geometry.attributes.position;
  // Bottom rim, first radial ring. At +/- .22 face widths, the longer
  // measured fringe must extend below the mirror by at least 4% head height.
  const positive=3,negative=42-positive;
  assert.ok(p(current).getY(positive)>p(mirrored).getY(positive)+.045);
  assert.ok(p(current).getY(negative)<p(mirrored).getY(negative)-.045);
  // Back centre is not derived from the picture.
  assert.equal(p(current).getY(21),p(mirrored).getY(21));
  const grown=mesh({...h,fringe:Math.min(1,h.observedFringe+.15)});
  assert.ok(p(grown).getY(positive)<p(current).getY(positive)-.01);
});

test('a folded hood is genuine separately inspectable cloth, not a decal or a generic collar',()=>{
  const outfit=makeIdentityApparel(T,chibi,bindRig());
  const hood=outfit.getObjectByName('Identity_Hood');
  assert.ok(hood.isSkinnedMesh);
  assert.equal(hood.userData.garmentRegion,'hood');
  assert.equal(hood.userData.slot,'shirt');
  assert.equal(hood.material.map,null);
  const g=hood.geometry;
  assert.ok(g.index.count/3>=1_500);
  g.computeBoundingBox();
  const {min,max}=g.boundingBox;
  assert.ok(min.z<-.083&&max.z<-.013,'folded hood opens behind the collar, not on the face');
  assert.ok(min.y<.52&&max.y>.60&&max.y<.65);
  const tee=makeIdentityApparel(T,{...chibi,clothing:{top:'tee',bottom:'shorts'}},bindRig());
  assert.equal(tee.getObjectByName('Identity_Hood'),undefined);
});

test('reliable left/right measurements directly control open sleeve coverage and true colour regions',()=>{
  const rig=bindRig();
  const measured={...chibi,clothing:{...chibi.clothing,sleeveBySide:{left:.952,right:.49},
    garmentColors:{torso:'#2ab6bb',sleeveLeft:'#955ef0',sleeveRight:'#f4ca26',hood:'#2d55a4',
     cuffLeft:'#482192',cuffRight:'#cd7510',waistband:'#194150'}}};
  const out=makeIdentityApparel(T,measured,rig),b=rig.bones;
  const width=(node,side)=>{
    node.geometry.computeBoundingBox();
    const x=node.geometry.boundingBox[side==='Left'?'max':'min'].x;
    const origin=b.get(side+'Arm').position.x,wrist=b.get(side+'Hand').position.x;
    return (x-origin)/(wrist-origin);
  };
  const left=out.getObjectByName('Identity_LeftSleeve'),right=out.getObjectByName('Identity_RightSleeve');
  assert.equal(left.userData.lengthEvidence,'frontal-cuff');
  assert.equal(right.userData.lengthEvidence,'frontal-cuff');
  assert.ok(Math.abs(width(left,'Left')-.952)<.001 && Math.abs(width(right,'Right')-.49)<.001);
  assert.ok(width(left,'Left')-width(right,'Right')>.42);
  const color=(o,i)=>new T.Color().fromBufferAttribute(o.geometry.attributes.color,i);
  const aligns=(mesh,i,hex)=> {
    const p=new T.Vector3(...color(mesh,i).toArray()).normalize();
    const q=new T.Vector3(...new T.Color(hex).toArray()).normalize();
    assert.ok(p.dot(q)>.9998,mesh.name+' did not carry '+hex);
  };
  aligns(left,0,'#955ef0');aligns(right,0,'#f4ca26');
  aligns(left,left.geometry.attributes.color.count-4,'#482192');
  aligns(right,right.geometry.attributes.color.count-4,'#cd7510');
  aligns(out.getObjectByName('Identity_hoodie'),1,'#2ab6bb');
  aligns(out.getObjectByName('Identity_Hood'),1,'#2d55a4');
  assert.equal(out.getObjectByName('Identity_Hood').material.map,null,'not a baked source photo');
  const covered=makeIdentityApparel(T,{...measured,clothing:{...measured.clothing,sleeveBySide:{right:.49}}},rig);
  const leftPrior=covered.getObjectByName('Identity_LeftSleeve');
  assert.equal(leftPrior.userData.lengthEvidence,'category-prior');
  assert.equal(leftPrior.userData.lengthFromShoulder,.951,'no measured long sleeve copied from the other arm');
  const weights=left.geometry.attributes.skinWeight;
  for(let i=0;i<weights.count;i++)assert.ok(Math.abs(weights.getX(i)+weights.getY(i)+weights.getZ(i)+weights.getW(i)-1)<1e-6);
});

test('visible waist contours reshape the torso, leaving sleeve and hood buffers unchanged',()=>{
  const rig=bindRig(),analysis={...chibi,clothing:{...chibi.clothing,sleeveBySide:{left:.88,right:.91}}};
  const raw=makeIdentityApparel(T,analysis,rig);
  const cinched=makeIdentityApparel(T,{...analysis,clothing:{...analysis.clothing,torsoWidthProfile:[1,1,.945,.83,.82]}},rig);
  const mesh=x=>x.getObjectByName('Identity_hoodie'), positions=x=>x.geometry.attributes.position.array;
  function nearWaist(m){
    const p=m.geometry.attributes.position, x=[];
    for(let i=0;i<p.count;i++)if(Math.abs(p.getY(i)-.403)<.018)x.push(p.getX(i));
    return Math.max(...x)-Math.min(...x);
  }
  assert.ok(nearWaist(mesh(raw))-nearWaist(mesh(cinched))>.021);
  for(const id of ['Identity_LeftSleeve','Identity_RightSleeve','Identity_Hood','Identity_jeans'])
    assert.deepEqual(positions(raw.getObjectByName(id)),positions(cinched.getObjectByName(id)));
  const style=makeIdentityApparel(T,{...analysis,clothing:{...analysis.clothing,torsoWidthProfile:[-6,null,.0,8,9]}},rig);
  assert.deepEqual(positions(mesh(style)),positions(mesh(raw)),'invalid measurements keep neutral tailoring');
});
