import * as T from 'three'
import {createInteraction} from '../../packages/alan-character-interaction/index.mjs'
import {jointHandles} from './joint-handles.mjs'
import {OrbitControls} from 'three/addons/controls/OrbitControls.js'
import {makeStudioEnvironment} from '../../src/pbr-materials.js'

const angles={front:0,quarter:-Math.PI/4,side:-Math.PI/2,back:Math.PI}
const lamps={
 studio:[0xfff0e2,2.55,0xc7dfff,1.02,0x9fcdff,1.82,1.55,.4],
 soft:[0xffd6ad,2.74,0xffeacc,1.05,0xffdaad,1.32,1.38,.33],
 film:[0xffe8dc,2.02,0x949dff,.71,0x58cdff,3.7,1.09,.24]
}
export const defaultLight=()=>({preset:'studio',exposure:1.06,background:'studio',shadow:true})
export function safeLight(input){
 const s=defaultLight()
 if(Object.hasOwn(lamps,input?.preset))s.preset=input.preset
 if(['studio','slate','paper','transparent'].includes(input?.background))s.background=input.background
 if(Number.isFinite(input?.exposure))s.exposure=T.MathUtils.clamp(input.exposure,.4,1.6)
 if(typeof input?.shadow==='boolean')s.shadow=input.shadow
 return s
}
const backgrounds={slate:['#334f69','#142033'],studio:['#88a7bf','#334d68'],paper:['#ffffff','#c6cdd5']}

function shadowMesh(){
 // Analytic, continuously weighted by the real ankle heights. No second renderer.
 const material=new T.ShaderMaterial({transparent:true,depthWrite:false,
  uniforms:{strength:{value:0}},
  vertexShader:'varying vec2 uv0; void main(){uv0=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
  fragmentShader:'varying vec2 uv0;uniform float strength; void main(){vec2 p=2.*uv0-1.;gl_FragColor=vec4(.025,.047,.083,pow(max(0.,1.-dot(p,p)),2.)*strength);}'})
 const mesh=new T.Mesh(new T.PlaneGeometry(),material)
 mesh.rotation.x=-Math.PI/2;mesh.renderOrder=4
 return mesh
}

