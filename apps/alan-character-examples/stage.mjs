import {pulseHands} from './scenarios.mjs';
import * as T from 'three';

// The host owns a single WebGL context, its optics, and transient stage props.
// No editor DOM or multipass Video Lab renderer is required.
export function createHost(canvas, scene, actor){
  const renderer = new T.WebGLRenderer({canvas,alpha:true,antialias:true});
  const camera = new T.PerspectiveCamera(24,1,.01,15);
  renderer.setClearColor(0,0);
  renderer.toneMapping=T.ACESFilmicToneMapping;
  renderer.toneMappingExposure=1.12;
  const lighting=new T.Group();scene.add(lighting);
  lighting.add(new T.HemisphereLight(0xfffbf7,0x9eb0d5,1.75),new T.AmbientLight(0xffffff,.36));
  for(const [tint,power,x,y,z] of [
    [0xfff1dc,2.7,1.3,2.4,1.8],[0xd7eaff,1.2,-1.9,1.2,1.9],[0x8cc7ff,2.3,-.8,1.9,-1.7]
  ]){
    const light = new T.DirectionalLight(tint,power);
    light.position.set(x,y+.5,z);
    light.target.position.y=.5;
    lighting.add(light,light.target);
  }
  const props=new T.Group();
  scene.add(props);
  const floor=new T.Mesh(new T.PlaneGeometry(.86,.55),new T.ShaderMaterial({
    transparent:true,depthWrite:false,
    vertexShader:'varying vec2 tuv;void main(){tuv=2.*uv-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:'varying vec2 tuv;void main(){gl_FragColor=vec4(.01,.023,.05,.68*pow(max(0.,1.-dot(tuv,tuv)),2.4));}'
  }));
  floor.rotation.x=-Math.PI/2;
  props.add(floor);
  // Two light strings have fixed anchors and dynamic fingertip contacts.
  const strings=['Left','Right'].map((side,i)=>{
    const color=i?0x66e9df:0xd4a6ff;
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.BufferAttribute(new Float32Array(3*19),3));
    const curve=new T.Line(geometry,new T.LineBasicMaterial({color,transparent:true,opacity:.7,toneMapped:false}));
    const tip=new T.Mesh(new T.SphereGeometry(.012,12,8),new T.MeshBasicMaterial({color,toneMapped:false}));
    curve.frustumCulled=false;
    props.add(tip,curve);
    return {side,sign:i?-1:1,curve,tip};
  });
  let close=false, resized=true;
  const target = new T.Vector3(), contact=new T.Vector3();
  function resize(){
    const w=Math.max(canvas.clientWidth,1), h=Math.max(canvas.clientHeight,1);
    const scale=Math.min(devicePixelRatio||1,1.75,Math.sqrt(1000000/(w*h)));
    renderer.setSize(Math.round(w*scale),Math.round(h*scale),false);
    camera.aspect=w/h;
    camera.updateProjectionMatrix();
    const distance=Math.max(close?.80:1.26,(close?.77:.98)/camera.aspect)/(2*Math.tan(camera.fov*Math.PI/360));
    target.set(0,close?.682:.49,0);
    camera.position.set(0,target.y+.17,distance);
    camera.lookAt(target);
    resized=false;
  }
  function perform(beat){
    const hand=beat?pulseHands(actor,beat):null;
    for(const {side,sign,curve,tip} of strings){
      curve.visible=tip.visible=!!beat;
      if(!beat)continue;
      const pulse=side===hand.activeSide?hand.pulse:0;
      actor.bones.get(side+'HandIndex4').getWorldPosition(contact);
      tip.position.copy(contact);
      tip.scale.setScalar(1+1.6*pulse);
      const p=curve.geometry.attributes.position;
      for(let j=0;j<p.count;j++){
        const t=j/(p.count-1);
        const wave=.03*pulse*Math.sin(3*Math.PI*t)*Math.cos(beat.phase*22);
        p.setXYZ(j,contact.x*(1-t)+sign*.395*t+wave,contact.y*(1-t)+.11*t,contact.z*(1-t)+.16*t);
      }
      p.needsUpdate=true;
      curve.material.opacity=.48+.52*pulse;
    }
  }
  return {
    zoom(){close=!close;resized=true;return close},
    invalidateSize(){resized=true},
    draw(beat){
      if(resized)resize();
      perform(beat);
      renderer.render(scene,camera);
      canvas.dataset.frame=String(Number(canvas.dataset.frame||0)+1);
    },
    dispose(){
      props.traverse(obj=>{obj.geometry?.dispose();obj.material?.dispose()});
      props.removeFromParent();lighting.removeFromParent();renderer.dispose();
    }
  };
}
