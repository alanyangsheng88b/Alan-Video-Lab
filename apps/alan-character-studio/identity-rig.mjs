import {FACE_CONTROLS,JOINTS} from '../../packages/alan-character-core/catalog.mjs';
import {makeActions} from './image-avatar-builder.mjs';
import {MESH_QUALITIES,MESH_REGIONS,normalizeGenerationSettings,applyGenerationStyle} from './generation-settings.mjs';
import {applyClothSurface,disposeRegion} from './identity-weave.mjs';
import {mergeAppearanceOverrides,APPEARANCE_SCOPE} from './identity-appearance.mjs';
import {makeIdentityHead} from './identity-head.mjs';
import {makeIdentityApparel,makeIdentityHair} from './identity-apparel.mjs';

const num=(v,d,a,b)=>typeof v==='number'&&Number.isFinite(v)?Math.min(b,Math.max(a,v)):d;
const channels=FACE_CONTROLS.map(x=>x.id);
const swatches={skin:'#e9af8a',hair:'#342720',shirt:'#4ea0a7',pants:'#354f6e',shoes:'#465d7e',eyes:'#5f4030',hat:'#313035'};
const safeHex=(v,f)=>typeof v==='string'&&/^#[\da-f]{6}$/i.test(v)?v:f;
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);

// GLTF tracks bind to a named Object3D and also to its existing influence
// array/index. Reuse both while swapping a validated mesh's geometry and
// material. Only the selected region's buffers and their own resources move.
function compareRegion(current,next){
 const fresh=new Map(next.children.map(o=>[o.name,o]));
 if(fresh.size!==current.children.length)throw Error('局部调整改变了已绑定的网格列表。');
 return current.children.map(o=>{
  const q=fresh.get(o.name);
  if(!q||q.type!==o.type)throw Error('无法保持现有网格动画绑定。');
  const oldKeys=Object.keys(o.morphTargetDictionary??{}),dict=q.morphTargetDictionary??{};
  if(oldKeys.length!==Object.keys(dict).length||oldKeys.some(k=>!Object.hasOwn(dict,k)))
   throw Error('局部调整超出可安全保留的面部形变范围。');
  if(oldKeys.length)for(const [attr,values] of Object.entries(q.geometry.morphAttributes))
   q.geometry.morphAttributes[attr]=oldKeys
    .sort((a,b)=>o.morphTargetDictionary[a]-o.morphTargetDictionary[b]).map(k=>values[dict[k]]);
  return [o,q];
 });
}
function replaceRegions(T,pairs,preserveTint){
 const old=[];
 for(const [o,q] of pairs){
  old.push(new T.Mesh(o.geometry,o.material));
  if(preserveTint)q.material.color?.copy(o.material.color);
  o.geometry=q.geometry;o.material=q.material;o.userData=q.userData;
  // Three's property bindings continue pointing to the existing meshes.
  // Do not call updateMorphTargets(), which would replace these arrays.
 }
 return old;
}

export function identityDimensions(a) {
 const p=a.proportions??{},style=a.style??'cartoon';
 const stock=style==='chibi'?[.38,.26,.21,.29,.24]:style==='real'?[.177,.25,.211,.473,.30]:[.26,.27,.205,.385,.261];
 const head=num(p.headHeight,stock[0],.148,.435);
 const shoulder=num(p.shoulderWidth,stock[1],.167,.355)/2;
 const hip=num(p.hipWidth,stock[2],.13,.34)/2;
 const leg=num(p.legLength,stock[3],.245,Math.min(.573,1-head-.146));
 const arm=num(p.armLength,stock[4],.155,.34);
 const neck=1-head;
 return {head,hip,shoulder,leg,arm,neck,clav:neck-.052,depth:num(a.profile?.body?.depthScale,1,.68,1.42)};
}

