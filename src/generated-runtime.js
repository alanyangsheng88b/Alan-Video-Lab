import {makeElectronicsRuntime,electronicsInstancesOf} from './electronics-runtime.js';
import {meshShape} from './render-bounds.mjs';
import {createProductionLook} from './cinematic-production.mjs';
import {createPortraitPass} from './motion-library-card.js';
import {createFacePass,frameFace} from './face-pro-pass.js';
import {hasCinematicSet,drawCinematicCallouts} from './cinematic-callouts.mjs';
import {createHybridView} from './hybrid-view.mjs';
import {qualitySettings,surfaceUVs} from './cinematic-quality.mjs';
import * as T from 'three';
import {cadAnchorPoint,cadDistanceMm} from './cad-library.mjs';
import {loadAlan,createPresenter,presenterAssetRevision} from './presenter.js';
import {validateScene,sample,evaluateObjects} from './scene-ir.mjs';
import {makeInkPipeline,idMaterial,linearDepthMaterial} from './ink-render.js';
import {makeContactShadows,studioLights} from './studio-lighting.js';
import {makePBR,updateOpacity,makeStudioEnvironment} from './pbr-materials.js';
import {makeTextureCache} from './texture-pro.js';
import {MAX_TEXTURE_EDGE,MOBILE_TEXTURE_EDGE} from './texture-budget.mjs';
import {makeGPUTimer,createPreviewFence} from './gpu-timer.mjs';
import {makeSurfaceCache} from './surface-detail.js';
import {environmentSource} from './environment-source.js';
import {makeSectionRuntime} from './section-pro.js';
import {makeStaticBatches} from './render-batches.js';
import {projectedDiameter,chooseLOD,lodEligible} from './geometry-lod.mjs';
const geometry=(mobile=false)=>({
 mesh:g=>{const b=new T.BufferGeometry();b.setAttribute('position',new T.Float32BufferAttribute(g.positions,3));b.setIndex(g.indices);if(g.normals)b.setAttribute('normal',new T.Float32BufferAttribute(g.normals,3));else b.computeVertexNormals();if(g.uvs)b.setAttribute('uv',new T.Float32BufferAttribute(g.uvs,2));b.computeBoundingSphere();return b},
 box:()=>new T.BoxGeometry(1,1,1),sphere:g=>new T.SphereGeometry(g?.radius??.5,mobile?12:24,mobile?8:16),
 cylinder:()=>new T.CylinderGeometry( .5,.5,1,mobile?12:24),cone:()=>new T.ConeGeometry(.5,1,mobile?12:24),
 torus:()=>new T.TorusGeometry(.4,.1,12,32),arrow:()=>new T.ConeGeometry(.22,1,16),capsule:g=>new T.CapsuleGeometry(g.radius,g.length,8,16),tube:g=>new T.TubeGeometry(new T.CatmullRomCurve3(g.points.map(p=>new T.Vector3(...p))),mobile?Math.max(4,Math.ceil(g.segments/2)):g.segments,g.radius,mobile?5:8,false)
});
function reducedGeometry(o,level){const low=level===2;switch(o.shape){case 'sphere':return new T.SphereGeometry(o.geometry?.radius??.5,low?8:16,low?6:12);case 'cylinder':return new T.CylinderGeometry(.5,.5,1,low?6:12);case 'cone':return new T.ConeGeometry(.5,1,low?6:12);case 'torus':return new T.TorusGeometry(.4,.1,low?5:8,low?12:20);case 'arrow':return new T.ConeGeometry(.22,1,low?6:10);case 'capsule':return new T.CapsuleGeometry(o.geometry.radius,o.geometry.length,low?3:5,low?6:12);default:throw Error('unsupported LOD')}}
const triangleCount=g=>Math.floor((g.index?.count??g.attributes.position.count)/3);
import {makeCinemaPass} from './cinematic-post.js';
import {makeMeshCollider} from './mesh-collision.mjs';
import {graspProfile,graspState,graspPlacement,contactResiduals} from './component-grasp.mjs';
// Cache the BVH by immutable geometry and scale, not frame or pose.
const colliderCache=new WeakMap();
function graspCollider(mesh){
 const p=new T.Vector3(),q=new T.Quaternion(),s=new T.Vector3();mesh.matrixWorld.decompose(p,q,s);const recomposed=new T.Matrix4().compose(p,q,s);if(recomposed.elements.some((v,i)=>Math.abs(v-mesh.matrixWorld.elements[i])>1e-6))return {status:'unsupported sheared transform',query:null};
 const attr=mesh.geometry.getAttribute('position'),index=mesh.geometry.index,key=s.toArray().join(',');let entry=colliderCache.get(mesh.geometry);
 if(!entry||entry.key!==key){const collider=makeMeshCollider(Array.from(attr.array,(v,i)=>v*s.getComponent(i%3)),index?.array);entry={key,collider};colliderCache.set(mesh.geometry,entry)}
 const {collider}=entry,inv=q.clone().invert(),local=v=>v.clone().sub(p).applyQuaternion(inv).toArray();const query=v=>{const hit=collider.query(local(v));return hit?{...hit,point:new T.Vector3(...hit.point).applyQuaternion(q).add(p).toArray(),normal:new T.Vector3(...hit.normal).applyQuaternion(q).toArray()}:null};query.capsule=(a,b,r)=>collider.capsule(local(a),local(b),r);return {status:collider.status,query};
}
export function makeGeneratedRuntime({mobile=false,assetQuality=mobile?'1024':'2048',onContextLost=()=>{},onContextRestored=()=>{}}={}){
 const renderer=new T.WebGLRenderer({antialias:!mobile,preserveDrawingBuffer:false,powerPreference:mobile?'low-power':'high-performance'});renderer.setPixelRatio(1);renderer.outputColorSpace=T.SRGBColorSpace;renderer.shadowMap.type=T.PCFSoftShadowMap;let lost=false,disposed=false;const canvas=renderer.domElement,gpuTimer=makeGPUTimer(renderer.getContext()),previewFence=createPreviewFence(renderer.getContext());const contextLost=e=>{e.preventDefault();lost=true;gpuTimer.reset(true);previewFence.reset();onContextLost()};const contextRestored=()=>{lost=false;gpuTimer.reset();previewFence.reset();facePass?.dispose();facePass=null;onContextRestored()};canvas.addEventListener('webglcontextlost',contextLost);canvas.addEventListener('webglcontextrestored',contextRestored);
 const scene=new T.Scene(), camera=new T.PerspectiveCamera(40,16/9,.05,150), root=new T.Group();
 const hemi=new T.HemisphereLight(0xffffff,0x8495ae,2.5);scene.add(root,hemi);const fill=new T.DirectionalLight(0xffecd7,1.65);scene.add(fill,fill.target);const ambient=new T.AmbientLight(0xffffff,.32);scene.add(ambient);
 const light=new T.DirectionalLight(0xffffff,3);light.position.set(5,8,6);light.shadow.mapSize.set(1024,1024);Object.assign(light.shadow.camera,{left:-10,right:10,top:10,bottom:-10,near:.1,far:40});light.shadow.bias=-.0005;light.shadow.normalBias=.025;scene.add(light,light.target);
 const rim=new T.DirectionalLight(0x77bcff,1.2);rim.position.set(-5,2,-6);scene.add(rim,rim.target);const contactShadows=makeContactShadows(scene);let contactCount=0,lightingProfile='legacy';
 let input=null,ir=null,presenter=null,activePresenter=null,assetVersion=-1;const meshes=new Map();let cameraTarget=new T.Vector3();
 let hybridView=null;
 const anisotropy=Math.max(1,Math.min(mobile?2:4,renderer.capabilities.getMaxAnisotropy()));
 const sections=makeSectionRuntime();let textureEdge=mobile?MOBILE_TEXTURE_EDGE:MAX_TEXTURE_EDGE,textureMaps=makeTextureCache(textureEdge,anisotropy);const passes=new Map(),geometries=new Map(),surface=makeSurfaceCache(mobile,anisotropy),builders=geometry(false);const lodEntries=new Map(),lodGeometries=new Map();let lodEnabled=false,lodProtected=null,lodStats={lodActive:false,lodFull:0,lodMedium:0,lodLow:0,lodTrianglesSaved:0,lodSwitches:0};let ink=null,cinema=null,environment=null,envKey='',envStatus='off',batches=null,focusDepth=8,sectionValue=0;let fastPreview=mobile;let postActive=false;
 let quality=mobile?'edit':'preview';
 const productionLook=createProductionLook();
 let portraits=null,facePass=null;
 function renderFace(clip,time,width,height,view={},actor=presenter){
  if(disposed||lost||renderer.getContext().isContextLost()||!presenter)throw Error('面部预览尚未准备');
  // Reuse the large drawing buffer for small cards; never resize it per tile.
  if(width>canvas.width||height>canvas.height||!view.card&&(width!==canvas.width||height!==canvas.height)){
   resize(width,height);
  }
  facePass??=createFacePass(renderer);
  return facePass.render(actor,clip,time,width,height,view);
 }
 function renderPortrait(clip,time,id,edge=176){
  if(disposed||lost||renderer.getContext().isContextLost()||!presenter)throw Error('模型预览尚未准备');
  portraits??=createPortraitPass(renderer);
  return portraits.render(presenter,clip,time,id,edge);
 }
 const focusPosition=new T.Vector3(),illuminationCenter=new T.Vector3();
 const lightRig={light,fill,rim,ambient,hemi};
 function setQuality(value){
  if(value===quality)return;
  const profile=qualitySettings(value);
  quality=value;
  fastPreview=value==='edit';
  const size=Math.min(renderer.capabilities.maxTextureSize,mobile?profile.mobileShadow:profile.shadow);
  if(fastPreview){cinema?.dispose();cinema=null}
  if(!size||size!==light.shadow.mapSize.x){
   light.shadow.map?.dispose();light.shadow.map=null;
   if(size)light.shadow.mapSize.set(size,size);
  }
  const edge=mobile&&fastPreview?MOBILE_TEXTURE_EDGE:MAX_TEXTURE_EDGE;
  if(edge!==textureEdge){textureMaps.clear();textureEdge=edge;textureMaps=makeTextureCache(edge,anisotropy);input=null}
 }
 function passMaterial(mode,id,index){const key=mode+':'+(mode==='id'?id:'');if(passes.has(key))return passes.get(key);let m;if(mode==='normal')m=new T.MeshNormalMaterial();else if(mode==='depth')m=linearDepthMaterial(camera.far);else if(mode==='wire')m=new T.MeshBasicMaterial({color:0x96e8ff,wireframe:true});else if(mode==='lighting')m=new T.MeshStandardMaterial({color:0xffffff,roughness:.8});else if(mode==='id')m=idMaterial(id);else throw Error('Unknown render pass');passes.set(key,m);return m;}
 function clearPasses(){for(const m of passes.values())m.dispose();passes.clear()}
 const electronicsRuntime=makeElectronicsRuntime();
 function clear(){electronicsRuntime.detach();hybridView?.dispose();hybridView=null;sections.clear();textureMaps.clear();clearPasses();batches?.dispose();batches=null;for(const m of meshes.values())m.material.dispose();for(const g of geometries.values())g.dispose();geometries.clear();for(const g of lodGeometries.values())g.dispose();lodGeometries.clear();lodEntries.clear();lodStats={lodActive:false,lodFull:0,lodMedium:0,lodLow:0,lodTrianglesSaved:0,lodSwitches:0};meshes.clear();root.clear();}
 function init(raw){const next=validateScene(raw);clear();ir=next;input=raw;scene.background=new T.Color(ir.background);
  for(const o of ir.objects){const key=JSON.stringify([o.shape,o.geometry??null]);let g=geometries.get(key);if(!g){g=builders[o.shape](o.geometry);geometries.set(key,g)}
   if(o.shape==='mesh'&&o.detail&&!g.getAttribute('uv')){
    g.setAttribute('uv',new T.BufferAttribute(surfaceUVs(g.attributes.position.array,g.attributes.normal.array),2));
   }
   const mat=makePBR(o,mobile);surface.apply(mat,o);if(g.getAttribute('uv'))textureMaps.apply(mat,o);const m=new T.Mesh(g,mat);m.name=o.name;m.userData.materialProfile=o.material;m.castShadow=o.opacity>=.9&&o.material!=='glass';m.receiveShadow=true;meshes.set(o.id,m);root.add(m);if(lodEligible(ir,o)){g.computeBoundingSphere();lodEntries.set(o.id,{o,m,key,full:g,level:0})}}
  for(const o of ir.objects)if(o.parent)meshes.get(o.parent).add(meshes.get(o.id));
  electronicsRuntime.attach(ir,meshes);
  hybridView=createHybridView({ir,meshes,mobile});
  if(ir.cinema?.batch&&!ir.cad?.sculta?.view&&!ir.objects.some(o=>o.physical)&&!ir.physics&&!ir.ik&&!ir.electrical){const excluded=new Set([...ir.tracks.map(x=>x.object),...(ir.operators??[]).map(x=>x.object),...(ir.presenter?.grasps??[]).map(x=>x.object),ir.cinema?.section?.object,ir.presenter?.target,...Object.values(ir.presenter?.targets??{})]);batches=makeStaticBatches(root,ir.objects,meshes,excluded)}renderer.localClippingEnabled=!!ir.cinema?.section;
  for(const [id,v] of lodEntries)if(batches?.contains(v.m))lodEntries.delete(id);
 }
 const lodCenter=new T.Vector3();function updateLOD(mode){const enabled=lodEnabled&&mode==='beauty',stats={lodActive:enabled,lodFull:0,lodMedium:0,lodLow:0,lodTrianglesSaved:0,lodSwitches:lodStats.lodSwitches};if(enabled)root.updateMatrixWorld(true);const protectedIds=new Set([lodProtected,...(activePresenter?.grasps??[]).map(g=>g.object),activePresenter?.target,...Object.values(activePresenter?.targets??{})]);for(const [id,e] of lodEntries){let next=0;if(enabled&&e.m.visible&&!protectedIds.has(id)){lodCenter.copy(e.full.boundingSphere.center).applyMatrix4(e.m.matrixWorld).applyMatrix4(camera.matrixWorldInverse);const radius=e.full.boundingSphere.radius*e.m.matrixWorld.getMaxScaleOnAxis();next=chooseLOD(projectedDiameter(radius,-lodCenter.z,camera.fov,renderer.domElement.height,camera.near),e.level)}if(next!==e.level){if(next===0)e.m.geometry=e.full;else{const key=e.key+':lod:'+next;if(!lodGeometries.has(key))lodGeometries.set(key,reducedGeometry(e.o,next));e.m.geometry=lodGeometries.get(key)}e.level=next;stats.lodSwitches++}if(e.m.visible){stats[['lodFull','lodMedium','lodLow'][e.level]]++;stats.lodTrianglesSaved+=Math.max(0,triangleCount(e.full)-triangleCount(e.m.geometry))}}lodStats=stats}
 const referenceFrames=new WeakMap();function referenceObjects(raw){let frame=referenceFrames.get(raw);if(!frame){frame=evaluateObjects(raw,0);referenceFrames.set(raw,frame)}return frame}
 function seek(t,livePresenter=null,actorLayer=null){if(!ir)throw Error('Scene not initialized');t=Math.max(0,Math.min(ir.duration,t));const target=new T.Vector3(...ir.camera.target);
  for(const [id,pose] of evaluateObjects(ir,t)){const m=meshes.get(id);m.position.set(...pose.position);m.rotation.set(...pose.rotation);m.scale.set(...pose.scale);updateOpacity(m.material,{material:m.userData.materialProfile},pose.opacity,mobile);m.visible=pose.opacity>.001}
  activePresenter=actorLayer?.ir.presenter??ir.presenter??null;
  if(activePresenter){if(!presenter)throw Error('大A模型尚未准备');if(!presenter.root.parent)root.add(presenter.root);root.updateMatrixWorld(true);
   const p=activePresenter,at=actorLayer?Math.max(0,Math.min(actorLayer.ir.duration,actorLayer.time)):t;
   const actorObjects=actorLayer?evaluateObjects(actorLayer.ir,at):null;
   const position=id=>actorObjects?actorObjects.get(id).position:meshes.get(id).getWorldPosition(new T.Vector3()).toArray();
   const targets=Object.fromEntries(Object.entries(p.targets??{}).map(([key,id])=>[key,position(id)]));
   const layers=actorLayer?.layers;
   if(layers?.length>1&&!livePresenter){presenter.poseLayers(layers.map(l=>{const config=l.ir.presenter,tt=Math.max(0,Math.min(l.ir.duration,l.time)),objects=evaluateObjects(l.ir,tt),pos=id=>objects.get(id).position,reference=l.mode==='add'?referenceObjects(l.ir):null;return {config,time:tt,target:pos(config.target),targets:Object.fromEntries(Object.entries(config.targets??{}).map(([key,id])=>[key,pos(id)])),referenceTarget:reference?.get(config.target)?.position,referenceTargets:reference?Object.fromEntries(Object.entries(config.targets??{}).map(([key,id])=>[key,reference.get(id).position])):null,weight:l.weight,mode:l.mode,mask:l.mask,boneWeights:l.boneWeights}}))}else presenter.pose(livePresenter?{...p,take:[livePresenter]}:p,at,position(p.target),targets);
   if(p.grasps?.length){for(const e of p.grasps){const m=meshes.get(e.object);if(m)m.position.fromArray(graspPlacement(p.grasps,e.object,at,m.position.toArray()))}const event=graspState(p.grasps,at),m=event&&meshes.get(event.object);if(m&&event&&!targets[event.side+'Hand']){const origin=m.position.toArray();const size=meshShape(m.geometry).box.getSize(new T.Vector3()).multiply(m.scale),profile=graspProfile(event.type,event.vertices?size.toArray():m.scale.toArray(),p.height);if(event.vertices){const attr=m.geometry.getAttribute('position'),[a,b]=event.vertices.map(i=>new T.Vector3().fromBufferAttribute(attr,i).multiply(m.scale));profile.contactGap=a.distanceTo(b)}const contact=presenter.graspFrame(event,profile,origin);if(contact){const base=event.phase==='release'?new T.Vector3(...event.place):new T.Vector3(...origin);let rotation=contact.rotation,goal=contact.point;if(event.vertices&&contact.tips){const attr=m.geometry.getAttribute('position'),[a,b]=event.vertices.map(i=>new T.Vector3().fromBufferAttribute(attr,i).multiply(m.scale)),mid=a.clone().lerp(b,.5),axis=b.clone().sub(a),finger=contact.tips[1].clone().sub(contact.tips[0]);if(axis.lengthSq()>1e-12&&finger.lengthSq()>1e-12){const rot=new T.Quaternion().setFromUnitVectors(axis.clone().applyQuaternion(rotation).normalize(),finger.normalize());rotation=rot.multiply(rotation.clone());goal=contact.point.clone().sub(mid.applyQuaternion(rotation));m.position.copy(base.lerp(goal,event.attach));m.quaternion.slerp(rotation,event.attach);m.updateMatrixWorld(true);const surface=event.vertices.map(i=>new T.Vector3().fromBufferAttribute(attr,i).applyMatrix4(m.matrixWorld));const initial=contactResiduals(contact.tips.map(v=>v.toArray()),surface.map(v=>v.toArray()));const collision=graspCollider(m),refined=event.phase==='hold'&&profile.style==='pinch'?presenter.refineGraspContacts(event.side,surface,event.attach,collision.query):null;const residual=refined?.after??initial;const g=presenter.diagnostics.grasp;if(refined)g.targetError=new T.Vector3(...g.contact).distanceTo(new T.Vector3(...origin));Object.assign(g,{surfaceVertices:event.vertices,surfaceGap:surface[0].distanceTo(surface[1]),surfaceError:residual.errors,contactRefinement:!!refined,contactErrorBefore:initial.total,contactErrorAfter:residual.total,contactCorrections:refined?.corrections??0,inwardAxisOffset:residual.inwardAxisOffset,meshContact:true,meshCollisionStatus:collision.status,meshCollisionBefore:refined?.collisionBefore??presenter.handCollisionSamples(event.side,collision.query),meshCollisionAfter:refined?.collisionAfter??presenter.handCollisionSamples(event.side,collision.query),collisionFallback:refined?.collisionFallback??false});}else{m.position.copy(base.lerp(goal,event.attach));m.quaternion.slerp(rotation,event.attach)}}else{m.position.copy(base.lerp(goal,event.attach));m.quaternion.slerp(rotation,event.attach)}}}}
  }else if(presenter?.root.parent)presenter.root.removeFromParent();
  if(electronicsInstancesOf(ir).length)electronicsRuntime.update(ir,t,ir.duration,new Map(ir.objects.map(o=>[o.id,o])));
  camera.position.set(...ir.camera.position);camera.fov=ir.camera.fov;
  for(const tr of ir.tracks){if(tr.object!=='@camera')continue;const v=sample(tr.keys,t);(tr.property==='target'?target:camera.position).set(...v)}
  if(activePresenter&&presenter?.diagnostics&&ir.camera.follow&&ir.camera.follow!=='off'){const actor=new T.Vector3(...presenter.diagnostics.rootPosition),base=new T.Vector3(...activePresenter.position),delta=actor.clone().sub(base);camera.position.add(delta);target.add(delta);if(ir.camera.follow==='compose'){const center=actor.clone().add(new T.Vector3(0,activePresenter.height*.53,0));target.lerp(center,.65);camera.position.y=Math.max(camera.position.y,center.y+.3)}}
  if(activePresenter&&presenter?.diagnostics&&ir.camera.shot&&ir.camera.shot!=='wide'){const h=activePresenter.height,actor=new T.Vector3(...presenter.diagnostics.rootPosition),close=ir.camera.shot==='close',center=actor.add(new T.Vector3(0,h*(close?.77:.57),0)),dir=camera.position.clone().sub(target).normalize();target.copy(center);camera.position.copy(center).addScaledVector(dir,h*(close?1.15:1.85)*Math.max(1,1/camera.aspect))}if(ir.camera.trackObject&&meshes.has(ir.camera.trackObject)){const tracked=meshes.get(ir.camera.trackObject);tracked.updateWorldMatrix(true,false);target.copy(tracked.getWorldPosition(new T.Vector3()))}if(camera.position.distanceTo(target)<.05)camera.position.z+=.1;cameraTarget.copy(target);camera.lookAt(target);camera.updateProjectionMatrix();
 }
 function updateSection(t){const s=ir.cinema?.section;sectionValue=0;if(!s)return;const m=meshes.get(s.object);if(!m)return;sectionValue=sample(s.keys,t);sections.update(m,s,sectionValue)}
 function resize(w,h){if(renderer.domElement.width!==w||renderer.domElement.height!==h){renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix()}}
 function diagnostic(mode,target=null){sections.setDiagnostic(true);contactShadows.hide();contactCount=0;const old=scene.background,originals=[];try{renderer.setRenderTarget(target);scene.background=new T.Color(0x000000);let i=0;for(const [id,m] of meshes){originals.push([m,m.material,m.visible]);m.visible=m.material.opacity>.015;m.material=passMaterial(mode,id,i++);}if(activePresenter&&presenter){for(const m of presenter.skins){originals.push([m,m.material,m.visible]);m.material=passMaterial(mode,'@alan-presenter',i++);}}renderer.render(scene,camera)}finally{renderer.setRenderTarget(null);scene.background=old;sections.setDiagnostic(false);for(const [m,material,visible] of originals){m.material=material;m.visible=visible}}}
 function renderFrame(t,mode='beauty',orbit=null,livePresenter=null,actorLayer=null){if(disposed||lost||renderer.getContext().isContextLost())throw Error('WebGL context lost');seek(t,livePresenter,actorLayer);const recorded=!orbit?.face&&activePresenter?.cameraOrbit?sample(activePresenter.cameraOrbit,actorLayer?.time??t):null;if(recorded)orbit={...orbit,yaw:recorded[0]+(orbit?.yaw??0),pitch:recorded[1]+(orbit?.pitch??0),zoom:recorded[2]*(orbit?.zoom??1)};if(orbit?.face&&activePresenter&&presenter?.diagnostics){
   // An ephemeral annotation lens: no SceneIR camera, keyframe or export edit.
   frameFace(camera,cameraTarget,presenter,activePresenter.height);
  }else if(orbit?.hand&&presenter?.diagnostics){const list=presenter.diagnostics.bones??[],wrist=list.find(b=>b.name===orbit.hand+'Hand'),middle=list.find(b=>b.name===orbit.hand+'HandMiddle2');if(wrist&&middle){const center=new T.Vector3(...wrist.position).lerp(new T.Vector3(...middle.position),.7),offset=camera.position.clone().sub(cameraTarget).normalize();cameraTarget.copy(center);camera.position.copy(center).addScaledVector(offset,Math.max(.32,activePresenter.height*.28));camera.lookAt(center);camera.updateProjectionMatrix()}}if(orbit){const target=cameraTarget.clone();const offset=camera.position.clone().sub(target);const spherical=new T.Spherical().setFromVector3(offset);spherical.theta+=orbit.yaw??0;spherical.phi=T.MathUtils.clamp(spherical.phi+(orbit.pitch??0),.05,Math.PI-.05);spherical.radius*=orbit.zoom??1;camera.position.copy(target).add(new T.Vector3().setFromSpherical(spherical));camera.lookAt(target)}if(orbit?.panX||orbit?.panY){const w=canvas.width,h=canvas.height;camera.setViewOffset(w,h,-orbit.panX*w,-orbit.panY*h,w,h)}else if(camera.view?.enabled)camera.clearViewOffset();updateSection(t);hybridView?.update(mode==='beauty',sectionValue);camera.updateMatrixWorld(true);updateLOD(mode);const f=ir.cinema,focus=ir.camera.autoFocus;let focusPoint=null;if(focus==='@presenter'&&activePresenter&&presenter?.diagnostics){const head=presenter.diagnostics.bones?.find(x=>x.name==='Head');if(head)focusPoint=focusPosition.fromArray(head.position)}else if(focus&&meshes.has(focus))focusPoint=meshes.get(focus).getWorldPosition(focusPosition);focusDepth=focusPoint?T.MathUtils.clamp(-focusPoint.applyMatrix4(camera.matrixWorldInverse).z,.1,40):f?.focus??8;const studio=!!f?.studio,center=activePresenter&&presenter?.diagnostics?illuminationCenter.fromArray(presenter.diagnostics.rootPosition):cameraTarget;if(center===illuminationCenter)center.y+=activePresenter.height*.50;studioLights(lightRig,center,activePresenter?.height??2.8,studio);
  if(f){light.intensity*=f.keyGain??1;fill.intensity*=f.fillGain??1;rim.intensity*=f.rimGain??1}
  // Scale the small separation with the light's texel footprint. A fixed
  // 0.025 world-space offset detaches small components in detail shots.
  const texel=(light.shadow.camera.right-light.shadow.camera.left)/light.shadow.mapSize.x;
  light.shadow.normalBias=studio?Math.min(.025,1.15*texel):.025;
  lightingProfile=studio?'studio':'legacy';if(!studio){fill.position.copy(camera.position).sub(cameraTarget).normalize().multiplyScalar(8).add(cameraTarget);fill.target.position.copy(cameraTarget)}contactCount=0;contactShadows.hide();postActive=false;if(mode==='beauty'){const ibl=f?.environment??0;const source=environmentSource(),local=f?.environmentSource==='local'&&!!source.texture,key=local?'local:'+source.revision:studio?'product':'studio';if(ibl>0&&!fastPreview&&envKey!==key){environment?.dispose();environment=null;envKey=key;try{environment=makeStudioEnvironment(renderer,local?source.texture:null,studio);envStatus=local?'local-hdr':'studio'}catch(e){envStatus='unavailable';console.warn('Studio IBL unavailable',e.message)}}scene.environment=ibl>0&&!fastPreview?environment?.texture??null:null;scene.environmentIntensity=ibl;scene.environmentRotation.y=f?.environmentRotation??0;if(!scene.environment)envStatus=fastPreview?'fast-off':'off';const shadows=!!f?.shadow&&!fastPreview;const floor=meshes.get('lessonStage')??meshes.get('floor'),ground=floor?.visible&&floor.parent===root?{x:floor.position.x,z:floor.position.z,y:floor.position.y+floor.scale.y/2,halfX:floor.scale.x/2,halfZ:floor.scale.z/2}:null;if(studio&&f.shadow&&activePresenter)contactCount=contactShadows.update(presenter?.diagnostics,ground,activePresenter.height);renderer.shadowMap.enabled=shadows;light.castShadow=shadows;renderer.toneMapping=f&&(!fastPreview||studio)?T.ACESFilmicToneMapping:T.NoToneMapping;renderer.toneMappingExposure=f?.exposure??1;
   const drawBeauty=()=>{
    if(f&&!fastPreview&&(f.aperture>0||f.vignette>0||f.bloom>0||f.grade>0||f.fxaa||f.ssao>0||(f.lut&&f.lut!=='neutral'))){
     postActive=true;cinema??=makeCinemaPass(renderer,mobile);
     cinema.render(scene,camera,f,focusDepth,quality);
    }else renderer.render(scene,camera);
   };
   batches?.begin();
   try{
    if(studio)productionLook.draw(activePresenter?presenter:null,ir.cad&&shadows?light:null,drawBeauty);
    else drawBeauty();
   }finally{batches?.end()}
   return renderer.domElement;
  }
  if(mode==='ink'){renderer.shadowMap.enabled=false;ink??=makeInkPipeline(renderer);ink.render(renderer.domElement.width,renderer.domElement.height,diagnostic);return renderer.domElement}renderer.shadowMap.enabled=false;diagnostic(mode);return renderer.domElement}
 const raycaster=new T.Raycaster();
 function pickElectronics(x,y){if(!electronicsInstancesOf(ir).length)return null;scene.updateMatrixWorld(true);camera.updateMatrixWorld(true);raycaster.setFromCamera(new T.Vector2(x*2-1,1-y*2),camera);return electronicsRuntime.pick(raycaster,Array.isArray(ir.electronicsInstances))}
 function cadWorldPoint(anchor){const m=meshes.get(anchor.object),o=ir?.objects.find(v=>v.id===anchor.object);if(!m||o?.shape!=='mesh')return null;m.updateWorldMatrix(true,false);return new T.Vector3(...cadAnchorPoint(o.geometry,anchor)).applyMatrix4(m.matrixWorld)}
 function cadProject(p){const q=p.clone().project(camera);return q.z>=-1&&q.z<=1?[(q.x+1)/2,(1-q.y)/2]:null}
 function cadPick(x,y,w,h,snap){if(!ir?.cad)return null;scene.updateMatrixWorld(true);camera.updateMatrixWorld(true);raycaster.setFromCamera(new T.Vector2(x*2-1,1-y*2),camera);const eligible=ir.objects.filter(o=>o.shape==='mesh').map(o=>meshes.get(o.id)).filter(m=>m.visible&&m.material.opacity>.015);const clipped=(m,p)=>(m.material.clippingPlanes??[]).some(q=>q.distanceToPoint(p)<-1e-5);const hit=raycaster.intersectObjects(eligible,false).find(h=>h.face&&Number.isInteger(h.faceIndex)&&!clipped(h.object,h.point));if(!hit)return null;const object=ir.objects.find(o=>meshes.get(o.id)===hit.object).id,m=hit.object,attr=m.geometry.getAttribute('position'),vs=[hit.face.a,hit.face.b,hit.face.c].map(i=>new T.Vector3().fromBufferAttribute(attr,i)),local=m.worldToLocal(hit.point.clone());let weights=T.Triangle.getBarycoord(local,...vs,new T.Vector3());if(!weights)return null;const ws=weights.toArray().map(v=>Math.max(0,Math.min(1,v))),sum=ws.reduce((n,v)=>n+v,0);if(!sum)return null;let out=ws.map(v=>v/sum);if(snap){let best=18;for(let i=0;i<3;i++){const world=vs[i].clone().applyMatrix4(m.matrixWorld),p=cadProject(world);if(!p||clipped(m,world))continue;const d=Math.hypot((p[0]-x)*w,(p[1]-y)*h);if(d<best){best=d;out=[0,0,0];out[i]=1}}}return {object,triangle:hit.faceIndex,weights:out}}
 function cadMeasurement(a,b=null){if(!ir?.cad)return null;camera.updateMatrixWorld(true);const p=cadWorldPoint(a),q=b?cadWorldPoint(b):null;if(!p||b&&!q)return null;return {a:cadProject(p),b:q?cadProject(q):null,mm:q?cadDistanceMm(p.toArray(),q.toArray(),ir.cad.mmPerUnit):null}}
 function cadWorldSize(id){const m=meshes.get(id),o=ir?.objects.find(o=>o.id===id);if(!ir?.cad||!m||o?.shape!=='mesh')return null;m.updateWorldMatrix(true,false);const attr=m.geometry.getAttribute('position'),box=new T.Box3(),v=new T.Vector3();for(let i=0;i<attr.count;i++)box.expandByPoint(v.fromBufferAttribute(attr,i).applyMatrix4(m.matrixWorld));return box.getSize(v).multiplyScalar(ir.cad.mmPerUnit).toArray()}
 function pick(x,y){if(!ir)return null;scene.updateMatrixWorld(true);camera.updateMatrixWorld(true);raycaster.setFromCamera(new T.Vector2(x*2-1,1-y*2),camera);const eligible=[...meshes.values()].filter(m=>m.material.opacity>.015);const hit=raycaster.intersectObjects(eligible,false).find(h=>!(h.object.material.clippingPlanes??[]).some(p=>p.distanceToPoint(h.point)<-1e-5));if(!hit)return null;for(const [id,m] of meshes)if(m===hit.object)return id;return null}
 // Pick the actual rendered object or skinned presenter, retaining a frozen
 // camera and parent-space mapping for the entire pointer transaction.
 function directHit(x,y){
  if(!ir||x<0||x>1||y<0||y>1)return null;
  scene.updateMatrixWorld(true);camera.updateMatrixWorld(true);
  raycaster.setFromCamera(new T.Vector2(x*2-1,1-y*2),camera);
  const eligible=[...meshes.values()].filter(m=>m.material.opacity>.015);
  const objectHit=raycaster.intersectObjects(eligible,false).find(h=>!(h.object.material.clippingPlanes??[]).some(p=>p.distanceToPoint(h.point)<-1e-5));
  let actorHit=null;
  if(activePresenter&&presenter){
   const skins=presenter.skins.filter(m=>m.visible);
   for(const m of skins){if(m.isSkinnedMesh){m.skeleton.update();m.computeBoundingSphere();m.boundingBox=null}}
   actorHit=raycaster.intersectObjects(skins,false)[0]??null;
  }
  const actor=!!actorHit&&(!objectHit||actorHit.distance<objectHit.distance),hit=actor?actorHit:objectHit;
  if(!hit)return null;
  const id=actor?'@presenter':[...meshes].find(([,m])=>m===hit.object)?.[0];if(!id)return null;
  const m=actor?presenter.root:meshes.get(id), inverse=m.parent.matrixWorld.clone().invert();
  const frozen=camera.clone();frozen.matrixWorld.copy(camera.matrixWorld);frozen.matrixWorldInverse.copy(camera.matrixWorldInverse);
  const depth=hit.point.clone().project(frozen).z;
  const plane=new T.Plane(new T.Vector3(0,1,0),-hit.point.y);
  const ray=new T.Raycaster();
  function at(u,v){
   if(actor){ray.setFromCamera(new T.Vector2(u*2-1,1-v*2),frozen);return ray.ray.intersectPlane(plane,new T.Vector3())}
   return new T.Vector3(u*2-1,1-v*2,depth).unproject(frozen);
  }
  const start=at(x,y);if(!start)return {id,delta:()=>[0,0,0]};
  const origin=start.clone().applyMatrix4(inverse);
  return {id,delta(u,v){const p=at(u,v);if(!p)return null;const d=p.applyMatrix4(inverse).sub(origin);if(actor)d.y=0;return d.toArray()}};
 }
 function presenterBounds(){
  const points=presenterBones();if(!points.length)return null;
  return {left:Math.min(...points.map(p=>p.x))-.025,right:Math.max(...points.map(p=>p.x))+.025,top:Math.min(...points.map(p=>p.y))-.025,bottom:Math.max(...points.map(p=>p.y))+.025};
 }
 // Project editing axes into the same camera used by the composited canvas.
 function transformAxes(id,space='world'){
  const m=meshes.get(id);if(!m||m.material.opacity<.015)return null;
  scene.updateMatrixWorld(true);camera.updateMatrixWorld(true);
  const origin=m.getWorldPosition(new T.Vector3()),q=m.getWorldQuaternion(new T.Quaternion());
  const project=p=>{const v=p.clone().project(camera);return [(v.x+1)/2,(1-v.y)/2,v.z]};
  const center=project(origin);if(center[2]<-1||center[2]>1)return null;
  const length=Math.max(.12,origin.distanceTo(camera.position)*.16);
  const inverse=m.parent.matrixWorld.clone().invert(),localOrigin=origin.clone().applyMatrix4(inverse);
  const axes=[0,1,2].map(i=>{
   const direction=new T.Vector3().setComponent(i,1);if(space==='local')direction.applyQuaternion(q);
   const end=project(origin.clone().addScaledVector(direction,length));
   const delta=origin.clone().add(direction).applyMatrix4(inverse).sub(localOrigin).toArray();
   return {end:end.slice(0,2),delta,length};
  });
  return {center:center.slice(0,2),axes};
 }
 function presenterControls(){
  if(!activePresenter||!presenter?.diagnostics?.controls)return [];
  camera.updateMatrixWorld(true);
  return Object.entries(presenter.diagnostics.controls).map(([name,world])=>{const p=new T.Vector3(...world).project(camera);return {name,world,x:(p.x+1)/2,y:(1-p.y)/2,depth:p.z}}).filter(p=>p.depth>=-1&&p.depth<=1&&p.x>=0&&p.x<=1&&p.y>=0&&p.y<=1);
 }
 function presenterSkeleton(){if(!activePresenter||!presenter?.diagnostics)return [];camera.updateMatrixWorld(true);return (presenter.diagnostics.skeleton??[]).map(pair=>pair.map(p=>new T.Vector3(...p).project(camera))).filter(pair=>pair.every(p=>p.z>=-1&&p.z<=1)).map(pair=>pair.map(p=>[(p.x+1)/2,(1-p.y)/2]))}
 function presenterBones(){if(!activePresenter||!presenter?.diagnostics)return [];camera.updateMatrixWorld(true);return (presenter.diagnostics.bones??[]).map(({name,position})=>{const p=new T.Vector3(...position).project(camera);return {name,x:(p.x+1)/2,y:(1-p.y)/2,depth:p.z}}).filter(p=>p.depth>=-1&&p.depth<=1&&p.x>=0&&p.x<=1&&p.y>=0&&p.y<=1)}
 function unprojectControl(x,y,depth){camera.updateMatrixWorld(true);return new T.Vector3(x*2-1,1-y*2,depth).unproject(camera).toArray()}
 function objectBounds(id){const m=meshes.get(id);if(!m||m.material.opacity<.015)return null;m.updateWorldMatrix(true,false);camera.updateMatrixWorld(true);const b=meshShape(m.geometry).box;if(!b)return null;const points=[];for(const x of [b.min.x,b.max.x])for(const y of [b.min.y,b.max.y])for(const z of [b.min.z,b.max.z]){const p=new T.Vector3(x,y,z).applyMatrix4(m.matrixWorld).project(camera);if(p.z>=-1&&p.z<=1)points.push(p)}if(!points.length)return null;return {left:(Math.min(...points.map(p=>p.x))+1)/2,right:(Math.max(...points.map(p=>p.x))+1)/2,top:(1-Math.max(...points.map(p=>p.y)))/2,bottom:(1-Math.min(...points.map(p=>p.y)))/2}}
 function projectLabels(){
  if(!ir)return [];
  const result=[],studio=hasCinematicSet(ir)&&ir.cad?.sculta?.template==='mosfet';
  for(const l of ir.labels){
   const mesh=meshes.get(l.object);
   if(mesh.material.opacity<.1)continue;
   const p=mesh.getWorldPosition(new T.Vector3());
   // The tab's centre is inside the epoxy. Follow the exposed shoulder
   // and the side of the package rather than drawing through the lettering.
   if(studio&&(l.object==='tab'||l.object==='body')){
    const geo=mesh.geometry;
    if(!geo.boundingBox)geo.computeBoundingBox();
    const b=geo.boundingBox;
    p.copy(b.min).lerp(b.max,.9);
    p.y=T.MathUtils.lerp(b.min.y,b.max.y,l.object==='tab'?.85:.34);
    p.z=b.max.z;p.applyMatrix4(mesh.matrixWorld);
   }
   p.project(camera);
   if(p.z>=-1&&p.z<=1&&Math.abs(p.x)<=1&&Math.abs(p.y)<=1)
    result.push({text:l.text,x:(p.x+1)/2,y:(1-p.y)/2});
  }
  if(ir.electrical&&activePresenter&&result.length<=7){
   const root=new T.Vector3(...presenter.diagnostics.rootPosition).project(camera);
   if(root.x<-.4)for(let i=1;i<result.length;i+=2)result[i].labelY=.18+Math.floor(i/2)*.06;
  }
  return result
 }
 return {previewFence,renderPortrait,renderFace,get faceCapabilities(){return presenter?.faceCapabilities},async analyzeFeet(raw,start=0,end=raw.duration){const p=createPresenter(await loadAlan(assetQuality)),rows=[];try{const from=Math.max(0,start),to=Math.min(raw.duration,end);for(let i=0;i<=Math.ceil((to-from)*10);i++){const t=Math.min(to,from+i/10),objects=evaluateObjects(raw,t),config=raw.presenter,pos=id=>objects.get(id).position;const d=p.pose(config,t,pos(config.target),Object.fromEntries(Object.entries(config.targets??{}).map(([k,id])=>[k,pos(id)])));rows.push({time:t,feet:structuredClone(d.footSlip)});if(i%10===0)await new Promise(r=>setTimeout(r,0))}return rows}finally{p.dispose()}},async prepare(raw){await electronicsRuntime.prepare(raw);if(raw.presenter&&(!presenter||assetVersion!==presenterAssetRevision())){const revision=presenterAssetRevision(),gltf=await loadAlan(assetQuality);if(disposed)throw Error('Preview renderer disposed during asset load');if(revision!==presenterAssetRevision())throw Error('Presenter asset changed during load');if(!presenter||assetVersion!==revision){productionLook.dispose();presenter?.dispose();presenter=createPresenter(gltf);assetVersion=revision}}},setQuality,setFastPreview(v){setQuality(v?'edit':'preview')},setLODPreview(enabled,protectedId=null){lodEnabled=!!enabled;lodProtected=protectedId},get contextLost(){return lost||renderer.getContext().isContextLost()},get cameraState(){return {position:camera.position.toArray(),target:cameraTarget.toArray(),fov:camera.fov,aspect:camera.aspect}},get stats(){return {...gpuTimer.stats,...lodStats,lodVariantGeometries:lodGeometries.size,textureEdge,importedTextureBytes:textureMaps.bytes,assetQuality,geometries:renderer.info.memory.geometries,textures:renderer.info.memory.textures,programs:renderer.info.programs?.length??0,drawCalls:postActive?cinema.calls+renderer.info.render.calls:renderer.info.render.calls,
  triangles:postActive?cinema.triangles:renderer.info.render.triangles,
  hybridView:hybridView?.stats??null,quality,shadowMapSize:renderer.shadowMap.enabled?light.shadow.map?.width??0:0,
  backend:'webgl2',postSamples:postActive?cinema.postSamples:0,bloomPasses:postActive?cinema.bloomPasses:0,
  anisotropy,lightGains:{keyGain:ir?.cinema?.keyGain??1,fillGain:ir?.cinema?.fillGain??1,rimGain:ir?.cinema?.rimGain??1},
  fxaa:postActive&&!!ir?.cinema?.fxaa,postFormat:postActive?cinema.format:null,
  depthSamples:postActive?qualitySettings(quality).depthSamples:0,fastPreview,lightingProfile,contactShadows:contactCount,shadowMap:renderer.shadowMap.enabled,ibl:!!scene.environment,postActive,focusDepth,sectionValue,sectionDiagnostic:sections.diagnostic,environmentStatus:scene.environment?envKey.startsWith('local:')?'local-hdr':'studio':envStatus,sharedGeometry:geometries.size,surfaceTextures:surface.count,importedTextures:textureMaps.count,instancedBatches:batches?.count??0,instancedObjects:batches?.instances??0,lod:mobile?'mobile':'desktop',materialProfiles:[...new Set([...meshes.values()].map(m=>m.userData.materialProfile).filter(Boolean))]}},get presenterDiagnostics(){return activePresenter?presenter?.diagnostics:null},init,seek,resize,renderFrame,projectLabels,pick,pickElectronics,directHit,presenterBounds,cadPick,cadMeasurement,cadWorldSize,objectBounds,transformAxes,presenterControls,presenterSkeleton,presenterBones,unprojectControl,serialize:()=>ir?structuredClone(ir):null,render(raw,t,w,h,mode='beauty',orbit=null,livePresenter=null,actorLayer=null){if(input!==raw)init(raw);resize(w,h);gpuTimer.begin();try{return renderFrame(t,mode,orbit,livePresenter,actorLayer)}finally{gpuTimer.end()}},dispose(){if(disposed)return;disposed=true;canvas.removeEventListener('webglcontextlost',contextLost);canvas.removeEventListener('webglcontextrestored',contextRestored);clear();electronicsRuntime.dispose();productionLook.dispose();presenter?.dispose();presenter=null;portraits?.dispose();facePass?.dispose();ink?.dispose();cinema?.dispose();contactShadows.dispose();environment?.dispose();surface.dispose();light.shadow.dispose();previewFence.dispose();gpuTimer.dispose();renderer.dispose();renderer.forceContextLoss();ir=null;input=null}};
}
// Alternate electrical chart placement for lessons with the presenter on the left.
// Both layouts plot the original normalized signals, not independently fitted curves.
function presenterSignals(g,ir,t,w,h){
 const stack=w<h, width=w*(stack?.332:.173),height=h*(stack?.094:.133);
 const gap=w*(stack?.019:.009), pad=width*.067;
 g.save();
 g.textAlign='left';g.textBaseline='middle';
 g.font='600 '+Math.round(Math.min(width*.106,height*.28))+'px sans-serif';
 ir.signals.forEach((s,i)=>{
  const x=stack?w*.618:w*.424+i*(width+gap);
  const y=stack?h*.498+i*(height+gap):h*.694;
  const l=x+pad,a=y+.47*height,b=y+.86*height,d=width-2*pad;
  const val=sample(s.samples,t);
  g.fillStyle='#06142be8';g.beginPath();g.roundRect(x,y,width,height,pad*.64);g.fill();
  g.fillStyle=s.color;g.fillText(s.name.replace('（归一化）','')+'  '+Math.round(val*100)+'%',l,y+.253*height,d);
  g.lineWidth=Math.max(1,width*.009);
  g.strokeStyle='#b8e2ff44';g.beginPath();g.moveTo(l,b);g.lineTo(l+d,b);g.stroke();
  g.strokeStyle=s.color;g.beginPath();
  for(const k of s.samples)g.lineTo(l+d*k.time/ir.duration,b-(b-a)*k.value);
  g.stroke();g.fillStyle='#fff';g.beginPath();
  g.arc(l+d*t/ir.duration,b-(b-a)*val,Math.max(1,width*.022),0,Math.PI*2);g.fill();
 });
 g.restore();
}

