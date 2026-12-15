import {v11Body} from './v11-portrait-material.mjs';
import * as T from 'three';
import {evaluateObjects} from './scene-ir.mjs';
import {isReconstructedAlan} from './presenter-finish.mjs';
import {createPortraitSurfaces} from './face-pro-surfaces.js';
import {makeStudioEnvironment} from './pbr-materials.js';

// Feature targets live in the approved 1 m Alan rest space, never screen
// coordinates. Track the true Head transform instead of moving or scaling a
// detached face. The paired lens uses identical spatial units and distance.
const landmarks=Object.freeze({
 eyes:[.758,.097,.115,.216],brows:[.782,.095,.102,.216],
 nose:[.729,.114,.100,.112],mouth:[.684,.105,.115,.143]
});
export const portraitFeatures=Object.freeze(['face',...Object.keys(landmarks)]);
const mounts=new WeakMap();
function aimAtFeature(actor,out,h,heading,head,[y,z]){
 if(!mounts.has(actor)){
  let mount=null;
  for(const skin of actor.skins??[]){
   const sk=skin.skeleton;
   const i=sk?.bones.findIndex(b=>b.name.replace(/^mixamorig[:_]?/,'')==='Head')??-1;
   if(i>=0&&sk.boneInverses[i]&&skin.bindMatrix){
    mount={head:sk.bones[i],rest:sk.boneInverses[i].clone().multiply(skin.bindMatrix)};
    break;
   }
  }
  mounts.set(actor,mount);
 }
 const mount=mounts.get(actor);
 if(mount)out.set(0,y,z).applyMatrix4(mount.rest).applyMatrix4(mount.head.matrixWorld);
 else out.set(head[0]+h*z*Math.sin(heading),head[1]+h*(y-.65),head[2]+h*z*Math.cos(heading));
}

// Shared lens for the review picker and the isolated portrait. Its target
// follows the live Head translation without cancelling authored nods and gaze.
export function frameFace(camera,focus,presenter,h,card=false,yaw=0,pitch=0,zoom=1,feature='face'){
 const heading=presenter.root.rotation.y;
 const head=presenter.diagnostics.bones.find(b=>b.name==='Head').position;
 focus.fromArray(head);
 focus.x+=h*.055*Math.sin(heading);focus.z+=h*.055*Math.cos(heading);
 // Leave crown/button headroom at profile in square contact sheets too.
 focus.y+=h*(card?.140:.087);
 camera.fov=24;
 const extent=h*(card?.455:.601)*Math.max(1,.86/camera.aspect)/zoom;
 const radius=.5*extent/Math.tan(camera.fov*Math.PI/360);
 const detail=!card&&typeof feature==='string'&&Object.hasOwn(landmarks,feature)?landmarks[feature]:null;
 // Crop optically instead of pushing the camera through the face in a
 // profile/zoom combination. Narrow phone split views fit the pair of eyes.
 const distance=detail?1.4*h:radius;
 if(detail){
  aimAtFeature(presenter,focus,h,heading,head,detail);
  const crop=h*Math.max(detail[2],detail[3]/camera.aspect)/zoom;
  camera.fov=360/Math.PI*Math.atan(.5*crop/distance);
 }
 camera.position.setFromSphericalCoords(distance,Math.PI*.5+pitch,heading+yaw).add(focus);
 camera.lookAt(focus);camera.updateProjectionMatrix();
}

// Out-of-focus lab lighting, generated locally. The walls carry no actor,
// expression, text, reference image or project media.
function studioWall(){
 const bg=document.createElement('canvas');bg.width=512;bg.height=312;
 const ctx=bg.getContext('2d'),g=ctx.createRadialGradient(244,184,24,244,184,304);
 g.addColorStop(0,'#496389');g.addColorStop(.5,'#203f61');g.addColorStop(1,'#0b1927');
 ctx.fillStyle=g;ctx.fillRect(0,0,512,312);
 const blur='filter' in ctx;
 if(blur)ctx.filter='blur(6px)';
 const strip=(x,y,w,h,color)=>{ctx.fillStyle=color;ctx.fillRect(x,y,w,h)};
 for(const [x,y,w,h] of [[24,95,160,115],[342,80,155,112],[69,195,85,71],[175,117,120,77]]){
  strip(x-9,y-9,w+18,h+18,'#0a203a');
  strip(x,y,w,h,'#17466c');
  strip(x+8,y+6,w*.56,h*.54,'#276b9d');
  strip(x+10,y+8,w*.31,h*.49,'#359bea');
  strip(x+w*.75,y+14,w*.16,9,'#3e8bcb');
  for(let i=0;i<3;i++)strip(x+24,y+h-25+i*9,w*.46,3,'#54b6dc');
 }
 strip(0,253,512,14,'#10243c');strip(0,244,512,6,'#4399c4');
 strip(140,2,250,5,'#29b5fc');strip(0,36,302,4,'#8f939e');
 strip(0,0,512,312,'rgba(7,20,39,.24)');
 let wall=bg;
 if(!blur){
  // Some mobile Canvas implementations have no filter support. A small
  // bilinearly sampled light field keeps the studio behind the focal plane.
  wall=document.createElement('canvas');wall.width=42;wall.height=26;
  wall.getContext('2d').drawImage(bg,0,0,wall.width,wall.height);
 }
 const map=new T.CanvasTexture(wall);map.colorSpace=T.SRGBColorSpace;map.wrapS=T.MirroredRepeatWrapping;
 return map;
}

