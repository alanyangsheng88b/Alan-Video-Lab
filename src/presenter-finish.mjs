import {FrontSide} from 'three';

// The approved 1 m rest mesh has a single atlas for skin, hair, cap and
// clothing. Read the *unposed* attribute, not world position: the finish must
// follow the skinned surface during a turn, a hand raise and face morphs.
// Only the known atlas + matching Alan lids use the WebGL material patch.
// GLTFLoader carries node/mesh extras on the mesh or, for a mesh split
// into primitives, on the immediate parent. Do not infer rig version from
// vertex count, filename, texture or declared ARKit channel count.
const markedV9=mesh=>mesh?.userData?.alanReconstruction===9||mesh?.parent?.userData?.alanReconstruction===9;
export function isReconstructedAlan(mesh){
 return !!(markedV9(mesh)&&mesh.isSkinnedMesh&&mesh.material?.map&&mesh.material.name==='tripo_mat_af9a3f0f');
}
// The atlas is shared with historical rigs. Never key a new material by
// filename, tier, triangle count or just an unverified revision on a prop.
const marked=(mesh,key,n)=>mesh?.userData?.[key]===n||mesh?.parent?.userData?.[key]===n;
export const isSculpt113=mesh=>isReconstructedAlan(mesh)&&marked(mesh,'alanFacialRevision',10)&&
 marked(mesh,'alanCharacterRevision',11)&&marked(mesh,'alanSculptRevision',113);
