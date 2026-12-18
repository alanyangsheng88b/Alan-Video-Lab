import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {normalizeGenerationSettings,applyGenerationStyle,MESH_QUALITIES,CHARACTER_STYLES} from './generation-settings.mjs';
import {buildIdentityAvatar} from './identity-rig.mjs';
import {newIdentityProvider} from './identity-provider.mjs';
import {disposeAvatar} from './image-avatar-provider.mjs';
import {FACE_CONTROLS,JOINTS} from '../../packages/alan-character-core/catalog.mjs';

const cutout={style:'chibi',palette:{skin:'#efc79a',hair:'#241f20',shirt:'#19a8b2',pants:'#284680',shoes:'#925730'},
 proportions:{headHeight:.38,headWidth:.36,legLength:.32,hipWidth:.19,shoulderWidth:.26},
 profile:{face:{depth:.81,jawWidth:.81,eyeWidth:.22,eyeOpen:.64},evidence:{depth:'side-silhouette'},
 hair:{volume:.65,part:.38},clothing:{top:'hoodie',bottom:'jeans',bag:true}}};
const avatar=(settings,quality='low')=>buildIdentityAvatar(T,cutout,{quality,settings});
const points=(m,name)=>m.root.getObjectByName(name).geometry.attributes.position.array;
const active=a=>{
 assert.deepEqual([...a.bones.keys()].sort(),[...JOINTS].sort());
 assert.deepEqual(a.channels,[...FACE_CONTROLS.map(x=>x.id)]);
 assert.ok(a.actions.length>=6);
 assert.equal(a.settings.generatedTriangles,a.stats.triangles);
};
test('reject unsupported tiers, invalid numerical controls and untrusted values; never echo arbitrary source data',()=>{
 for(const settings of [{mode:'fake'},{textureSize:4096},{seed:-1},{seed:65536},{seed:6.3},{roughness:null,faceQuality:'8k'},
  {style:'fake'},{roughness:'NaN'},{roughness:1.51},{maxTriangles:499},{maxTriangles:1e7},{textureSize:128}]){
  assert.throws(()=>normalizeGenerationSettings(settings),RangeError);
 }
 assert.throws(()=>normalizeGenerationSettings({},'unlimited'));
 const clean=normalizeGenerationSettings({seed:'77',debug:'private-blob',hairQuality:'high',mode:'quick'});
 assert.equal(clean.seed,77);assert.equal(clean.lod.hair,'high');
 assert.ok(Object.isFrozen(clean)&&Object.isFrozen(clean.lod));
 assert.ok(!JSON.stringify(clean).includes('private-blob'));
});
test('artist-selected proportions rebuild the skeleton, preserve side measurements and leave the source untouched',()=>{
 const source=structuredClone(cutout), styles=new Set();
 for(const style of CHARACTER_STYLES){
  const styled=applyGenerationStyle(cutout,normalizeGenerationSettings({style}));
  assert.equal(styled.profile.face.depth,.81);
  styles.add(styled.proportions.headHeight);
 }
 assert.equal(styles.size,CHARACTER_STYLES.length);
 const chibi=avatar({style:'chibi'}), realistic=avatar({style:'realistic'});
 assert.ok(chibi.dimensions.head>realistic.dimensions.head);
 assert.ok(chibi.bones.get('LeftLeg').position.y>realistic.bones.get('LeftLeg').position.y);
 assert.notDeepEqual(points(chibi,'Identity_Skin'),points(realistic,'Identity_Skin'));
 assert.deepEqual(source,cutout);
 for(const a of [chibi,realistic]){active(a);disposeAvatar(a.root)}
});
test('quick, motion and detail spend actual triangle budget on different surfaces without dropping controls',()=>{
 const q=avatar({mode:'quick'},'medium'),a=avatar({mode:'animation'},'medium'),d=avatar({mode:'detail'},'medium');
 assert.ok(q.stats.triangles<a.stats.triangles&&a.stats.triangles<d.stats.triangles);
 assert.ok(points(a,'LeftArmSkin').length>points(q,'LeftArmSkin').length);
 assert.ok(points(a,'RightLegSkin').length>points(q,'RightLegSkin').length);
 assert.ok(points(d,'Identity_Skin').length>points(a,'Identity_Skin').length);
 for(const v of [q,a,d]){active(v);disposeAvatar(v.root)}
});
test('four uniform sampling tiers preserve all 52 effective controls and the 65-joint bind',()=>{
 let last=0;
 for(const quality of MESH_QUALITIES){
  const model=avatar({mode:'custom'},quality);active(model);
  assert.ok(model.stats.triangles>last);last=model.stats.triangles;
  disposeAvatar(model.root);
 }
});
test('seed affects only hair locks, replays exactly, and changing one tier preserves other geometry',()=>{
 const a=avatar({seed:18}),b=avatar({seed:123}),c=avatar({seed:18,apparelQuality:'medium'});
 for(const name of ['Identity_Skin','IdentityHair_Base','Identity_hoodie','LeftPalm'])assert.deepEqual(points(a,name),points(b,name));
 assert.notDeepEqual(points(a,'IdentityHair_Locks'),points(b,'IdentityHair_Locks'));
 assert.deepEqual(points(a,'IdentityHair_Locks'),points(c,'IdentityHair_Locks'));
 assert.notEqual(points(a,'Identity_hoodie').length,points(c,'Identity_hoodie').length);
 for(const v of [a,b,c])disposeAvatar(v.root);
});
test('auto-region budget counts real triangles; pinned regions are not silently remeshed to mask budget conflict',()=>{
 const a=avatar({mode:'detail',maxTriangles:30000},'medium');
 assert.ok(a.settings.budgetMet&&a.stats.triangles<=30000&&a.settings.budgetReductions.length);
 active(a);
 assert.equal(a.root.children.filter(o=>o.name==='IdentityTorso').length,1);
 const b=avatar({mode:'custom',maxTriangles:30000,faceQuality:'high'},'medium');
 assert.equal(b.settings.budgetMet,false);assert.ok(b.stats.triangles>30000);
 assert.equal(b.settings.lod.face,'high');active(b);
 for(const v of [a,b])disposeAvatar(v.root);
});
test('fabric charts preserve skinning and vertex positions per triangle; detail is reused on local replacement and released on model disposal',()=>{
 const a=avatar({}),b=avatar({textureSize:512,roughness:1.2});
 const textile=b.parts.shirt[0].material.normalMap;
 assert.equal(textile.image.width,512);assert.equal(textile.image.height,512);
 assert.ok(textile.image.data.some((x,i)=>i%4===0&&x>138));
 assert.ok(textile.image.data.some((x,i)=>i%4===1&&x<114));
 assert.equal(a.stats.triangles,b.stats.triangles);
 assert.equal(a.parts.shirt[0].material.normalMap,null);
 assert.equal(b.root.getObjectByName('Identity_Skin').material.normalMap,null);
 b.bones.get('LeftForeArm').rotation.z=.71;a.bones.get('LeftForeArm').rotation.z=.71;
 a.root.updateMatrixWorld(true);b.root.updateMatrixWorld(true);
 for(const key of ['shirt','pants','bag'])for(const [j,mesh] of b.parts[key].entries()){
  const ref=a.parts[key][j];
  assert.ok(mesh.material.roughness>ref.material.roughness);
  assert.equal(mesh.material.normalMap,textile);
  const g=mesh.geometry,uv=g.attributes.uv;
  assert.equal(uv.count,g.attributes.position.count);
  assert.ok(uv.array.every(Number.isFinite));
  const P=(m,i)=>m.getVertexPosition(m.geometry.index.getX(i),new T.Vector3());
  for(let i=0;i<g.index.count;i+=17)assert.ok(P(ref,i).distanceTo(P(mesh,i))<1e-7);
 }
 let freed=0;textile.addEventListener('dispose',()=>freed++);
 b.updateOutfit({top:'jacket',bottom:'trousers'});
 assert.equal(freed,0);
 assert.equal(b.parts.shirt[0].material.normalMap,textile);
 assert.equal(b.parts.bag[0].material.normalMap,textile);
 assert.equal(b.parts.shirt[0].material.normalMap.image.width,512);
 for(const v of [a,b])disposeAvatar(v.root);
 assert.equal(freed,1);
});
test('generation provider passes options and honors user cancellation before mesh construction',async()=>{
 const c=new AbortController(),provider=newIdentityProvider();
 await assert.rejects(provider.generate(cutout,{signal:c.signal,onStage:()=>c.abort()}),{name:'AbortError'});
 const avatar=await provider.generate(cutout,{quality:'low',settings:{seed:21,mode:'quick'}});
 assert.equal(avatar.settings.seed,21);assert.equal(avatar.settings.mode,'quick');
 disposeAvatar(avatar.root);
});
