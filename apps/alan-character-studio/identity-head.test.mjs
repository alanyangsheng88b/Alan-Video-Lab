import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { FACE_CONTROLS } from '../../packages/alan-character-core/catalog.mjs';
import { makeIdentityHead, identityHeadMetrics, identityReferenceExpression } from './identity-head.mjs';

const portrait = {
  style:'chibi', palette:{skin:'#f8c9a4', hair:'#232337'},
  face:{widthHeight:.98, eyeSpacing:.39, eyeWidth:.205, eyeOpen:.86, eyeY:.586,
    noseWidth:.115, lipWidth:.232, jawWidth:.82, lowerLip:.21, depth:.91, irisColor:'#513022'}
};
const make = (profile=portrait, quality='low')=>makeIdentityHead(THREE,profile,{quality});
const point = (node,k,channel) => {
  const g = node.geometry, result = new THREE.Vector3().fromBufferAttribute(g.attributes.position,k);
  const delta = g.morphAttributes.position?.[node.morphTargetDictionary?.[channel]];
  return delta ? result.add(new THREE.Vector3().fromBufferAttribute(delta,k)) : result;
};
const center = (node,channel) => point(node, (node.geometry.attributes.position.count-1)/2,channel);
function deltas(head) {
  const out=new Map();
  head.traverse(node=>{
    if (!node.isMesh) return;
    const g=node.geometry, size=g.attributes.position.count;
    for (const attr of Object.values(g.attributes)) assert.ok(attr.array.every(Number.isFinite));
    for (const [name,index] of Object.entries(node.morphTargetDictionary??{})) {
      assert.ok(g.morphTargetsRelative);
      const attr=g.morphAttributes.position[index];
      assert.equal(attr.count,size);assert.ok(attr.array.every(Number.isFinite));
      assert.ok(attr.array.some(x=>Math.abs(x)>1e-6),node.name+': '+name+' empty');
      if (!out.has(name)) out.set(name,[]);
      out.get(name).push([node.name,attr.array]);
    }
  });
  return out;
}
test('identity head uses measured face width, eye spacing and separate local contours',()=>{
  const a=make(), b=make({...portrait,face:{...portrait.face,jawWidth:.61,eyeSpacing:.318,eyeY:.54,lipWidth:.33,noseWidth:.19}});
  const metrics=identityHeadMetrics(portrait);
  assert.equal(metrics.radiusX,.49);
  assert.ok(Math.abs(metrics.eyeY+.086)<1e-6);
  for(const name of ['Identity_Skin','Identity_IrisLeft','Identity_UpperLip','Identity_LidUpperRight']){
    const mesh=a.getObjectByName(name),other=b.getObjectByName(name);
    assert.ok(mesh?.isMesh && other?.isMesh);
    assert.notDeepEqual(mesh.geometry.attributes.position.array,other.geometry.attributes.position.array,name);
  }
  assert.ok(center(a.getObjectByName('Identity_IrisLeft')).x>center(b.getObjectByName('Identity_IrisLeft')).x);
  const skin=a.getObjectByName('Identity_Skin').geometry;
  const rest=new THREE.Box3().setFromBufferAttribute(skin.attributes.position);
  assert.equal(rest.min.y,-.5);assert.equal(rest.max.y,.5);
});
test('all semantic controls have local nonzero geometry deltas, not uniform scales or names alone',()=>{
  for (const quality of ['low','medium','high','ultra']){
    const head=make(portrait,quality),weights=deltas(head);
    assert.deepEqual([...weights.keys()].sort(),FACE_CONTROLS.map(c=>c.id).sort());
    const hashes=new Set();
    for(const [name,parts] of weights){
      const key=parts.map(([mesh,vertices])=>mesh+':'+Buffer.from(vertices.buffer).toString('base64')).join('|');
      assert.ok(!hashes.has(key),'duplicate '+name);
      hashes.add(key);
    }
  }
});
test('a blink sweeps the two lids together without shrinking the iris, opening jaw reveals the inner mouth',()=>{
  const head=make();
  const get=n=>head.getObjectByName('Identity_'+n);
  const seam = (n,key)=>{const mesh=get(n);return point(mesh,mesh.userData.uSegments/2,key)};
  const gap=key=>seam('LidUpperLeft',key).y-seam('LidLowerLeft',key).y;
  assert.ok(gap()>.1);assert.ok(Math.abs(gap('eyeBlinkLeft'))<1e-5);
  assert.equal(gap('eyeBlinkRight'),gap());
  assert.ok(!Object.hasOwn(get('IrisLeft').morphTargetDictionary,'eyeBlinkLeft'));
  assert.ok(seam('LidUpperLeft','eyeBlinkLeft').z>center(get('IrisLeft')).z);
  assert.ok(seam('LowerLip','jawOpen').y<seam('LowerLip').y-.055);
  assert.ok(center(get('Tongue'),'tongueOut').z>center(get('Tongue')).z+.01);
});
test('quality changes actual geometry while preserving landmark positions and finite fallbacks',()=>{
  let total=0;
  for (const level of ['low','medium','high','ultra']){
    const head=make({...portrait,face:{...portrait.face,eyeWidth:NaN,eyeOpen:Infinity}},level);
    let next=0;
    head.traverse(node=>{if(node.isMesh)next+=node.geometry.index.count/3});
    assert.ok(next>total);total=next;
    assert.ok(Math.abs(center(head.getObjectByName('Identity_IrisLeft')).x-.1911)<.00001);
  }
});

test('measured open-mouth cue drives the jaw without overwriting the neutral bind',()=>{
 const still=identityReferenceExpression({face:{smile:.5}});
 const result=identityReferenceExpression({face:{smile:.5,mouthOpen:.091}});
 assert.equal(still.jawOpen,0);
 assert.ok(result.jawOpen>.5&&result.jawOpen<=.58);
 assert.equal(result.mouthSmileLeft,still.mouthSmileLeft);
});