function canonicalRig(T,root,d) {
 const bones=new Map(), absolute=new Map();
 function add(id,parent,x,y,z=0) {
  const b=new T.Bone();b.name=id;const at=new T.Vector3(x,y,z);const off=parent?at.clone().sub(absolute.get(parent)):at;
  b.position.copy(off);(parent?bones.get(parent):root).add(b);bones.set(id,b);absolute.set(id,at.clone());return b;
 }
 const {head,shoulder,hip,leg,arm,neck,clav}=d;
 const waist=leg+(clav-leg)*.34;
 add('Hips',null,0,leg+.015,-.006);
 add('Spine','Hips',0,waist,-.009);
 add('Spine1','Spine',0,waist+(clav-waist)*.5,-.005);
 add('Spine2','Spine1',0,clav-.012,0);
 add('Neck','Spine2',0,neck-.018,0);
 add('Head','Neck',0,neck+head*.50,.008);
 add('HeadTop_End','Head',0,1,.008);
 for(const [s,side] of [[1,'Left'],[-1,'Right']]){
  const j=(n,p,x,y,z=0)=>add(side+n,p,s*x,y,z);
  const k=leg*.50, ankle=Math.min(.081,Math.max(.042,hip*.7));
  j('UpLeg','Hips',hip*.59,leg,-.008);
  j('Leg',side+'UpLeg',hip*.63,k,.005);
  j('Foot',side+'Leg',hip*.69,ankle,-.009);
  j('ToeBase',side+'Foot',hip*.70,ankle*.30,hip*.81);
  j('Toe_End',side+'ToeBase',hip*.70,ankle*.25,hip*1.43);
  j('Shoulder','Spine2',shoulder*.55,clav,.002);
  j('Arm',side+'Shoulder',shoulder,clav,0);
  const elbow=shoulder+arm*.49,wrist=shoulder+arm*.88;
  j('ForeArm',side+'Arm',elbow,clav-.007,.008);
  j('Hand',side+'ForeArm',wrist,clav-.009,.009);
  const hand=Math.min(.084,Math.max(.047,.46*shoulder));
  const fingers={
   Index:[.48,.89,-.30],Middle:[.5,1.02,-.02],Ring:[.45,.90,.25],Pinky:[.35,.68,.48],Thumb:[.11,.56,-.55]};
  for(const [name,[start,reaching,z]] of Object.entries(fingers)){
   const thumb=name==='Thumb';
   for(let i=1;i<=4;i++){
    const u=(i-1)/3, x=wrist+hand*(start+(reaching-start)*u);
    const y=clav-.010+(thumb?-.34*hand*u:0);
    j('Hand'+name+i,i===1?side+'Hand':side+'Hand'+name+(i-1),x,y,.009+hand*(z-(thumb?.32*u:0)));
   }
  }
 }
 if(bones.size!==65||!JOINTS.every(k=>bones.has(k)))throw Error('角色骨骼清单不一致。');
 root.updateMatrixWorld(true);
 const skeleton=new T.Skeleton(JOINTS.map(k=>bones.get(k)));
 return {bones,absolute,skeleton};
}
function tube(T,points,radii,segments=18,dims=[1,1]){
 const pos=[],idx=[],uv=[];
 for(let row=0;row<points.length;row++){
  const p=points[row];
  const axis=points[Math.min(points.length-1,row+1)].clone().sub(points[Math.max(0,row-1)]).normalize();
  const ref=Math.abs(axis.z)<.95?new T.Vector3(0,0,1):new T.Vector3(0,1,0);
  const tangent=axis.clone().cross(ref).normalize(),bi=tangent.clone().cross(axis).normalize();
  for(let i=0;i<=segments;i++){
   const a=i/segments*Math.PI*2;
   const q=p.clone().addScaledVector(tangent,Math.cos(a)*radii[row]*dims[0]).addScaledVector(bi,Math.sin(a)*radii[row]*dims[1]);
   pos.push(...q.toArray());uv.push(i/segments,row/(points.length-1));
   if(row&&i){const j=row*(segments+1)+i, prev=j-segments-1;idx.push(prev-1,prev,j,prev-1,j,j-1)}
  }
 }
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();return g;
}
function addSkin(T,root,rig,d,palette,quality,articulated){
 const div={low:10,medium:16,high:24,ultra:34}[quality],pieces=[];
 const m=new T.MeshStandardMaterial({color:palette.skin,roughness:.67,side:T.DoubleSide});m.name='IdentitySkin';
 const index=id=>JOINTS.indexOf(id);
 function bind(g,name,weights,group){
  const p=g.attributes.position;const joint=[],weight=[];
  for(let i=0;i<p.count;i++){
   const inf=weights(new T.Vector3(p.getX(i),p.getY(i),p.getZ(i))).filter(x=>x[1]>0).slice(0,4);
   const sum=inf.reduce((acc,x)=>acc+x[1],0);
   for(let j=0;j<4;j++){joint.push(inf[j]?index(inf[j][0]):0);weight.push(inf[j]?inf[j][1]/sum:0)}
  }
  g.setAttribute('skinIndex',new T.Uint16BufferAttribute(joint,4));
  g.setAttribute('skinWeight',new T.Float32BufferAttribute(weight,4));
  const mesh=new T.SkinnedMesh(g,m);mesh.name=name;mesh.userData.bodyPart=group;root.add(mesh);mesh.bind(rig.skeleton);mesh.frustumCulled=false;pieces.push(mesh);
 }
 const P=k=>rig.absolute.get(k).clone();
 const t=(x,a,b)=>num((x-a)/(b-a),0,0,1);
 const yz=(y,z=0)=>new T.Vector3(0,y,z);
 const torso=[yz(d.leg-.021),yz(d.leg+.017),P('Spine'),P('Spine1'),P('Spine2'),P('Neck'),yz(d.neck+.040)];
 bind(tube(T,torso,[.38*d.hip,.83*d.hip,.7*d.shoulder,.81*d.shoulder,.84*d.shoulder,.36*d.shoulder,.42*d.shoulder],div,[1,.61*d.depth]),
    'IdentityTorso',q=>{const r=t(q.y,d.leg,d.neck),up=t(q.y,d.clav-.05,d.neck);return [['Hips',1-r],['Spine1',r*(1-up)],['Neck',r*up]]},'skin');
 for(const side of ['Left','Right']){
  const s=side==='Left'?1:-1, A=P(side+'Arm'), E=P(side+'ForeArm'), W=P(side+'Hand');
  const L=P(side+'UpLeg'), K=P(side+'Leg'), F=P(side+'Foot');
  const f=(q)=>t(s*q.x,s*A.x,s*W.x);
  const lower=q=>t(q.y,F.y,L.y),key=d.shoulder, h=d.hip;
  // Narrow support rings wrap each side of the elbow. Their positions and
  // weights come from the rest joint, not from the current animation pose.
  const ax=A.clone().add(new T.Vector3(-s*.013,0,0));
  const arms=articulated?[ax,A,A.clone().lerp(E,.43),A.clone().lerp(E,.78),A.clone().lerp(E,.914),E,
   E.clone().lerp(W,.106),E.clone().lerp(W,.29),E.clone().lerp(W,.655),W]:
   [ax,A,A.clone().lerp(E,.83),E,E.clone().lerp(W,.27),W];
  const ar=articulated?[.13,.21,.207,.182,.174,.174,.164,.165,.142,.117]:[.13,.21,.18,.16,.155,.117];
  bind(tube(T,arms,ar.map(x=>x*key),div,[1,.91]),side+'ArmSkin',q=>{
    const a=f(q), blend=t(a,.31,.73);return [[side+'Arm',1-blend],[side+'ForeArm',blend]];
   },'skin');
  const legs=articulated?[L,L.clone().lerp(K,.41),L.clone().lerp(K,.68),K.clone().lerp(L,.157),
   K.clone().lerp(L,.061),K,K.clone().lerp(F,.097),K.clone().lerp(F,.2),K.clone().lerp(F,.42),K.clone().lerp(F,.78),F]:
   [L,L.clone().lerp(K,.63),K.clone().lerp(L,.12),K,K.clone().lerp(F,.15),K.clone().lerp(F,.54),F];
  const lr=articulated?[.48,.485,.461,.432,.43,.434,.412,.396,.406,.311,.24]:[.48,.47,.44,.42,.395,.4,.24];
  bind(tube(T,legs,lr.map(x=>x*h),div,[1,.91]),side+'LegSkin',q=>{
    const a=lower(q),center=articulated?lower(K):.505,blend=t(a,center-.155,center+.155);return [[side+'UpLeg',blend],[side+'Leg',1-blend]];
   },'skin');
  const sole=new T.SphereGeometry(1,div,Math.max(8,Math.floor(div*.6)));sole.scale(.34*h,F.y*.58,.65*h);sole.translate(F.x,F.y*.64,.30*h);
  bind(sole,side+'FootSkin',()=>[[side+'Foot',1]],'skin');
  const hsize=Math.min(.084,Math.max(.047,.46*key)), palm=new T.SphereGeometry(1,div,Math.max(8,Math.floor(div*.6)));
  palm.scale(hsize*.33,hsize*.13,hsize*.43);palm.translate(W.x+s*hsize*.225,W.y,W.z);
  bind(palm,side+'Palm',()=>[[side+'Hand',1]],'skin');
  for(const digit of ['Index','Middle','Ring','Pinky','Thumb']){
   const ks=[1,2,3,4].map(i=>side+'Hand'+digit+i),ps=ks.map(P),len=hsize*(digit==='Thumb'?.122:.105);
   const curve=[ps[0].clone().lerp(W,.13),...ps,ps[3].clone().lerp(ps[2],-.12)];
   bind(tube(T,curve,[len*.78,len,len*.96,len*.82,len*.64,.0004],Math.max(7,Math.floor(div*.63)),[1,.88]),side+digit+'Skin',q=>{
    const z=t(s*q.x,s*ps[0].x,s*ps[3].x)*2.999;let a=Math.floor(z);const b=z-a;
    return [[ks[a],1-b],[ks[Math.min(3,a+1)],b]];
   },'skin');
  }
 }
 return pieces;
}

