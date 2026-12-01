import * as T from 'three';
import {loadAlan,createPresenter,presenterAssetRevision} from './presenter.js';
import {validateScene,sample,evaluateObjects} from './scene-ir.mjs';
import {makeInkPipeline,idMaterial,linearDepthMaterial} from './ink-render.js';
const geometry={
 box:()=>new T.BoxGeometry(1,1,1),sphere:g=>new T.SphereGeometry(g?.radius??.5,24,16),
 cylinder:()=>new T.CylinderGeometry(.5,.5,1,24),cone:()=>new T.ConeGeometry(.5,1,24),
 torus:()=>new T.TorusGeometry(.4,.1,12,32),arrow:()=>new T.ConeGeometry(.22,1,16),capsule:g=>new T.CapsuleGeometry(g.radius,g.length,8,16),tube:g=>new T.TubeGeometry(new T.CatmullRomCurve3(g.points.map(p=>new T.Vector3(...p))),g.segments,g.radius,8,false)
};
// Bounded depth-aware screen-space defocus: eight taps with foreground depth rejection.
function makeCinemaPass(renderer){
 const target=new T.WebGLRenderTarget(1,1,{depthBuffer:true});target.depthTexture=new T.DepthTexture(1,1);const scene=new T.Scene(),camera=new T.Camera();
 const material=new T.ShaderMaterial({depthTest:false,depthWrite:false,toneMapped:true,uniforms:{colorTex:{value:target.texture},depthTex:{value:target.depthTexture},pixel:{value:new T.Vector2()},nearFar:{value:new T.Vector2()},focus:{value:8},aperture:{value:0},vignette:{value:0}},vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}',fragmentShader:`
 varying vec2 vUv;uniform sampler2D colorTex,depthTex;uniform vec2 pixel,nearFar;uniform float focus,aperture,vignette;
 float z(vec2 p){float d=texture2D(depthTex,p).r;return nearFar.x*nearFar.y/(nearFar.y-d*(nearFar.y-nearFar.x));}
 void main(){float depth=z(vUv),radius=clamp(abs(depth-focus)/max(depth,.1)*aperture*14.,0.,9.);vec3 c=texture2D(colorTex,vUv).rgb;float total=1.;
 for(int i=0;i<8;i++){float a=float(i)*.785398;vec2 p=clamp(vUv+vec2(cos(a),sin(a))*pixel*radius,vec2(0.),vec2(1.));float w=step(depth*.90,z(p));c+=texture2D(colorTex,p).rgb*w;total+=w;}
 c/=total;float falloff=smoothstep(.25,.72,length(vUv-.5));gl_FragColor=vec4(c*(1.-vignette*.7*falloff),1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 }`});
 const quad=new T.Mesh(new T.PlaneGeometry(2,2),material);quad.frustumCulled=false;scene.add(quad);
 return {render(world,view,f){const w=renderer.domElement.width,h=renderer.domElement.height;if(target.width!==w||target.height!==h)target.setSize(w,h);renderer.setRenderTarget(target);renderer.render(world,view);renderer.setRenderTarget(null);material.uniforms.pixel.value.set(1/w,1/h);material.uniforms.nearFar.value.set(view.near,view.far);for(const k of ['focus','aperture','vignette'])material.uniforms[k].value=f[k];renderer.render(scene,camera)},dispose(){target.dispose();quad.geometry.dispose();material.dispose()}}
}
import {graspProfile,graspState,graspPlacement} from './component-grasp.mjs';
export function makeGeneratedRuntime({mobile=false,assetQuality=mobile?'1024':'2048',onContextLost=()=>{},onContextRestored=()=>{}}={}){
 const renderer=new T.WebGLRenderer({antialias:!mobile,preserveDrawingBuffer:false,powerPreference:mobile?'low-power':'high-performance'});renderer.setPixelRatio(1);renderer.outputColorSpace=T.SRGBColorSpace;renderer.shadowMap.type=T.PCFSoftShadowMap;let lost=false,disposed=false;const canvas=renderer.domElement;const contextLost=e=>{e.preventDefault();lost=true;onContextLost()};const contextRestored=()=>{lost=false;onContextRestored()};canvas.addEventListener('webglcontextlost',contextLost);canvas.addEventListener('webglcontextrestored',contextRestored);
 const scene=new T.Scene(), camera=new T.PerspectiveCamera(40,16/9,.05,150), root=new T.Group();
 scene.add(root,new T.HemisphereLight(0xffffff,0x8495ae,2.5));const fill=new T.DirectionalLight(0xffecd7,1.65);scene.add(fill,fill.target);const ambient=new T.AmbientLight(0xffffff,.32);scene.add(ambient);
 const light=new T.DirectionalLight(0xffffff,3);light.position.set(5,8,6);light.shadow.mapSize.set(1024,1024);Object.assign(light.shadow.camera,{left:-10,right:10,top:10,bottom:-10,near:.1,far:40});light.shadow.bias=-.0005;light.shadow.normalBias=.025;scene.add(light);
 const rim=new T.DirectionalLight(0x77bcff,1.2);rim.position.set(-5,2,-6);scene.add(rim);
 let input=null,ir=null,presenter=null,activePresenter=null,assetVersion=-1;const meshes=new Map();let cameraTarget=new T.Vector3();
 const passes=new Map();let ink=null,cinema=null;let fastPreview=mobile;
 function passMaterial(mode,id,index){const key=mode+':'+(mode==='id'?id:'');if(passes.has(key))return passes.get(key);let m;if(mode==='normal')m=new T.MeshNormalMaterial();else if(mode==='depth')m=linearDepthMaterial(camera.far);else if(mode==='wire')m=new T.MeshBasicMaterial({color:0x96e8ff,wireframe:true});else if(mode==='lighting')m=new T.MeshStandardMaterial({color:0xffffff,roughness:.8});else if(mode==='id')m=idMaterial(id);else throw Error('Unknown render pass');passes.set(key,m);return m;}
 function clearPasses(){for(const m of passes.values())m.dispose();passes.clear()}
 function clear(){clearPasses();for(const m of meshes.values()){m.geometry.dispose();m.material.dispose()}meshes.clear();root.clear()}
 function init(raw){const next=validateScene(raw);clear();ir=next;input=raw;scene.background=new T.Color(ir.background);
  for(const o of ir.objects){const m=new T.Mesh(geometry[o.shape](o.geometry),new T.MeshStandardMaterial({color:o.color,opacity:o.opacity,transparent:o.opacity<1,depthWrite:o.opacity>=1,metalness:o.metalness,roughness:o.roughness}));m.name=o.name;m.castShadow=o.opacity>=.9;m.receiveShadow=true;meshes.set(o.id,m);root.add(m)}
  for(const o of ir.objects)if(o.parent)meshes.get(o.parent).add(meshes.get(o.id));
 }
 const referenceFrames=new WeakMap();function referenceObjects(raw){let frame=referenceFrames.get(raw);if(!frame){frame=evaluateObjects(raw,0);referenceFrames.set(raw,frame)}return frame}
 function seek(t,livePresenter=null,actorLayer=null){if(!ir)throw Error('Scene not initialized');t=Math.max(0,Math.min(ir.duration,t));const target=new T.Vector3(...ir.camera.target);
  for(const [id,pose] of evaluateObjects(ir,t)){const m=meshes.get(id);m.position.set(...pose.position);m.rotation.set(...pose.rotation);m.scale.set(...pose.scale);m.material.opacity=pose.opacity;m.material.transparent=pose.opacity<1;m.material.depthWrite=pose.opacity>=1}
  activePresenter=actorLayer?.ir.presenter??ir.presenter??null;
  if(activePresenter){if(!presenter)throw Error('大A模型尚未准备');if(!presenter.root.parent)root.add(presenter.root);root.updateMatrixWorld(true);
   const p=activePresenter,at=actorLayer?Math.max(0,Math.min(actorLayer.ir.duration,actorLayer.time)):t;
   const actorObjects=actorLayer?evaluateObjects(actorLayer.ir,at):null;
   const position=id=>actorObjects?actorObjects.get(id).position:meshes.get(id).getWorldPosition(new T.Vector3()).toArray();
   const targets=Object.fromEntries(Object.entries(p.targets??{}).map(([key,id])=>[key,position(id)]));
   const layers=actorLayer?.layers;
   if(layers?.length>1&&!livePresenter){presenter.poseLayers(layers.map(l=>{const config=l.ir.presenter,tt=Math.max(0,Math.min(l.ir.duration,l.time)),objects=evaluateObjects(l.ir,tt),pos=id=>objects.get(id).position,reference=l.mode==='add'?referenceObjects(l.ir):null;return {config,time:tt,target:pos(config.target),targets:Object.fromEntries(Object.entries(config.targets??{}).map(([key,id])=>[key,pos(id)])),referenceTarget:reference?.get(config.target)?.position,referenceTargets:reference?Object.fromEntries(Object.entries(config.targets??{}).map(([key,id])=>[key,reference.get(id).position])):null,weight:l.weight,mode:l.mode,mask:l.mask,boneWeights:l.boneWeights}}))}else presenter.pose(livePresenter?{...p,take:[livePresenter]}:p,at,position(p.target),targets);
   if(p.grasps?.length){for(const e of p.grasps){const m=meshes.get(e.object);if(m)m.position.fromArray(graspPlacement(p.grasps,e.object,at,m.position.toArray()))}const event=graspState(p.grasps,at),m=event&&meshes.get(event.object);if(m&&event&&!targets[event.side+'Hand']){const origin=m.position.toArray(),profile=graspProfile(event.type,m.scale.toArray(),p.height),contact=presenter.graspFrame(event,profile,origin);if(contact){const base=event.phase==='release'?new T.Vector3(...event.place):new T.Vector3(...origin);m.position.copy(base.lerp(contact.point,event.attach));m.quaternion.slerp(contact.rotation,event.attach)}}}
  }else if(presenter?.root.parent)presenter.root.removeFromParent();
  camera.position.set(...ir.camera.position);camera.fov=ir.camera.fov;
  for(const tr of ir.tracks){if(tr.object!=='@camera')continue;const v=sample(tr.keys,t);(tr.property==='target'?target:camera.position).set(...v)}
  if(activePresenter&&presenter?.diagnostics&&ir.camera.follow&&ir.camera.follow!=='off'){const actor=new T.Vector3(...presenter.diagnostics.rootPosition),base=new T.Vector3(...activePresenter.position),delta=actor.clone().sub(base);camera.position.add(delta);target.add(delta);if(ir.camera.follow==='compose'){const center=actor.clone().add(new T.Vector3(0,activePresenter.height*.53,0));target.lerp(center,.65);camera.position.y=Math.max(camera.position.y,center.y+.3)}}
  if(camera.position.distanceTo(target)<.05)camera.position.z+=.1;cameraTarget.copy(target);camera.lookAt(target);camera.updateProjectionMatrix();
 }
 function resize(w,h){if(renderer.domElement.width!==w||renderer.domElement.height!==h){renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix()}}
 function diagnostic(mode,target=null){const old=scene.background,originals=[];try{renderer.setRenderTarget(target);scene.background=new T.Color(0x000000);let i=0;for(const [id,m] of meshes){originals.push([m,m.material,m.visible]);m.visible=m.material.opacity>.015;m.material=passMaterial(mode,id,i++)}if(activePresenter&&presenter){for(const m of presenter.skins){originals.push([m,m.material,m.visible]);m.material=passMaterial(mode,'@alan-presenter',i++);}}renderer.render(scene,camera)}finally{renderer.setRenderTarget(null);scene.background=old;for(const [m,material,visible] of originals){m.material=material;m.visible=visible}}}
 function renderFrame(t,mode='beauty',orbit=null,livePresenter=null,actorLayer=null){if(disposed||lost||renderer.getContext().isContextLost())throw Error('WebGL context lost');seek(t,livePresenter,actorLayer);const recorded=activePresenter?.cameraOrbit?sample(activePresenter.cameraOrbit,actorLayer?.time??t):null;if(recorded)orbit={...orbit,yaw:recorded[0]+(orbit?.yaw??0),pitch:recorded[1]+(orbit?.pitch??0),zoom:recorded[2]*(orbit?.zoom??1)};if(orbit?.hand&&presenter?.diagnostics){const list=presenter.diagnostics.bones??[],wrist=list.find(b=>b.name===orbit.hand+'Hand'),middle=list.find(b=>b.name===orbit.hand+'HandMiddle2');if(wrist&&middle){const center=new T.Vector3(...wrist.position).lerp(new T.Vector3(...middle.position),.7),offset=camera.position.clone().sub(cameraTarget).normalize();cameraTarget.copy(center);camera.position.copy(center).addScaledVector(offset,Math.max(.32,activePresenter.height*.28));camera.lookAt(center);camera.updateProjectionMatrix()}}if(orbit){const target=cameraTarget.clone();const offset=camera.position.clone().sub(target);const spherical=new T.Spherical().setFromVector3(offset);spherical.theta+=orbit.yaw;spherical.phi=T.MathUtils.clamp(spherical.phi+orbit.pitch,.05,Math.PI-.05);spherical.radius*=orbit.zoom;camera.position.copy(target).add(new T.Vector3().setFromSpherical(spherical));camera.lookAt(target)}fill.position.copy(camera.position).sub(cameraTarget).normalize().multiplyScalar(8).add(cameraTarget);fill.target.position.copy(cameraTarget);if(mode==='beauty'){const f=ir.cinema,shadows=!!f?.shadow&&!fastPreview;renderer.shadowMap.enabled=shadows;light.castShadow=shadows;renderer.toneMapping=f&&!fastPreview?T.ACESFilmicToneMapping:T.NoToneMapping;renderer.toneMappingExposure=f?.exposure??1;if(f&&!fastPreview&&(f.aperture>0||f.vignette>0)){cinema??=makeCinemaPass(renderer);cinema.render(scene,camera,f)}else renderer.render(scene,camera);return renderer.domElement}if(mode==='ink'){renderer.shadowMap.enabled=false;ink??=makeInkPipeline(renderer);ink.render(renderer.domElement.width,renderer.domElement.height,diagnostic);return renderer.domElement}renderer.shadowMap.enabled=false;diagnostic(mode);return renderer.domElement}
 const raycaster=new T.Raycaster();
 function pick(x,y){if(!ir)return null;scene.updateMatrixWorld(true);camera.updateMatrixWorld(true);raycaster.setFromCamera(new T.Vector2(x*2-1,1-y*2),camera);const eligible=[...meshes.values()].filter(m=>m.material.opacity>.015);const hit=raycaster.intersectObjects(eligible,false)[0];if(!hit)return null;for(const [id,m] of meshes)if(m===hit.object)return id;return null}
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
 function objectBounds(id){const m=meshes.get(id);if(!m||m.material.opacity<.015)return null;m.updateWorldMatrix(true,false);camera.updateMatrixWorld(true);m.geometry.computeBoundingBox();const b=m.geometry.boundingBox;if(!b)return null;const points=[];for(const x of [b.min.x,b.max.x])for(const y of [b.min.y,b.max.y])for(const z of [b.min.z,b.max.z]){const p=new T.Vector3(x,y,z).applyMatrix4(m.matrixWorld).project(camera);if(p.z>=-1&&p.z<=1)points.push(p)}if(!points.length)return null;return {left:(Math.min(...points.map(p=>p.x))+1)/2,right:(Math.max(...points.map(p=>p.x))+1)/2,top:(1-Math.max(...points.map(p=>p.y)))/2,bottom:(1-Math.min(...points.map(p=>p.y)))/2}}
 function projectLabels(){if(!ir)return [];const result=[];for(const l of ir.labels){const mesh=meshes.get(l.object);if(mesh.material.opacity<.1)continue;const p=mesh.getWorldPosition(new T.Vector3()).project(camera);if(p.z>=-1&&p.z<=1&&Math.abs(p.x)<=1&&Math.abs(p.y)<=1)result.push({text:l.text,x:(p.x+1)/2,y:(1-p.y)/2})}return result}
 return {async analyzeFeet(raw,start=0,end=raw.duration){const p=createPresenter(await loadAlan(assetQuality)),rows=[];try{const from=Math.max(0,start),to=Math.min(raw.duration,end);for(let i=0;i<=Math.ceil((to-from)*10);i++){const t=Math.min(to,from+i/10),objects=evaluateObjects(raw,t),config=raw.presenter,pos=id=>objects.get(id).position;const d=p.pose(config,t,pos(config.target),Object.fromEntries(Object.entries(config.targets??{}).map(([k,id])=>[k,pos(id)])));rows.push({time:t,feet:structuredClone(d.footSlip)});if(i%10===0)await new Promise(r=>setTimeout(r,0))}return rows}finally{p.dispose()}},async prepare(raw){if(raw.presenter&&(!presenter||assetVersion!==presenterAssetRevision())){const revision=presenterAssetRevision(),gltf=await loadAlan(assetQuality);if(disposed)throw Error('Preview renderer disposed during asset load');if(revision!==presenterAssetRevision())throw Error('Presenter asset changed during load');if(!presenter||assetVersion!==revision){presenter?.dispose();presenter=createPresenter(gltf);assetVersion=revision}}},setFastPreview(v){v=!!v;if(v===fastPreview)return;fastPreview=v;if(fastPreview){cinema?.dispose();cinema=null}},get contextLost(){return lost||renderer.getContext().isContextLost()},get stats(){return {assetQuality,geometries:renderer.info.memory.geometries,textures:renderer.info.memory.textures,programs:renderer.info.programs?.length??0,drawCalls:renderer.info.render.calls,triangles:renderer.info.render.triangles,fastPreview}},get presenterDiagnostics(){return activePresenter?presenter?.diagnostics:null},init,seek,resize,renderFrame,projectLabels,pick,objectBounds,transformAxes,presenterControls,presenterSkeleton,presenterBones,unprojectControl,serialize:()=>ir?structuredClone(ir):null,render(raw,t,w,h,mode='beauty',orbit=null,livePresenter=null,actorLayer=null){if(input!==raw)init(raw);resize(w,h);return renderFrame(t,mode,orbit,livePresenter,actorLayer)},dispose(){if(disposed)return;disposed=true;canvas.removeEventListener('webglcontextlost',contextLost);canvas.removeEventListener('webglcontextrestored',contextRestored);clear();presenter?.dispose();presenter=null;ink?.dispose();cinema?.dispose();light.shadow.dispose();renderer.dispose();renderer.forceContextLoss();ir=null;input=null}};
}
export function generatedOverlay(g,ir,t,w,h,labels=[]){
 t=Math.max(0,Math.min(ir.duration,t));const f=Math.max(13,Math.round(w*.018));
 g.save();g.fillStyle='#071426d9';g.fillRect(w*.02,h*.02,w*.96,h*.12);g.fillStyle='#e8f5ff';g.font='bold '+Math.round(w*.028)+'px sans-serif';g.fillText(ir.title,w*.04,h*.075,w*.92);
 g.font=f+'px sans-serif';g.fillStyle='#a6d4f1';g.fillText('科学示意 · 未经专家审核',w*.04,h*.115,w*.92);
 const labelWidth=w*.23;labels.forEach((l,i)=>{const x=l.x*w,y=l.y*h,right=i%2===0,tx=right?w*.73:w*.04,ty=h*(.22+Math.floor(i/2)*.10);g.strokeStyle='#93ddff';g.lineWidth=Math.max(1,w/1000);g.beginPath();g.moveTo(x,y);g.lineTo(right?tx:tx+labelWidth,ty);g.stroke();g.fillStyle='#93ddff';g.beginPath();g.arc(x,y,Math.max(2,w*.002),0,Math.PI*2);g.fill();g.fillStyle='#081626e8';g.fillRect(tx,ty-f,labelWidth,f*1.5);g.fillStyle='#d7f4ff';g.fillText(l.text,tx+4,ty,labelWidth-8)});
 const caption=ir.captions.filter(c=>c.start<=t&&t<c.end).map(c=>c.text).join(' / ');
 if(caption){g.fillStyle='#071426dc';g.fillRect(w*.02,h*.87,w*.96,h*.09);g.fillStyle='#fff';g.fillText(caption,w*.04,h*.925,w*.92)}
 ir.signals.forEach((s,i)=>{const width=w*.28,height=h*.13,x=w*.035+i*w*.31,y=h*(ir.electrical?.65:.72);const vals=s.samples.map(k=>k.value),min=Math.min(...vals),span=Math.max(1e-12,Math.max(...vals)-min);g.fillStyle='#071426d9';g.fillRect(x-6,y-f-7,width+12,height+f+12);g.fillStyle=s.color;g.fillText(s.name+' '+sample(s.samples,t).toPrecision(3),x,y-5,width);g.strokeStyle=s.color;g.lineWidth=2;g.beginPath();s.samples.forEach((k,j)=>{const px=x+k.time/ir.duration*width,py=y+height*(1-(k.value-min)/span);j?g.lineTo(px,py):g.moveTo(px,py)});g.stroke();g.fillStyle='#fff';g.fillRect(x+t/ir.duration*width,y,1,height)});
 g.restore();
}
