import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {preparePresenterSurface} from '../../../src/presenter-finish.mjs';
import {bindRig, STAGE} from '../../../packages/alan-character-runtime/rig.mjs';
import {normalizeState, EXPRESSIONS} from '../../../packages/alan-character-core/index.mjs';

const renderer = new T.WebGLRenderer({antialias:true, preserveDrawingBuffer:true});
renderer.setSize(420,420);
renderer.toneMapping=T.ACESFilmicToneMapping;
renderer.toneMappingExposure=1.06;
const scene=new T.Scene(), camera=new T.PerspectiveCamera(23,1,.01,20);
scene.background=new T.Color(0x66839e);
scene.add(new T.HemisphereLight(0xffffff,0x8799b2,1.55),new T.AmbientLight(0xffffff,.28));
for (const [color,power,x,y,z] of [
  [0xfff0e2,2.55,2,3,3], [0xc7dfff,1.02,-2,1.5,2], [0x9fcdff,1.82,-2,2,-2]]) {
  const l = new T.DirectionalLight(color,power);
  l.position.set(x,y,z);
  scene.add(l);
}
const space = new T.Group();
space.scale.setScalar(1/STAGE);
scene.add(space);
const gl = renderer.getContext(), pixel=new Uint8Array(4);
const webgl=gl.getExtension('WEBGL_debug_renderer_info');
window.review = async (bytes) => {
  const started=performance.now();
  const gltf=preparePresenterSurface(await new GLTFLoader().parseAsync(bytes.buffer,''));
  const rig=bindRig({gltf,bytes,release(){}});
  const parseAndBindMs=performance.now()-started;
  space.add(rig.rigRoot);
  const run=(expression,cap,yaw,height,distance,time,action=null) => {
    const state=normalizeState({expression,wardrobe:{cap},time,motion:action});
    rig.evaluate(state);
    camera.position.set(Math.sin(yaw)*distance,height+.01,Math.cos(yaw)*distance);
    camera.lookAt(0,height,0);
    renderer.render(scene,camera);
    gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel); // include draw completion
    if (gl.getError()!==gl.NO_ERROR) throw Error('WebGL draw error');
    return renderer.info.render.triangles;
  };
  const captures={}, draws={};
  const shot=(name,...params)=>{
    draws[name]=run(...params);
    captures[name]=renderer.domElement.toDataURL('image/png').split(',')[1];
  };
  shot('full','neutral',true,0,.51,2.69,.93);
  shot('bare','smile',false,.55,.80,1.2,.93);
  shot('side','laugh',false,1.40,.757,1.06,.93);
  for(const {id} of EXPRESSIONS) shot(id,id,true,0,.753,.85,.93);
  const times=[];
  for (let i=0;i<20;i++) {
    const t=performance.now();
    run('happy',true,.24,.51,2.69,i/30,'walk');
    if(i>=4) times.push(performance.now()-t);
  }
  const report={backend:webgl?gl.getParameter(webgl.UNMASKED_RENDERER_WEBGL):'WebGL2',parseAndBindMs,draws,
    measured:times.length, syncFrameMedianMs:times.sort((a,b)=>a-b)[Math.floor(times.length/2)], bones:rig.bones.size};
  space.remove(rig.rigRoot);
  rig.dispose();
  return {report,captures};
};