const varying='varying vec3 vAlanRest;\n';
// The lip atlas can bleed dark pixels across UV-island boundaries under
// minification, leaving black flecks outside the corners. Locate the contact
// curve from coincident upper/lower vertices which physically part on "aa".
// This is a material mask in REST space, not painted mouth movement. Tongue,
// teeth, opening, cheek motion and the silhouette come from mesh geometry.
const lipFrames=new WeakMap();
function lipFrame(mesh){
 const geometry=mesh.geometry,slot=mesh.morphTargetDictionary?.viseme_aa;
 const p=geometry.attributes.position,d=geometry.morphAttributes?.position?.[slot];
 if(!d||(p.count!==12071&&!isReconstructedAlan(mesh))||d.count!==p.count||!geometry.morphTargetsRelative||
    !Object.hasOwn(mesh.morphTargetDictionary??{},'mouthFunnel'))return null;
 if(lipFrames.has(geometry))return lipFrames.get(geometry);
 const points=new Map(),seam=[],v9=isReconstructedAlan(mesh);
 for(let i=0;i<p.count;i++){
  const dy=d.getY(i);
  if(!v9&&Math.abs(dy)<1e-6)continue;
  // Refined lip loops can leave the upper partner stationary during "aa".
  // Retain such pairs only in the calibrated mouth volume, not the whole rig.
  if(v9&&(Math.abs(p.getX(i))>.09||p.getY(i)<.61||p.getY(i)>.76||p.getZ(i)<.01))continue;
  const x=p.getX(i),y=p.getY(i),z=p.getZ(i),key=x+':'+y+':'+z;
  if(!points.has(key)){points.set(key,dy);continue}
  const previous=points.get(key);
  if(previous!==null&&Math.abs(previous-dy)>.0005){
   seam.push({x,y,z});points.set(key,null);
  }
 }
 seam.sort((a,b)=>a.x-b.x);
 let frame=null;
 if(seam.length>=12){
  const a=seam[0],b=seam.at(-1),center=(a.x+b.x)/2,r=(b.x-a.x)/2;
  const apex=seam.reduce((m,v)=>Math.abs(v.x-center)<Math.abs(m.x-center)?v:m);
  if(r>.01&&r<.06&&seam.every(v=>Math.hypot(v.y-apex.y,v.z-apex.z)<r*.5)){
   frame={center:[center,apex.y,apex.z,r],curve:[(b.y-a.y)/(2*r),((a.y+b.y)/2-apex.y)/r]};
  }
 }
 lipFrames.set(geometry,frame);
 return frame;
}
const lipUniforms=`
 uniform vec4 alanLipCenter;
 uniform vec2 alanLipCurve;
`;
const lipFinish=`
 vec3 alc = (vAlanRest-alanLipCenter.xyz)/alanLipCenter.w;
 float alcX = abs(alc.x);
 float alcY = alc.y-alc.x*(alanLipCurve.x+alc.x*alanLipCurve.y);
 float alcD = abs(alcY);
 float alcGate = (1.0-smoothstep(1.19,1.64,alcX))
               * (1.0-smoothstep(.43,.66,alcD))
               * smoothstep(-.75,-.35,alc.z);
 if(alcGate>0.0){
  // Preserve texture grain outside the seam. Keep the soft lip roll separate
  // from the occluded contact line so it still reads at thumbnail size.
  vec3 cheek = mix(vec3(.84,.56,.33),diffuseColor.rgb,
                   .22*smoothstep(.49,.82,diffuseColor.r));
  #ifdef ALAN_SCULPT_113
   // Do not repaint the entire rectangular UV chart. Keep its good texels
   // except on the lip roll itself or where the dark pad bleeds in.
   float damage = 1.-smoothstep(.32,.73,diffuseColor.r);
   float bank = 1.-smoothstep(.08,.34,alcD);
   cheek = mix(diffuseColor.rgb,cheek,max(bank,damage));
  #endif
  float taper = 1.0-smoothstep(.57,1.08,alcX);
  float roll = (1.0-smoothstep(.024,.155,alcD))*taper;
  vec3 tint = mix(vec3(.74,.345,.235),vec3(.63,.27,.18),smoothstep(-.04,.04,alcY));
  vec3 pad = mix(cheek,tint,roll);
  float seal = (1.0-smoothstep(.010,.052,alcD))*(1.0-smoothstep(.82,1.08,alcX));
  pad = mix(pad,vec3(.048,.013,.012),seal);
  diffuseColor.rgb = mix(diffuseColor.rgb,pad,alcGate);
 }
`;
const surface=`
 vec3 ap = vec3(abs(vAlanRest.x), vAlanRest.yz);
 // Restrict the skin gate to the face/neck, bare shoulders-to-fingers and
 // shins. A bright logo on the black shirt is not skin.
 float alanFace = smoothstep(.61,.65,ap.y);
 float alanBody = max(smoothstep(.535,.582,ap.y), max(smoothstep(.16,.22,ap.x),
                     1.0-smoothstep(.20,.24,ap.y)));
 float alanSkin = alanBody * smoothstep(.17,.49,diffuseColor.r)
                            * smoothstep(.025,.16,diffuseColor.r-diffuseColor.b);
 #ifdef ALAN_LID
  alanSkin = 1.0;
  #ifndef ALAN_RECONSTRUCTED
   diffuseColor.rgb *= vec3(.91,.935,.90);
  #endif
 #endif
 // Moderate the warm cast in very dark texels without desaturating the
 // chest signature, khaki shorts or leather. Separate cap and hair gloss.
 float dark = 1.0-smoothstep(.026,.075,max(diffuseColor.r,diffuseColor.g));
 float cap = smoothstep(.78,.84,ap.y);
 float hair = alanFace * (1.0-cap) * dark;
 float grey = dot(diffuseColor.rgb,vec3(.24,.66,.10));
 diffuseColor.rgb = mix(diffuseColor.rgb,grey*vec3(.83,.90,1.07),dark*.83);
 float fabric = dark * (1.0-hair);
 roughnessFactor = mix(roughnessFactor,mix(.78,.62,cap),fabric);
 roughnessFactor = mix(roughnessFactor,.46,hair);
 roughnessFactor = mix(roughnessFactor,.57,alanSkin);
 // Soft local occlusion below the brim and chin, plus a little natural
 // warmth on each cheek. The lids and their neighbours share the same ramp.
 float front = smoothstep(.004,.077,ap.z);
 float brim = front * smoothstep(.747,.842,ap.y);
 float chin = smoothstep(.601,.633,ap.y)*(1.0-smoothstep(.633,.677,ap.y));
 #ifdef ALAN_SCULPT_113
  // A single, soft capillary response. The old atlas, studio and portrait
  // layers independently tinted the same two disks under each eye.
  vec2 malar = (ap.xy-vec2(.078,.716))/vec2(.044,.029);
  float blush = front * exp2(-1.5*dot(malar,malar));
  vec3 tone = vec3(1.083,.737,.695)*(1.-.32*brim-.19*chin);
  tone *= mix(vec3(1.),vec3(1.012,.988,.986),blush);
  roughnessFactor = mix(roughnessFactor,.607,alanSkin*alanFace);
 #else
 vec2 cheek = (ap.xy-vec2(.076,.711))/vec2(.046,.031);
 float blush = front * max(0.0,1.0-dot(cheek,cheek));
 #ifdef ALAN_RECONSTRUCTED
  // Share the same material response on the reconstructed cheeks and lids.
  // Preserve a little ambient cavity shading without double-darkening the
  // moving geometric shadow. Do not tint white sclerae or tooth materials.
  vec3 tone = vec3(.82,.635,.575)*(1.0-.32*brim-.26*chin);
 #else
  vec3 tone = vec3(.72,.51,.415)*(1.0-.51*brim-.34*chin);
 #endif
 tone *= vec3(1.0,1.0-.12*blush,1.0-.075*blush);
 #endif
 diffuseColor.rgb *= mix(vec3(1.0),tone,alanSkin);
`;
// Bounded single-scatter approximation. Borrow the scene's directional
// irradiance around the terminator. No emissive atlas, additional texture,
// per-frame CPU work or screen-space light that would move off the body.
const scatter=`
 float edge = 1.0-clamp(dot(normal,normalize(vViewPosition)),0.0,1.0);
 vec3 wrap = vec3(0.0);
 #if NUM_DIR_LIGHTS > 0
  for(int i=0;i<NUM_DIR_LIGHTS;i++){
   float nl = dot(normal,directionalLights[i].direction);
   #ifdef ALAN_SCULPT_113
    // A rounded diffuse terminator under the finite key. Its residual is
    // zero at |N·L| = 1. This is a wrap approximation, not volume SSS.
    wrap += directionalLights[i].color * max(0.,.5*(sqrt(nl*nl+.1664)-abs(nl))-.04);
   #else
   wrap += directionalLights[i].color * max(0.0,(nl+.34)/1.34-max(nl,0.0));
   #endif
  }
 #endif
 #ifdef ALAN_SCULPT_113
  reflectedLight.directDiffuse += alanSkin * diffuseColor.rgb * wrap * vec3(.304,.217,.174);
 #else
  reflectedLight.directDiffuse += alanSkin * diffuseColor.rgb * wrap * vec3(.145,.055,.027);
 #endif
 // Velvet-like grazing return from the lit cloth, not a constant rim light.
 reflectedLight.indirectSpecular += fabric * edge*edge * reflectedLight.indirectDiffuse * 1.25;
`;
function finishAtlas(material,lid,lips=null,v9=false,sculpt=false){
 material.roughness=lid?.57:.83;
 material.metalness=0;
 material.emissive.set(0);
 material.emissiveMap=null;
 const key=lid?'alan-lid-1':lips?'alan-atlas-lips-2':'alan-atlas-1';
 material.customProgramCacheKey=()=>sculpt?key+'-v113':v9?key+'-v9':key;
 material.onBeforeCompile=shader=>{
  shader.vertexShader=varying+shader.vertexShader.replace('#include <begin_vertex>',
   '#include <begin_vertex>\n vAlanRest = position;');
  if(lips){
   shader.uniforms.alanLipCenter={value:lips.center};
   shader.uniforms.alanLipCurve={value:lips.curve};
  }
  shader.fragmentShader=(sculpt?'#define ALAN_SCULPT_113\n':'')+varying+(lips?lipUniforms:'')+(lid?'#define ALAN_LID\n':'')+
   (v9?'#define ALAN_RECONSTRUCTED\n':'')+shader.fragmentShader
   .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\n'+(lips?lipFinish:'')+surface)
   .replace('#include <aomap_fragment>','#include <aomap_fragment>\n'+scatter);
 };
}