export function generatedOverlay(g,ir,t,w,h,labels=[]){
 t=Math.max(0,Math.min(ir.duration,t));const f=Math.max(13,Math.round(w*.018));
 g.save();
 if(hasCinematicSet(ir)){
  drawCinematicCallouts(g,ir,labels,w,h);
  g.font=f+'px sans-serif';
 }else{
 g.fillStyle='#071426d9';g.fillRect(w*.02,h*.02,w*.96,h*.12);g.fillStyle='#e8f5ff';g.font='bold '+Math.round(w*.028)+'px sans-serif';g.fillText(ir.title,w*.04,h*.075,w*.92);
 // Use the same explicit CJK stack as cinematic callouts for the warning.
 // Keep the original generic stack for subsequent labels.
 g.font=f+'px "PingFang SC","Noto Sans CJK SC",sans-serif';g.fillStyle='#a6d4f1';g.fillText('科学示意 · 未经专家审核',w*.04,h*.115,w*.92);
 g.font=f+'px sans-serif';
 const labelWidth=w*.23;labels.forEach((l,i)=>{const x=l.x*w,y=l.y*h,right=i%2===0,tx=right?w*.73:w*.04,ty=h*(l.labelY??(.22+Math.floor(i/2)*.10));g.strokeStyle='#93ddff';g.lineWidth=Math.max(1,w/1000);g.beginPath();g.moveTo(x,y);g.lineTo(right?tx:tx+labelWidth,ty);g.stroke();g.fillStyle='#93ddff';g.beginPath();g.arc(x,y,Math.max(2,w*.002),0,Math.PI*2);g.fill();g.fillStyle='#081626e8';g.fillRect(tx,ty-f,labelWidth,f*1.5);g.fillStyle='#d7f4ff';g.fillText(l.text,tx+4,ty,labelWidth-8)});
 }
 const caption=ir.captions.filter(c=>c.start<=t&&t<c.end).map(c=>c.text).join(' / ');
 if(caption){g.fillStyle='#071426dc';g.fillRect(w*.02,h*.87,w*.96,h*.09);g.fillStyle='#fff';g.fillText(caption,w*.04,h*.925,w*.92)}
 if(ir.electrical?.signalLayout==='presenter')presenterSignals(g,ir,t,w,h);
 else ir.signals.forEach((s,i)=>{const width=w*.28,height=h*.13,x=w*.035+i*w*.31,y=h*(ir.electrical?.65:.72);const vals=s.samples.map(k=>k.value),min=Math.min(...vals),span=Math.max(1e-12,Math.max(...vals)-min);g.fillStyle='#071426d9';g.fillRect(x-6,y-f-7,width+12,height+f+12);g.fillStyle=s.color;g.fillText(s.name+' '+sample(s.samples,t).toPrecision(3),x,y-5,width);g.strokeStyle=s.color;g.lineWidth=2;g.beginPath();s.samples.forEach((k,j)=>{const px=x+k.time/ir.duration*width,py=y+height*(1-(k.value-min)/span);j?g.lineTo(px,py):g.moveTo(px,py)});g.stroke();g.fillStyle='#fff';g.fillRect(x+t/ir.duration*width,y,1,height)});
 g.restore();
}