// The mobile and desktop lens share a compact linear-HDR strip-light rig.
// A 256x128 radiance map yields a 64px PMREM cube instead of allocating a
// full 256px studio room for a small iris reflection. Never baked into skin.
function faceReflections(renderer){
 const w=256,h=128,px=new Uint16Array(w*h*4);
 for(let y=0,i=0;y<h;y++){
  const v=(y+.5)/h,sky=.14+.27*v;
  for(let x=0;x<w;x++){
   const u=(x+.5)/w;
   const key=u>.8&&u<.87&&v>.56&&v<.85?3.8:0;
   const rim=(u>.13&&u<.23||u>.37&&u<.42)&&v>.47&&v<.79?4.1:0;
   const top=v>.80&&v<.86 ? .64 : 0;
   px[i++]=T.DataUtils.toHalfFloat(sky+key+rim*.48+top);
   px[i++]=T.DataUtils.toHalfFloat(sky+key*.96+rim*.78+top);
   px[i++]=T.DataUtils.toHalfFloat(sky*1.2+key*.93+rim+top);
   px[i++]=T.DataUtils.toHalfFloat(1);
  }
 }
 const map=new T.DataTexture(px,w,h,T.RGBAFormat,T.HalfFloatType);
 map.mapping=T.EquirectangularReflectionMapping;map.needsUpdate=true;
 try{return makeStudioEnvironment(renderer,map)}finally{map.dispose()}
}

// One tight, reusable depth pass. Brim, brows and moving eyelids cast onto
// the actual face. A static camera orbit/zoom reuses the pose's shadow map.
// The review light and the receiver flags never carry back into the editor.
export function portraitShadow(key){
 const direction=key.position.clone().normalize();
 const subjects=new WeakMap(),shadow=key.shadow,receivers=[],excluded=[];
 let previous=null,time=-1,actor=null,height=0,uncapped=false;
 shadow.mapSize.set(512,512);shadow.autoUpdate=false;
 shadow.intensity=.37;shadow.bias=-.00043;
 function enable(presenter,ir,t){
  // Wardrobe variants (notably swept hair) attach a skinned child on
  // first use. Rebuild only when the set grows/shrinks; a fresh stamp
  // invalidates the depth map even on a paused, otherwise identical IR.
  if(subjects.get(presenter)?.skinCount!==presenter.skins.length){
   const meshes=[];
   if(presenter.skins.some(isReconstructedAlan)){
    presenter.root.traverse(o=>{if(o.isMesh)meshes.push(o)});
   }
   subjects.set(presenter,{meshes,stamp:{},skinCount:presenter.skins.length});
  }
  const {meshes,stamp}=subjects.get(presenter);
  if(!meshes.length){previous=actor=null;return false}
  const h=ir.presenter.height;
  if(h!==height){
   const extent=h*.34;
   Object.assign(shadow.camera,{left:-extent,right:extent,bottom:-extent,top:extent,near:h*.1,far:h*2.6});
   shadow.camera.updateProjectionMatrix();shadow.normalBias=.0018*h;
  }
  const off=v11Body(presenter)?.userData?.alanCapHidden===true;
  if(previous!==ir||time!==t||actor!==stamp||height!==h||off!==uncapped){
   uncapped=off;
   shadow.needsUpdate=true;previous=ir;actor=stamp;time=t;height=h;
  }
  key.position.copy(direction).multiplyScalar(1.55*h);key.castShadow=true;
  for(const mesh of meshes){
   if(!mesh.receiveShadow){mesh.receiveShadow=true;receivers.push(mesh)}
   // Keep small iris, glint, tooth and eyelash surfaces out of the caster
   // set. Their narrow coplanar layers must not shadow each other.
   if(mesh.castShadow&&!isReconstructedAlan(mesh)&&!/^Alan_Lid(Upper|Lower)_[LR]$/.test(mesh.name)){
    mesh.castShadow=false;excluded.push(mesh);
   }
  }
  return true;
 }
 function restore(){
  for(const mesh of receivers)mesh.receiveShadow=false;
  for(const mesh of excluded)mesh.castShadow=true;
  receivers.length=excluded.length=0;key.castShadow=false;
 }
 return {enable,restore,dispose(){shadow.dispose();previous=null;actor=null}};
}