// The verified PUBLIC contour study preserves the original atlas and seven
// lip fields but the Hi/Ultra passes change the vertex count. A generic
// imported-material fallback would add the texture as emission, making
// matched A/B geometry comparisons misleading. This grants the legacy finish
// only; it does not qualify the study for private facial or shader controls.
function legacyContourAtlas(mesh){
 const tag=mesh.userData?.alanContourRevision===11?mesh.userData:mesh.parent?.userData;
 if(tag?.alanContourRevision!==11||!['high','ultra'].includes(tag.alanLod))return false;
 const g=mesh.geometry,n=g?.attributes?.position?.count,targets=g?.morphAttributes?.position;
 if(!(n>9796&&n<65535&&mesh.skeleton?.bones.length===65&&g.morphTargetsRelative&&targets?.length===7))return false;
 return ['normal','uv','skinIndex','skinWeight'].every(k=>g.attributes[k]?.count===n)&&
  ['viseme_aa','viseme_ee','viseme_oh','viseme_ou','viseme_mbp','viseme_fv','mouthSmile']
   .every((k,i)=>mesh.morphTargetDictionary?.[k]===i&&targets[i]?.count===n);
}

export function presenterFinish(source,mesh){
 const m=source.clone();
 if(!m.isMeshStandardMaterial)return m;
 // Keep the authored brass response and the low-sheen raised crown seams.
 if(mesh?.userData?.alanCapDetail===113&&/^Alan_Cap(Brass|Stitch)$/.test(m.name))return m;
 // The authored hat-off locks and brow fibres already carry their physical
 // response; the generic imported-mesh fallback would add self illumination.
 if(mesh.isSkinnedMesh&&mesh.userData?.alanSculptRevision===113&&m.name==='Alan_V113_CocoaGroom')return m;
 if(m.map&&mesh.isSkinnedMesh&&m.name==='tripo_mat_af9a3f0f'&&
    ([9796,12071].includes(mesh.geometry?.attributes?.position?.count)||isReconstructedAlan(mesh)||legacyContourAtlas(mesh))){
  finishAtlas(m,false,lipFrame(mesh),isReconstructedAlan(mesh),isSculpt113(mesh));
 }else if(!m.map&&m.name==='Alan_V7_SoftLid'&&/^Alan_Lid(Upper|Lower)_[LR]$/.test(mesh.name)){
  finishAtlas(m,true,null,markedV9(mesh),markedV9(mesh)&&marked(mesh,'alanSculptRevision',113));
 }else if(!m.map&&/^Alan_V7_/.test(m.name)){
  // Respect the wet iris, dark limbal ring and the authored catchlight
  // emissive factor. A global .65 roughness floor erases those differences.
  if(!markedV9(mesh)){
   if(m.name==='Alan_V7_EyeIvory')m.color.multiplyScalar(.75);
   if(m.name==='Alan_V7_IrisChestnut')m.roughness=.27;
  }
 }else if(!m.map&&/^Alan_(OralInterior|UpperTeeth_Mat|LowerTeeth_Mat|Tongue_Mat)$/.test(m.name)){
  m.roughness=m.name==='Alan_Tongue_Mat'?.47:m.roughness;
  // On a partly covered MSAA pixel a near-tangent cavity triangle can
  // win depth outside the actual lip opening. Bias only this inner shell,
  // not the lip mesh, teeth or tongue. Keep depth testing/writing intact.
  if(m.name==='Alan_OralInterior'&&mesh.isSkinnedMesh&&markedV9(mesh)){
   m.polygonOffset=true;m.polygonOffsetFactor=.4;m.polygonOffsetUnits=1;
   // On V11 the lining is wound towards the mouth cavity. Rasterising
   // its reverse can expose isolated dark MSAA samples through the lip.
   // Keep the real front, its occlusion and the original GLB untouched.
   if([mesh.userData,mesh.parent?.userData].some(meta=>
    meta?.alanCharacterRevision===11&&meta.alanFaceStudy===11))m.side=FrontSide;
  }
 }else{
  // Keep the previous lighting response for other imported/legacy rigs.
  m.metalness=0;m.roughness=Math.max(.65,m.roughness);
  if(m.map){m.emissive.set(0xffffff);m.emissiveMap=m.map;m.emissiveIntensity=.28}
  else{m.emissive.copy(m.color);m.emissiveIntensity=.18}
  if(!m.map&&m.name==='Alan_Eyelid_Skin'&&/^Alan_Lid(Upper|Lower)_[LR]$/.test(mesh.name)){
   m.color.convertSRGBToLinear().multiplyScalar(.65);m.emissive.copy(m.color);
   m.emissiveIntensity=mesh.name.startsWith('Alan_LidLower')?.38:.06;
  }
 }
 return m;
}