export function createStage({canvas,actor,onFrame,onError,onAngle,onJoint,rigCallbacks,getScene,onProp,onContact,getPreviewRate=()=>1}){
 const renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true,powerPreference:'high-performance'})
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(23,1,.01,50)
 const orbit=new OrbitControls(camera,canvas)
 const hemi=new T.HemisphereLight(0xffffff,0x8799b2),ambient=new T.AmbientLight(0xffffff,.28)
 const lamps3=[[1.3,2.6,1.7],[-1.8,1.05,1.6],[-.4,1.4,-1.8]].map(([x,y,z])=>{
  const light=new T.DirectionalLight();light.position.set(x,y+.5,z);light.target.position.y=.5
  scene.add(light,light.target);return light
 })
 const shadows=[shadowMesh(),shadowMesh(),shadowMesh()]
 const marker=new T.Mesh(new T.SphereGeometry(.015,12,8),new T.MeshBasicMaterial({color:0x65fff2,depthTest:false,transparent:true}))
 marker.renderOrder=11;marker.visible=false
 scene.add(hemi,ambient,actor.root,...shadows,marker)
 renderer.toneMapping=T.ACESFilmicToneMapping
 renderer.setClearColor(0,0)
 let environment
 try{environment=makeStudioEnvironment(renderer,null,true);scene.environment=environment.texture}catch{ /* Hardware limits can still support direct light. */ }
 const center=new T.Vector3(),follow=new T.Vector3(),offset=new T.Vector3(),world=new T.Vector3()
 let angle='front',portrait=false,light=defaultLight(),focusBone='',skeleton,helperModel,rig=false
 let frame=0,prev=0,disposed=false,suspended=false,auto=false,adjusting=false,needsSize=true
 let lastWidth=0,lastHeight=0,paused=false,resolution='auto'
 const schedule=()=>{if(!disposed&&!frame&&!suspended&&!document.hidden)frame=requestAnimationFrame(tick)}
 const fixtures=createInteraction(scene,actor)
 const raycaster=new T.Raycaster(),pickPoint=new T.Vector2()
 const updateProps=state=>{
  const diagnostics=fixtures.update(getScene(),state.time)
  onContact(diagnostics,state)
 }
 const handles=jointHandles({canvas,camera,actor,schedule,...rigCallbacks})
 const lightSetup=s=>{
  light=safeLight(s)
  const values=lamps[light.preset]
  lamps3.forEach((l,i)=>{l.color.setHex(values[i*2]);l.intensity=values[i*2+1]})
  hemi.intensity=values[6];scene.environmentIntensity=values[7]
  renderer.toneMappingExposure=light.exposure
  canvas.parentElement.dataset.bg=light.background
  schedule()
 }
 const floor=()=>{
  actor.rigRoot.getWorldPosition(center);center.y=0
  offset.subVectors(center,follow);orbit.target.add(offset);camera.position.add(offset);follow.copy(center)
  const body=shadows[0];body.position.copy(center);body.scale.set(.92,.47,1);body.material.uniforms.strength.value=.34
  for(const [i,side] of ['LeftFoot','RightFoot'].entries()){
   const p=actor.bones.get(side),sm=shadows[i+1]
   if(!p){sm.material.uniforms.strength.value=0;continue}
   const pos=p.getWorldPosition(world)
   sm.position.copy(pos);sm.position.y=.0001;sm.scale.set(.2,.28,1)
   sm.material.uniforms.strength.value=.64*T.MathUtils.clamp(1-(pos.y-.045)/.12,0,1)
  }
  shadows.forEach(s=>{s.visible=light.shadow})
  if(helperModel!==actor.model||!rig){
   if(skeleton){skeleton.removeFromParent();skeleton.dispose();skeleton=null}
   helperModel=actor.model
  }
  if(rig&&!skeleton){
   skeleton=new T.SkeletonHelper(actor.model);skeleton.material.depthTest=false;skeleton.renderOrder=10
   skeleton.material.transparent=true;skeleton.material.opacity=.88;scene.add(skeleton)
  }
  marker.visible=rig&&!!actor.bones.get(focusBone)
  if(marker.visible)actor.bones.get(focusBone).getWorldPosition(marker.position)
 }
 const focus=(name=angle,face=portrait)=>{
  adjusting=true;angle=Object.hasOwn(angles,name)?name:'front';portrait=face
  const waist=face==='waist'
  const a=angles[angle],pad=Math.max(1,(waist?1.32:face?.94:.65)/camera.aspect)
  const distance=(waist ? .47 : face ? .55 : 1.245)*pad/(2*Math.tan(camera.fov*Math.PI/360))
  actor.rigRoot.getWorldPosition(follow);follow.y=0
  orbit.target.copy(follow);orbit.target.y=waist ? .313 : face ? .747 : .495
  camera.position.copy(orbit.target).add(new T.Vector3(Math.sin(a)*distance,face?.013:.19,Math.cos(a)*distance))
  orbit.update();adjusting=false;onAngle(angle,portrait);schedule()
 }
 const resize=()=>{
  const w=Math.max(1,canvas.clientWidth),h=Math.max(1,canvas.clientHeight)
  if(w!==lastWidth||h!==lastHeight){
   lastWidth=w;lastHeight=h;camera.aspect=w/h;camera.updateProjectionMatrix()
   if(angle)focus()
  }
  const dpr=resolution==='economy'?Math.min(1,Math.sqrt(520000/(w*h))):
   resolution==='detail'?Math.min(Math.max(1.5,devicePixelRatio||1),2.5,Math.sqrt(2400000/(w*h))):
   Math.min(devicePixelRatio||1,paused?2.5:1.65,Math.sqrt((paused?1900000:1100000)/(w*h)))
  renderer.setSize(Math.round(w*dpr),Math.round(h*dpr),false)
  needsSize=false
 }
 const tick=now=>{
  frame=0
  try{
   const dt=prev?Math.min(.12,(now-prev)/1000):0
   if(!suspended){
    actor.update(dt*getPreviewRate())
    const state=actor.getState(),running=state.playing||auto
    if(paused===running){paused=!running;needsSize=true}
    if(needsSize)resize()
    floor();updateProps(state)
    if(auto&&dt){offset.copy(camera.position).sub(orbit.target).applyAxisAngle(new T.Vector3(0,1,0),dt*.52);camera.position.copy(orbit.target).add(offset)}
    orbit.update()
    renderer.render(scene,camera)
    handles.update(rig,focusBone)
    canvas.dataset.rendered='true';canvas.dataset.model=state.quality
    onFrame(state,renderer.info.render.triangles)
    prev=running?now:0
    if(running)schedule()
   }
  }catch(err){suspend(true);onError(err)}
 }
 const suspend=value=>{
  suspended=value;orbit.enabled=!value;prev=0
  if(value){cancelAnimationFrame(frame);frame=0}else schedule()
 }
 const visibility=()=>{prev=0;schedule()}
 const lost=e=>{e.preventDefault();suspend(true);onError(Error('图形资源暂时不可用，重试可从本机草稿恢复。'))}
 // Tap targets are projected into CSS pixels so a retina panel has
 // the same picking tolerance as a standard-resolution one.
 let press=null
 const begin=e=>{press=e.isPrimary?[e.clientX,e.clientY]:null}
 const pick=e=>{
  if(!press||suspended||Math.hypot(e.clientX-press[0],e.clientY-press[1])>5)return
  press=null
  const rect=canvas.getBoundingClientRect(),pos=new T.Vector3()
  if(!rig){
   pickPoint.set(2*(e.clientX-rect.left)/rect.width-1,1-2*(e.clientY-rect.top)/rect.height)
   raycaster.setFromCamera(pickPoint,camera)
   const hit=raycaster.intersectObject(fixtures.root,true).find(h=>h.object.userData.propId&&h.object.visible)
   if(hit)onProp(hit.object.userData.propId)
   return
  }
  let selected=null,distance=e.pointerType==='touch'?22:13
  for(const [name,bone] of actor.bones){
   bone.getWorldPosition(pos).project(camera)
   if(pos.z< -1||pos.z>1)continue
   const d=Math.hypot(rect.left+(pos.x+1)*rect.width*.5-e.clientX,rect.top+(1-pos.y)*rect.height*.5-e.clientY)
   if(d<distance){distance=d;selected=name}
  }
  if(selected)onJoint(selected)
 }
 canvas.addEventListener('pointerdown',begin)
 canvas.addEventListener('pointerup',pick)
 const observer=new ResizeObserver(()=>{needsSize=true;schedule()})
 observer.observe(canvas)
 canvas.addEventListener('webglcontextlost',lost)
 document.addEventListener('visibilitychange',visibility)
 orbit.minDistance=.35;orbit.maxDistance=8;orbit.minPolarAngle=.4;orbit.maxPolarAngle=Math.PI*.62
 orbit.addEventListener('change',()=>{if(!adjusting&&angle){angle=null;onAngle(null,portrait)}schedule()})
 lightSetup(light);resize();focus()
 return {
  schedule,focus,suspend,lightSetup,
  setResolution(value){resolution=value;needsSize=true;schedule()},
  useRig(v,name){rig=!!v;focusBone=name;schedule()},
  setOrbit(v){auto=v;schedule()},
  portrait:()=>portrait,
  // Render the same real scene/camera in one context. Do not upscale a screen grab.
  snapshot(){
   const height=Math.min(2048,Math.round(2560/camera.aspect)),width=Math.round(height*camera.aspect)
   const target=document.createElement('canvas');target.width=width;target.height=height
   const ctx=target.getContext('2d')
   const stops=backgrounds[light.background]
   if(stops){
    const g=ctx.createRadialGradient(width*.5,height*.43,0,width*.5,height*.43,Math.hypot(width*.5,height*.65))
    g.addColorStop(0,stops[0]);g.addColorStop(1,stops[1]);ctx.fillStyle=g;ctx.fillRect(0,0,width,height)
   }
   try{
    renderer.setSize(width,height,false);floor();updateProps(actor.getState());renderer.render(scene,camera);ctx.drawImage(canvas,0,0)
   }finally{needsSize=true;schedule()}
   return new Promise((resolve,reject)=>target.toBlob(b=>b?resolve(b):reject(Error('截图失败，请降低显示精度。')),'image/png'))
  },
  // Reproject the current actor into thumbnail cameras; no second GL context or model.
  thumbnail(target,name='quarter',face=true,expression,look){
   const source=actor.getState()
   // Runtime's same-tier install updates the rig synchronously without
   // requesting another model. Restore the working take before presenting.
   if(expression)void actor.restoreState({quality:source.quality,pose:'attention',expression,intensity:1,
    wardrobe:look?.wardrobe??actor.getFrame().wardrobe,material:look?.material??actor.getFrame().material,time:.88}).catch(onError)
   const wasRig=skeleton?.visible,wasMarker=marker.visible,wasProps=fixtures.root.visible
   if(expression)fixtures.root.visible=false
   marker.visible=false
   if(skeleton)skeleton.visible=false
   const cam=new T.PerspectiveCamera(23,1,.01,50)
   const yaw=angles[name],d=face?1.49:2.85
   actor.rigRoot.getWorldPosition(center);center.y=face?.758:.5
   cam.position.copy(center).add(new T.Vector3(d*Math.sin(yaw),.02,d*Math.cos(yaw)));cam.lookAt(center)
   const side=Math.max(1,Math.min(256,canvas.width,canvas.height))
   if(!side)return
   const ctx=target.getContext('2d')
   try{
    renderer.setScissorTest(true);renderer.setViewport(0,0,side,side);renderer.setScissor(0,0,side,side)
    renderer.render(scene,cam)
    ctx.clearRect(0,0,target.width,target.height)
    ctx.drawImage(canvas,0,canvas.height-side,side,side,0,0,target.width,target.height)
    target.dataset.rendered='true'
   }finally{
    if(expression)void actor.restoreState(source).catch(onError)
    fixtures.root.visible=wasProps;marker.visible=wasMarker;if(skeleton)skeleton.visible=wasRig
    renderer.setScissorTest(false);renderer.setViewport(0,0,canvas.width,canvas.height)
    renderer.render(scene,camera)
   }
  },
  dispose(){
   disposed=true;suspend(true);observer.disconnect();orbit.dispose();handles.dispose()
   canvas.removeEventListener('pointerdown',begin);canvas.removeEventListener('pointerup',pick)
   document.removeEventListener('visibilitychange',visibility);canvas.removeEventListener('webglcontextlost',lost)
   for(const mesh of [...shadows,marker]){mesh.geometry.dispose();mesh.material.dispose()}
   fixtures.dispose();skeleton?.dispose();environment?.dispose();renderer.dispose();actor.dispose()
  }
 }
}