// A head-following portrait lens, not a replacement scene or rig. The same
// actor, face drivers, animated IK targets and actual visemes as the editor
// are evaluated at clip-local time. Only framing and light are isolated.
export function createFacePass(renderer){
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(24,1,.01,60);
 const viewport=new T.Vector4(),scissor=new T.Vector4(),focus=new T.Vector3();
 const surfaces=createPortraitSurfaces();
 const wall=studioWall(),lights=new T.Group();scene.add(lights);
 function softbox(color,power,x,y,z){
  const light=new T.DirectionalLight(color,power);
  light.position.set(x,y,z);lights.add(light,light.target);return light;
 }
 const key=softbox(0xffdfd4,2.21,-1.35,1.52,2.2),shade=portraitShadow(key);
 const fill=softbox(0xcddcff,.97,2.31,1.27,1.05);
 const rim=softbox(0x7bddff,2.5,1.34,1.22,-1.9);
 // Keep colored laboratory lights off the skin of the review bust. These
 // lights belong to this pass only; the production scene stays authored.
 let neutral=false;
 function portraitLighting(v11){
  if(v11===neutral)return;
  neutral=v11;
  key.color.setHex(v11?0xffe6d9:0xffdfd4);
  key.intensity=v11?2.72:2.21;
  fill.color.setHex(v11?0xe0e7ff:0xcddcff);
  rim.color.setHex(v11?0xe0dfff:0x7bddff);
  fill.intensity=v11 ? .90 : .97;
  rim.intensity=v11?2.35:2.5;
  ambient.intensity=v11 ? .88 : 1.12;
 }
 const ambient=new T.HemisphereLight(0xe0eeff,0x958baa,1.12);
 scene.add(ambient);
 // Soft studio reflection in the real wet iris, with the existing physical
 // skin/lid materials intact. Unavailable HDR is not a reason to hide Alan.
 let env;
 try{
  env=faceReflections(renderer);
  scene.environment=env.texture;scene.environmentIntensity=.33;
 }catch{scene.environment=null}
 const bg=document.createElement('canvas');bg.width=bg.height=256;
 const ctx=bg.getContext('2d'),g=ctx.createRadialGradient(130,156,16,127,128,188);
 g.addColorStop(0,'#335e88');g.addColorStop(.52,'#1a3857');g.addColorStop(1,'#09182d');
 ctx.fillStyle=g;ctx.fillRect(0,0,256,256);
 const backdrop=new T.CanvasTexture(bg);backdrop.colorSpace=T.SRGBColorSpace;scene.background=backdrop;
 function render(presenter,ir,time,width,height,{yaw=0,pitch=0,zoom=1,card=false,focus:feature='face',panX=0,panY=0,matchedLighting=false}){
  const parent=presenter.root.parent,canvas=renderer.domElement;
  renderer.getViewport(viewport);renderer.getScissor(scissor);
  const test=renderer.getScissorTest(),shadows=renderer.shadowMap.enabled,
   tone=renderer.toneMapping,exposure=renderer.toneMappingExposure;
  try{
   const p=ir.presenter,objects=evaluateObjects(ir,time),at=id=>objects.get(id).position;
   const targets=Object.fromEntries(Object.entries(p.targets??{}).map(([key,id])=>[key,at(id)]));
   scene.add(presenter.root);
   const pose=presenter.pose(p,time,at(p.target),targets);
   camera.aspect=width/height;
   if(panX||panY)camera.setViewOffset(width,height,-width*panX,-height*panY,width,height);
   else camera.clearViewOffset();
   frameFace(camera,focus,presenter,p.height,card,yaw,pitch,zoom,feature);
   const v11=!!v11Body(presenter);
   portraitLighting(v11||matchedLighting);
   scene.background=card||v11||matchedLighting?backdrop:wall;
   wall.offset.x=.1+Math.sin(yaw)*.16;wall.repeat.x=.83;
   renderer.setScissorTest(true);renderer.setScissor(0,0,width,height);renderer.setViewport(0,0,width,height);
   renderer.shadowMap.enabled=shade.enable(presenter,ir,time);
   // Follow the speaker across the stage. Keep the lights anchored to the
   // body during a full turn, not to an orbiting inspection camera.
   // Keep the centre of the shadow map fixed on the original head frame
   // when switching inspection regions without changing the pose.
   if(!card&&feature!=='face'){
    const heading=presenter.root.rotation.y;
    lights.position.fromArray(pose.bones.find(b=>b.name==='Head').position);
    lights.position.x+=p.height*.055*Math.sin(heading);
    lights.position.z+=p.height*.055*Math.cos(heading);
    lights.position.y+=p.height*.087;
   }else lights.position.copy(focus);
   lights.rotation.y=scene.environmentRotation.y=renderer.shadowMap.enabled?presenter.root.rotation.y:0;
   renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.11;
   surfaces.enable(presenter);
   renderer.render(scene,camera);
   return {canvas,pose};
  }finally{
   surfaces.restore();shade.restore();
   if(parent)parent.add(presenter.root);else presenter.root.removeFromParent();
   renderer.shadowMap.enabled=shadows;renderer.toneMapping=tone;renderer.toneMappingExposure=exposure;
   renderer.setViewport(viewport);renderer.setScissor(scissor);renderer.setScissorTest(test);
  }
 }
 return {render,dispose(){surfaces.dispose();shade.dispose();env?.dispose();backdrop.dispose();wall.dispose();scene.clear()}};
}
