import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {buildIdentityAvatar} from './identity-rig.mjs';
import {mergeAppearanceOverrides} from './identity-appearance.mjs';
import {disposeAvatar} from './image-avatar-provider.mjs';
import {FACE_CONTROLS} from '../../packages/alan-character-core/catalog.mjs';

const source={style:'chibi',proportions:{headHeight:.39,shoulderWidth:.29,hipWidth:.21,legLength:.337},profile:{
 face:{eyeWidth:.178,lipWidth:.28,jawWidth:.777},hair:{part:.58,fringe:.30,length:.29},
 clothing:{top:'hoodie',bottom:'jeans',bag:true,bagColor:'#d88730'},
}};
const build=(extra={})=>buildIdentityAvatar(T,source,{quality:'low',...extra});
const meshes=o=>{
 const result=[];
 o.traverse(n=>{if(n.isMesh)result.push(n)});
 return result;
};
const region=(m,part)=>[...new Set(m.parts[part].flatMap(meshes))];
const geometry=nodes=>nodes.map(o=>o.geometry);
const width=(m,y,tol=.014)=>{
 const p=m.geometry.attributes.position,at=[];
 for(let i=0;i<p.count;i++)if(Math.abs(y-p.getY(i))<tol)at.push(p.getX(i));
 assert.ok(at.length>3);
 return Math.max(...at)-Math.min(...at);
};

test('face edit swaps real local surface buffers while preserving the playing morph track and 52 supported controls',()=>{
 const m=build();
 const face=m.root.getObjectByName('IdentityHead'),identity=face.children.find(o=>o.name==='Identity_LowerLip');
 const eyes=m.parts.eyes.at(0),hand=m.bones.get('LeftHand'),hPose=hand.quaternion.setFromAxisAngle(new T.Vector3(0,0,1),.51).clone();
 const mixer=new T.AnimationMixer(m.root),clip=m.actions.find(x=>x.name==='viseme-demo');
 const playing=mixer.clipAction(clip).play();mixer.update(.20);
 const bound=identity.morphTargetInfluences,position=identity.geometry.attributes.position.array;
 const old=position.slice(),idx=identity.morphTargetDictionary.jawOpen,before=bound[idx];
 const untouched=[...region(m,'hair'),...m.parts.shirt,...m.parts.pants,...m.parts.shoes,...m.parts.bag];
 const protectedGeometry=geometry(untouched);
 const r=m.updateAppearance({face:{eyeWidth:.252,lipWidth:.356}});
 assert.deepEqual(r.changed,['face']);
 assert.equal(identity,face.getObjectByName('Identity_LowerLip'));
 assert.equal(identity.morphTargetInfluences,bound);
 assert.equal(identity.morphTargetDictionary.jawOpen,idx);
 assert.equal(eyes,m.parts.eyes.at(0));
 assert.equal(bound[idx],before);assert.equal(playing.time,.2);
 assert.notDeepEqual(identity.geometry.attributes.position.array,old);
 assert.deepEqual(geometry(untouched),protectedGeometry);
 assert.deepEqual(hand.quaternion.toArray(),hPose.toArray());
 assert.equal(m.stats.bones,65);
 assert.deepEqual(m.channels,FACE_CONTROLS.map(x=>x.id));
 mixer.update(.17);
 assert.ok(Math.abs(bound[idx]-before)>.20);
 const changedPosition=identity.geometry.attributes.position.array;
 m.updateAppearance({}, {replace:true});
 assert.notEqual(identity.geometry.attributes.position.array,changedPosition);
 assert.deepEqual(identity.geometry.attributes.position.array,old);
 assert.equal(identity.morphTargetInfluences,bound);
 disposeAvatar(m.root);
});

test('haircut only changes hair geometry and retains visibility, face and the same finite animated rig',()=>{
 const m=build(),head=m.root.getObjectByName('IdentityHead');
 const unchanged=geometry(head.children);
 const old=geometry(region(m,'hair'));
 m.setPartVisible('hair',false);
 const a=m.updateAppearance({hair:{length:.71,part:.22,fringe:.72}});
 assert.deepEqual(a.changed,['hair']);
 assert.deepEqual(unchanged,geometry(head.children));
 assert.notDeepEqual(old,geometry(region(m,'hair')));
 assert.equal(m.parts.hair[0].visible,false);
 m.setPartVisible('hair',true);
 const bottom=new T.Box3().setFromObject(m.parts.hair[0]).min.y;
 assert.ok(bottom<m.dimensions.neck);
 assert.equal(m.root.getObjectByName('IdentityHead'),head);
 assert.equal(m.bones.size,65);
 for(const hair of region(m,'hair'))assert.ok(hair.geometry.attributes.position.array.every(Number.isFinite));
 disposeAvatar(m.root);
});