function triangles(nodes){
 let total=0;
 for(const node of nodes)node.traverse(o=>{if(o.isMesh)total+=(o.geometry.index?.count??o.geometry.attributes.position.count)/3});
 return total;
}

export function buildIdentityAvatar(T,input,{quality='medium',outfitOverrides,settings}={}) {
 if(!input?.profile)throw Error('缺少独立角色分析数据。');
 const request=normalizeGenerationSettings(settings,quality);
 const analysis=applyGenerationStyle(input,request);
 const d=identityDimensions(analysis);
 const palette=Object.fromEntries(Object.entries(swatches).map(([k,v])=>[k,safeHex(analysis.palette?.[k],v)]));
 const p=analysis.profile;
 const base={...p,style:analysis.style,palette,proportions:analysis.proportions,features:analysis.features};
 // Existing preset callers supply top, bottom and/or bag. These become
 // reversible edits over the measured source, not new source measurements.
 let appearance=mergeAppearanceOverrides({},outfitOverrides?{clothing:outfitOverrides}:{});
 const outfitState={...appearance.clothing};
 function effective(overrides) {
  const face={...base.face,...overrides.face};
  if(overrides.palette?.eyes&&!overrides.face?.irisColor)face.irisColor=overrides.palette.eyes;
  const clothing={...base.clothing,...overrides.clothing};
  if(overrides.palette?.shirt&&clothing.garmentColors?.torso)
   clothing.garmentColors={...clothing.garmentColors,torso:overrides.palette.shirt};
  if(overrides.clothing?.top&&clothing.top!==base.clothing?.top){
   // An intentional category correction must not carry another garment's
   // inferred sleeve lengths or hood/rim configuration into the new cut.
   for(const prop of ['sleeveBySide','torsoWidthProfile','garmentColors','hoodHeightScale','hoodDepthScale'])
    if(!Object.hasOwn(overrides.clothing,prop))delete clothing[prop];
  }
  return {...base,face,hair:{...base.hair,...overrides.hair},clothing,palette:{...base.palette,...overrides.palette}};
 }
 let profile=effective(appearance);
 const root=new T.Group();root.name='AlanIndependentIdentity';
 root.userData.identity={schema:1,provider:'identity-cpu-mesh',source:'fresh-parametric-topology',axes:'Y-up, Z-front, normalized meters',quality,
   hiddenGeometry:'estimated',photoTexture:false,clothPhysics:false};
 const rig=canonicalRig(T,root,d), {bones,skeleton,absolute}=rig;
 const lod={...request.lod};
 const articulation=['animation','detail'].includes(request.mode);
 const regions={
  body:tier=>addSkin(T,root,rig,d,palette,tier,articulation),
  face:tier=>[makeIdentityHead(T,profile,{quality:tier})],
  hair:tier=>[makeIdentityHair(T,profile,{quality:tier,seed:request.seed})],
  apparel:tier=>[makeIdentityApparel(T,profile,{quality:tier,bones,skeleton})]
 };
 const meshes={},counts={},budgetReductions=[];
 function build(region){
  if(meshes[region])disposeRegion(meshes[region]);
  meshes[region]=regions[region](lod[region]);
  counts[region]=triangles(meshes[region]);
 }
 for(const region of MESH_REGIONS)build(region);
 const total=()=>MESH_REGIONS.reduce((count,k)=>count+counts[k],0);
 // Reduce the most expensive auto regions until under budget. Protect the
 // visible face, and never silently change an explicitly selected part tier.
 while(request.maxTriangles&&total()>request.maxTriangles){
  const rank=k=>counts[k]*({body:1.5,apparel:1,hair:1.2,face:.34}[k]);
  const [region]=MESH_REGIONS.filter(k=>lod[k]!=='low'&&request[k+'Quality']==='auto').sort((a,b)=>rank(b)-rank(a));
  if(!region)break;
  lod[region]=MESH_QUALITIES[MESH_QUALITIES.indexOf(lod[region])-1];
  budgetReductions.push(region);build(region);
 }
 const applied=Object.freeze({...request,lod:Object.freeze(lod),budgetReductions:Object.freeze(budgetReductions),
  budgetMet:!request.maxTriangles||total()<=request.maxTriangles,generatedTriangles:total()});
 if(settings)root.userData.identity.generation=applied;
 const exposed=meshes.body;
 const neckJoint=bones.get('Head');
 const [head]=meshes.face;head.name='IdentityHead';head.scale.setScalar(d.head);
 const [hair]=meshes.hair;hair.scale.setScalar(d.head);hair.name='IdentityHair';
 neckJoint.add(head,hair);
 const [apparel]=meshes.apparel;
 applyClothSurface(T,apparel,applied);
 apparel.name='IdentityApparel';root.add(apparel);
 root.updateMatrixWorld(true);
 for(const skin of exposed){skin.normalizeSkinWeights();skin.bindMode=T.AttachedBindMode}
 const parts=Object.fromEntries(['skin','hair','hat','shirt','pants','shoes','leftShoe','rightShoe','bag','eyes'].map(k=>[k,[]]));
 parts.skin.push(...exposed);parts.hair.push(hair);
 const active=new Set(), controls=[];
 const used=new Set();
 root.traverse(o=>{
  if(!o.isMesh)return;
  let suffix=1;const name=o.name||'Part';while(used.has(o.name)||!o.name)o.name=name+'_'+(++suffix);used.add(o.name);
  const slot=o.userData.slot;
  if(Object.hasOwn(parts,slot)&&slot!=='hair')parts[slot].push(o);
  if(!o.morphTargetDictionary)return;
  controls.push(o);
  for(const [name,i] of Object.entries(o.morphTargetDictionary)){
   const b=o.geometry.morphAttributes.position?.[i],base=o.geometry.attributes.position;
   if(!b)continue;
   for(let k=0;k<b.count;k++){
    const j=o.geometry.morphTargetsRelative?0:1;
    if(Math.abs(b.getX(k)-j*base.getX(k))+Math.abs(b.getY(k)-j*base.getY(k))+Math.abs(b.getZ(k)-j*base.getZ(k))>1e-7){active.add(name);break}
   }
  }
 });
 parts.shoes.push(...parts.leftShoe,...parts.rightShoe);
 const reportChannels=channels.filter(k=>active.has(k));
 if(!reportChannels.includes('jawOpen')||!reportChannels.includes('eyeBlinkLeft'))throw Error('新网格没有可用的下颌或眼睑形变。');
 const actions=makeActions(T,root,bones);
 // Existing demonstration timing reused; these are new clips evaluated for this skeleton.
 const faceTracks=[];
 for(const o of controls){
   for(const [n,x] of Object.entries({jawOpen:.56,mouthPucker:.36,mouthFunnel:.38,mouthClose:.4})){
    const i=o.morphTargetDictionary[n];if(i===undefined)continue;
    const values=n==='jawOpen'?[.05,.56,.09,.39,.23,.48,.02]:
     n==='mouthPucker'?[.12,.05,.06,.12,.36,.02,.05]:
     n==='mouthFunnel'?[.09,.18,.05,.05,.38,.05,.00]:[.08,0,.34,.08,.04,0,.4];
    faceTracks.push(new T.NumberKeyframeTrack(o.name+'.morphTargetInfluences['+n+']',[0,.20,.37,.60,.85,1.12,1.44],values.map(v=>Math.min(x,v))));
   }
 }
 if(faceTracks.length)actions.push(new T.AnimationClip('viseme-demo',1.44,faceTracks));
 const stats={bones:bones.size,morphs:reportChannels.length,triangles:0,vertices:0,actions:actions.length};
 const recount=()=>{stats.triangles=0;stats.vertices=0;root.traverseVisible(o=>{if(o.isMesh){stats.triangles+=Math.floor((o.geometry.index?.count??o.geometry.attributes.position.count)/3);stats.vertices+=o.geometry.attributes.position.count;}})};
 const outfitVisible={};
 const getAppearanceOverrides=()=>structuredClone(appearance);
 const inspectAppearance=()=>structuredClone({face:profile.face,hair:profile.hair,clothing:profile.clothing,palette:profile.palette});
 function setPartVisible(name,on){
  if(name==='skin'||name==='eyes'||!parts[name])throw RangeError('该部件不能隐藏。');
  for(const o of parts[name])o.visible=!!on;
  if(Object.hasOwn(APPEARANCE_SCOPE,name))outfitVisible[name]=!!on;
  if(name==='shoes')outfitVisible.leftShoe=outfitVisible.rightShoe=!!on;
  recount();
 }
 function setPartColor(name,v){
  if(!safeHex(v,null)||!parts[name])return;
  const materials=new Set();
  for(const o of parts[name])o.traverse(m=>{if(m.isMesh)for(const q of Array.isArray(m.material)?m.material:[m.material])if(q?.color)materials.add(q)});
  const c=new T.Color(v), ref=new T.Color(safeHex(name==='bag'?(profile.clothing?.bagColor??'#dd7322'):name==='shirt'?(profile.clothing?.garmentColors?.torso??profile.palette.shirt):profile.palette[name],v));
  for(const m of materials){
   if(!m.vertexColors)m.color.copy(c);
   else m.color.setRGB(...['r','g','b'].map(k=>Math.min(2.8,c[k]/Math.max(.018,ref[k]))));
  }
 }
 function setExpression(weights={}){
  for(const o of controls)for(const [name,i] of Object.entries(o.morphTargetDictionary))
    o.morphTargetInfluences[i]=num(weights[name],0,0,1);
 }
 function updateAppearance(patch,options) {
  const overrides=mergeAppearanceOverrides(appearance,patch,options), next=effective(overrides);
  const changes=[];
  const faceChanged=!same(next.face,profile.face)||next.palette.skin!==profile.palette.skin;
  const hairChanged=!same(next.hair,profile.hair)||next.palette.hair!==profile.palette.hair;
  const garmentSlots=Object.keys(APPEARANCE_SCOPE).filter(slot=>{
   const colorKey=slot==='leftShoe'||slot==='rightShoe'?'shoes':slot;
   return next.palette[colorKey]!==profile.palette[colorKey]||
    APPEARANCE_SCOPE[slot].some(k=>!same(next.clothing[k],profile.clothing[k]));
  });
  const candidates=[],retired=[];
  let headSwap,hairSwap,garments;
  try{
   if(faceChanged){
    const candidate=makeIdentityHead(T,{...next,palette:{...next.palette,hair:base.palette.hair}},{quality:lod.face});
    candidates.push(candidate);headSwap=compareRegion(head,candidate);
   }
   if(hairChanged){
    // An isolated haircut stays calibrated against the original cranium.
    // Face edits never secretly shift another still-locked mesh or region.
    const candidate=makeIdentityHair(T,{...next,face:base.face},{quality:lod.hair,seed:request.seed});
    candidates.push(candidate);hairSwap=compareRegion(hair,candidate);
   }
   if(garmentSlots.length){
    garments=makeIdentityApparel(T,next,{quality:lod.apparel,bones,skeleton,slots:new Set(garmentSlots)});
    // Reuse the same per-model fabric map. It is local procedural data,
    // not a new payload or GPU texture allocation for every refresh.
    const sharedMap=apparel.children.find(o=>o.material.normalMap)?.material.normalMap;
    candidates.push(garments);applyClothSurface(T,garments,applied,sharedMap);
   }
  }catch(error){disposeRegion(candidates,{preserve:root});throw error}
  if(headSwap){retired.push(...replaceRegions(T,headSwap,next.palette.skin===profile.palette.skin));changes.push('face')}
  if(hairSwap){retired.push(...replaceRegions(T,hairSwap,next.palette.hair===profile.palette.hair));changes.push('hair')}
  if(faceChanged&&next.palette.skin!==profile.palette.skin)exposed[0].material.color.set(next.palette.skin);
  if(garments){
   const visibility=Object.fromEntries(garmentSlots.map(key=>[key,outfitVisible[key]??parts[key].every(o=>o.visible)]));
   const tint=Object.fromEntries(garmentSlots.map(key=>[key,parts[key][0]?.material.color.clone()]));
   for(const key of garmentSlots){
    for(const old of parts[key]){old.removeFromParent();retired.push(old)}
    parts[key].length=0;
   }
   // Groups currently have no transforms; preserve local offsets. New
   // garments were weighted from inverse rest matrices, not today's pose.
   for(const o of [...garments.children]){
    const k=o.userData.slot;
    o.visible=visibility[k];parts[k].push(o);apparel.add(o);
    const colorKey=k==='leftShoe'||k==='rightShoe'?'shoes':k;
    if(tint[k]&&profile.palette[colorKey]===next.palette[colorKey]&&
       (k!=='bag'||profile.clothing.bagColor===next.clothing.bagColor))o.material.color.copy(tint[k]);
   }
   parts.shoes.splice(0,parts.shoes.length,...parts.leftShoe,...parts.rightShoe);
   Object.assign(apparel.userData,garments.userData);
   changes.push('clothing');
  }
  disposeRegion(retired,{preserve:root});
  profile=next;appearance=overrides;
  for(const k of Object.keys(outfitState))delete outfitState[k];Object.assign(outfitState,appearance.clothing);
  if(changes.length){root.updateMatrixWorld(true);recount()}
  return {changed:changes,overrides:getAppearanceOverrides()};
 }
 function updateOutfit(next={}){
  const patch={top:null,bottom:null,bag:null,...next};
  return updateAppearance({clothing:patch});
 }
 recount();
 return {root,bones,absolute,dimensions:d,actions,parts,stats,channels:reportChannels,settings:applied,
  get fittedFace(){return structuredClone(profile.face)},
  outfitOverrides:outfitState,updateOutfit,updateAppearance,getAppearanceOverrides,inspectAppearance,setPartVisible,setPartColor,setExpression};
}