// A UV island can duplicate a vertex but give each copy a different
// smooth normal, which draws polygonal seams across the moving cheeks.
// Weld normals only, never topology or morph deltas. Preserve hard creases.
export function smoothFaceSeams(positions,normals){
 const groups=new Map(),result=normals.clone();
 for(let i=0;i<positions.count;i++){
  const x=positions.getX(i),y=positions.getY(i),z=positions.getZ(i);
  if(Math.abs(x)>.135||y<.61||y>.827||z<.012)continue;
  const k=[x,y,z].map(n=>Math.round(n*1e6)).join(':');
  const matches=groups.get(k);
  if(matches)matches.push(i);else groups.set(k,[i]);
 }
 for(const group of groups.values()){
  if(group.length<2)continue;
  let x=0,y=0,z=0;
  for(const i of group){
   x+=normals.getX(i);y+=normals.getY(i);z+=normals.getZ(i);
  }
  const length=Math.hypot(x,y,z);
  if(length<1e-6)continue;
  x/=length;y/=length;z/=length;
  if(group.some(i=>normals.getX(i)*x+normals.getY(i)*y+normals.getZ(i)*z<.95))continue;
  for(const i of group)result.setXYZ(i,x,y,z);
 }
 return result;
}

// The legacy cheeks were authored at much lower density than the lip banks.
// The lower cheek normals have an abrupt change of direction at the join.
// A single 8 mm grid makes the normal estimate independent of how many
// triangles each tier puts into the lips. The solver never moves points,
// crosses the lip seam, or filters the nose, eye sockets or the silhouette.
export function softenMalarNormals(p,n){
 const grid=new Map(),points=[],step=.008,r2=.034**2;
 const s=(x,a,b)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t)};
 for(let i=0;i<p.count;i++){
  const x=p.getX(i),y=p.getY(i),z=p.getZ(i),ax=Math.abs(x);
  if(ax>.124||y<.61||y>.743||z<.032||ax<.018&&y>.715)continue;
  const nx=n.getX(i),ny=n.getY(i),nz=n.getZ(i);
  if(nz<.31)continue;
  const oral=s(ax,.019,.045)+(1-s(ax,.019,.045))*s(Math.abs(y-.687),.007,.028);
  const w=s(y,.633,.659)*(1-s(y,.704,.736))*s(z,.042,.068)*(1-s(ax,.084,.116))*oral;
  if(w>0)points.push({i,x,y,z,nx,ny,nz,w});
  if(oral<.08)continue;
  const key=Math.round(x/step)+64*Math.round(y/step);
  let cell=grid.get(key);
  if(!cell){cell={x:0,y:0,z:0,nx:0,ny:0,nz:0,count:0};grid.set(key,cell)}
  cell.x+=x;cell.y+=y;cell.z+=z;cell.nx+=nx;cell.ny+=ny;cell.nz+=nz;cell.count++;
 }
 const support=Array.from(grid.values());
 for(const c of support)for(const k of ['x','y','z','nx','ny','nz'])c[k]/=c.count;
 for(const {i,x,y,z,nx,ny,nz,w} of points){
  let X=0,Y=0,Z=0,total=0;
  for(const c of support){
   const d=(c.x-x)**2+(c.y-y)**2+(c.z-z)**2;
   if(d>r2||nx*c.nx+ny*c.ny+nz*c.nz<.8)continue;
   const k=(1-d/r2)**2;
   X+=k*c.nx;Y+=k*c.ny;Z+=k*c.nz;total+=k;
  }
  if(!total)continue;
  const a=.92*w/total,b=1-.92*w;
  X=a*X+b*nx;Y=a*Y+b*ny;Z=a*Z+b*nz;
  const length=Math.hypot(X,Y,Z);
  n.setXYZ(i,X/length,Y/length,Z/length);
 }
 return n;
}

// Only on parse of the matching GLB, before clones share its geometry.
// No second full skinned mesh, duplicated morph buffers or per-frame weld.
export function preparePresenterSurface(gltf){
 gltf.scene.traverse(o=>{
  if(!o.isSkinnedMesh||o.material?.name!=='tripo_mat_af9a3f0f')return;
  const g=o.geometry,{position,normal}=g.attributes;
  if(!position||(position.count!==12071&&!isReconstructedAlan(o))||normal?.count!==position.count||g.morphAttributes.normal?.length)return;
  const normals=smoothFaceSeams(position,normal);
  g.setAttribute('normal',isSculpt113(o)?softenMalarNormals(position,normals):normals);
 });
 return gltf;
}