test('trouser and shirt silhouette widths use actual skinned geometry; other slots retain identity',()=>{
 const m=build({settings:{textureSize:512}});
 const before=m.parts.pants[0],baseTex=before.material.normalMap;
 const original=[...m.parts.shirt,...m.parts.shoes,...m.parts.bag],tops=geometry(m.parts.shirt);
 const oldWidth=width(before,m.dimensions.leg*.36);
 let oldDisposed=0;before.geometry.addEventListener('dispose',()=>oldDisposed++);
 const knee=m.bones.get('LeftLeg');knee.rotation.x=.78;
 m.setPartVisible('pants',false);
 const result=m.updateAppearance({clothing:{pantWidthScale:1.27}});
 assert.deepEqual(result.changed,['clothing']);
 assert.equal(oldDisposed,1);
 assert.deepEqual([...m.parts.shirt,...m.parts.shoes,...m.parts.bag],original);
 const fitted=m.parts.pants[0];
 assert.notEqual(fitted,before);assert.equal(fitted.material.normalMap,baseTex);
 assert.equal(fitted.visible,false);assert.equal(knee.rotation.x,.78);
 assert.ok(width(fitted,m.dimensions.leg*.36)>oldWidth+.02);
 assert.ok(fitted.skeleton.bones.includes(knee));
 const w=fitted.geometry.attributes.skinWeight;
 for(let i=0;i<w.count;i++)assert.ok(Math.abs(w.getX(i)+w.getY(i)+w.getZ(i)+w.getW(i)-1)<1e-6);
 m.updateAppearance({clothing:{shirtWidthScale:1.21}});
 assert.equal(m.parts.pants[0],fitted);
 assert.notDeepEqual(geometry(m.parts.shirt),tops);
 assert.equal(m.inspectAppearance().clothing.pantWidthScale,1.27);
 disposeAvatar(m.root);
});
test('wardrobe type and width corrections are independent and lock-aware; clearing one field restores the baseline',()=>{
 const m=build({outfitOverrides:{top:'jacket'}});
 m.updateAppearance({clothing:{pantWidthScale:1.2},face:{eyeWidth:.265}});
 const fitted=m.parts.pants[0],head=m.root.getObjectByName('IdentityHead'),headGeometry=geometry(head.children);
 const noChange=m.updateAppearance({clothing:{bottom:'shorts'},face:{eyeWidth:.122}},{locked:['clothing','face']});
 assert.deepEqual(noChange.changed,[]);
 assert.equal(fitted,m.parts.pants[0]);assert.deepEqual(headGeometry,geometry(head.children));
 m.updateOutfit({bag:false});
 assert.equal(m.inspectAppearance().clothing.top,'hoodie');
 assert.equal(m.inspectAppearance().clothing.bag,false);
 assert.equal(m.inspectAppearance().clothing.pantWidthScale,1.2);
 assert.equal(m.parts.pants[0],fitted);
 assert.equal(m.parts.bag.length,0);
 m.updateAppearance({clothing:{pantWidthScale:null}});
 assert.equal(m.inspectAppearance().clothing.pantWidthScale,undefined);
 assert.equal(m.inspectAppearance().clothing.bag,false);
 const snapshot=m.getAppearanceOverrides();snapshot.clothing.bag=true;
 assert.equal(m.getAppearanceOverrides().clothing.bag,false);
 disposeAvatar(m.root);
});
test('palette adjustments use real colours with correct region dependencies and no hidden texture read',()=>{
 const m=build(),front=m.root.getObjectByName('Identity_Skin'),skin=front.geometry;
 const hair=geometry(region(m,'hair')),top=m.parts.shirt[0],palette=m.inspectAppearance().palette;
 const oldTorso=m.root.getObjectByName('IdentityTorso');
 const r=m.updateAppearance({palette:{eyes:'#00bbf4',shirt:'#ff2010'}});
 assert.deepEqual(r.changed,['face','clothing']);
 assert.equal(m.inspectAppearance().face.irisColor,'#00bbf4');
 assert.equal(front.parent.name,'IdentityHead');
 assert.deepEqual(front.geometry.attributes.position.array,skin.attributes.position.array);
 assert.deepEqual(geometry(region(m,'hair')),hair);
 assert.notDeepEqual(m.parts.shirt[0].geometry.attributes.color.array,top.geometry.attributes.color.array);
 assert.equal(m.root.getObjectByName('IdentityTorso'),oldTorso);
 m.updateAppearance({palette:{skin:'#9e6b57'}});
 assert.equal(oldTorso.material.color.getHexString(),'9e6b57');
 assert.equal(palette.hair,m.inspectAppearance().palette.hair);
 disposeAvatar(m.root);
});
test('no partially applied edits or arbitrary local URLs on validation failures',()=>{
 const m=build(),head=m.root.getObjectByName('Identity_Skin'),geometry=head.geometry;
 assert.throws(()=>m.updateAppearance({face:{eyeWidth:.205},clothing:{pantWidthScale:99}}),/范围/);
 assert.equal(m.getAppearanceOverrides().face,undefined);assert.equal(head.geometry,geometry);
 assert.throws(()=>m.updateAppearance({palette:{shirt:'https://outside.test/photo'}}),/范围/);
 assert.throws(()=>mergeAppearanceOverrides({},JSON.parse('{"face":{"__proto__":{}}}')),/不支持/);
 assert.throws(()=>m.updateAppearance({bones:{}}),/未知/);
 assert.throws(()=>m.updateAppearance({hair:{fringe:NaN}}),/范围/);
 disposeAvatar(m.root);
});
