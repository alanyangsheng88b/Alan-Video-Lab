import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {buildIdentityAvatar,identityDimensions} from './identity-rig.mjs';
import {JOINTS} from '../../packages/alan-character-core/catalog.mjs';
function photo(style='chibi',top='hoodie',bottom='jeans',bag=true,eyeWidth=.28){
 const palette={skin:'#eca184',hair:'#241f27',shirt:'#369d88',pants:'#313a66',shoes:'#723098'};
 return {style,palette,proportions:{headHeight:style==='chibi'?.39:.18,shoulderWidth:.27,hipWidth:.18,legLength:style==='chibi'?.30:.48},
  profile:{face:{widthHeight:style==='chibi'?1.1:.87,eyeWidth,jawWidth:style==='chibi'?.91:.64,eyeOpen:.62},hair:{length:style==='chibi'?.28:.68,fringe:.62},
   clothing:{top,bottom,bag,colors:{top:'#369d88',bottom:'#313a66',bag:'#df6928'}},body:{depthScale:1.04}}};
}
test('safe rig dimensions remain normalized under hostile or contradictory numeric inputs',()=>{
 const y=identityDimensions({style:'chibi',proportions:{headHeight:99,armLength:-4,legLength:Infinity,hipWidth:99}});
 assert.ok(y.head<.5&&y.leg>0&&y.clav>y.leg&&y.arm>=.155);
});
test('independent mesh covers actual bound geometry, active channels and moving clips, without any G4 file',()=>{
 const base=buildIdentityAvatar(T,photo(),{quality:'low'});
 const second=buildIdentityAvatar(T,photo('real','tee','shorts',false,.16),{quality:'low'});
 assert.equal(base.stats.bones,65);
 assert.deepEqual(new Set(base.bones.keys()),new Set(JOINTS));
 assert.ok(base.stats.morphs>=8&&base.stats.morphs<=52);
 assert.ok(base.channels.includes('jawOpen')&&base.channels.includes('eyeBlinkLeft'));
 assert.ok(base.parts.bag.length>0&&second.parts.bag.length===0);
 assert.notEqual(base.dimensions.head,second.dimensions.head);
 assert.notEqual(base.stats.triangles,second.stats.triangles);
 assert.ok(base.actions.some(x=>x.name==='wave')&&base.actions.some(x=>x.name==='viseme-demo'));
 let skins=0, meshMorphs=0;
 base.root.traverse(o=>{
  if(o.isMesh){
   const g=o.geometry;assert.ok(g.attributes.position.array.every(Number.isFinite));
   if(o.morphTargetDictionary?.jawOpen!==undefined)meshMorphs++;
  }
  if(o.isSkinnedMesh){
   skins++;const w=o.geometry.attributes.skinWeight;
   for(let i=0;i<w.count;i++)assert.ok(Math.abs(w.getX(i)+w.getY(i)+w.getZ(i)+w.getW(i)-1)<1e-5);
  }
 });
 assert.ok(skins>=12&&meshMorphs>0);
 const m=new T.AnimationMixer(base.root),w=m.clipAction(base.actions.find(a=>a.name==='wave'));
 const arm=base.bones.get('LeftArm'),q=arm.quaternion.clone();w.play();m.update(.57);
 assert.ok(q.angleTo(arm.quaternion)>.08);
 const tris=base.stats.triangles;base.setPartVisible('bag',false);
 assert.ok(base.stats.triangles<tris);
 assert.equal(base.root.userData.identity.template,undefined);
});
test('localized wardrobe correction preserves the existing head, rig and in-progress pose',()=>{
 const a=buildIdentityAvatar(T,photo(),{quality:'low'});
 const head=a.root.getObjectByName('IdentityHead'),arm=a.bones.get('LeftArm');
 const mixer=new T.AnimationMixer(a.root);mixer.clipAction(a.actions.find(x=>x.name==='wave')).play();mixer.update(.64);
 const pose=arm.quaternion.clone(), item=a.parts.shirt.at(0);
 a.updateOutfit({top:'jacket',bottom:'shorts',bag:false});
 assert.equal(a.root.getObjectByName('IdentityHead'),head);
 assert.equal(a.bones.get('LeftArm'),arm);
 assert.deepEqual(arm.quaternion.toArray(),pose.toArray());
 assert.notEqual(a.parts.shirt.at(0),item);
 assert.equal(a.parts.bag.length,0);
 assert.equal(a.outfitOverrides.top,'jacket');
});
