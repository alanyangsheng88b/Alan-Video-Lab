// Independent Three.js test. Uses the project lockfile, a real Chromium canvas,
// the complete on-disk animated.glb, and no listening port or internet traffic.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {dirname,join,resolve} from 'node:path';
import {chromium} from '@playwright/test';

const out=resolve(process.argv[2] || 'missing-path');
const audit=JSON.parse(await readFile(join(out,'audit.json'),'utf8'));
const bytes=await readFile(join(out,'animated.glb'));
assert.equal(createHash('sha256').update(bytes).digest('hex'),audit.glbSha256);
const three=dirname(fileURLToPath(import.meta.resolve('three')));
const files=new Map([
  ['/three.js',join(three,'three.module.js')],
  ['/loaders/GLTFLoader.js',join(three,'../examples/jsm/loaders/GLTFLoader.js')],
  ['/utils/BufferGeometryUtils.js',join(three,'../examples/jsm/utils/BufferGeometryUtils.js')],
]);
const origin='http://localhost';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_BIN||undefined, args:['--enable-unsafe-swiftshader']});
try{
  const page=await browser.newPage({viewport:{width:480,height:480}});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error'||m.text().includes('PropertyBinding'))errors.push(m.text())});
  await page.route('**/*',route=>{
    const u=new URL(route.request().url());
    if(u.origin!==origin)return route.abort();
    if(u.pathname==='/')return route.fulfill({contentType:'text/html',body:
      '<!doctype html><style>body{margin:0}</style><script type=importmap>{"imports":{"three":"/three.js"}}</script>'});
    if(u.pathname==='/avatar.glb')return route.fulfill({contentType:'model/gltf-binary',body:bytes});
    if(files.has(u.pathname))return route.fulfill({contentType:'text/javascript',path:files.get(u.pathname)});
    return route.abort();
  });
  await page.goto(origin);
  const result=await page.evaluate(async()=>{
    const T=await import('three');
    const {GLTFLoader}=await import('/loaders/GLTFLoader.js');
    const {scene,animations}=await new GLTFLoader().loadAsync('/avatar.glb');
    let mesh;
    scene.traverse(m=>{if(m.isSkinnedMesh)mesh=m});
    const renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});
    renderer.setSize(480,480);
    document.body.append(renderer.domElement);
    scene.background=new T.Color(0x202b41);
    const sun=new T.DirectionalLight(0xffffff,1.4);
    sun.position.set(1,2,3);
    scene.add(new T.HemisphereLight(0xf8faff,0x999baa,1.9),sun);
    const box=new T.Box3().setFromObject(scene,true);
    const c=box.getCenter(new T.Vector3());
    const h=box.getSize(new T.Vector3()).y*.66;
    const camera=new T.OrthographicCamera(-h,h,h,-h,.001,100);
    camera.position.copy(c).add(new T.Vector3(0,0,4));
    camera.lookAt(c);
    const mixer=new T.AnimationMixer(scene);
    const sample=()=>{
      renderer.render(scene,camera);
      if(renderer.getContext().getError()!==0)throw Error('GL error');
      const attr=mesh.geometry.attributes.position;
      const v=new T.Vector3();
      const data=new Float32Array(attr.count*3);
      for(let i=0;i<attr.count;i++)mesh.getVertexPosition(i,v).toArray(data,i*3);
      return data;
    };
    const rest=sample();
    const plates={'rest':renderer.domElement.toDataURL('image/png')};
    const measurements={};
    for(const clip of animations){
      const a=mixer.clipAction(clip).play();
      a.clampWhenFinished=true;
      a.setLoop(T.LoopOnce,1);
      let max=0,peak=0;
      for(let i=0;i<=8;i++){
        mixer.setTime(clip.duration*i/8);
        const points=sample();
        let d=0;
        for(let j=0;j<rest.length;j+=3)d=Math.max(d,
          Math.hypot(points[j]-rest[j],points[j+1]-rest[j+1],points[j+2]-rest[j+2]));
        if(d>max){
          max=d;peak=i;
          plates[clip.name]=renderer.domElement.toDataURL('image/png');
        }
      }
      measurements[clip.name]={max,peak};
      a.stop();
    }
    const summary={three:T.REVISION,bones:mesh.skeleton.bones.length,
      triangles:renderer.info.render.triangles,texture:mesh.material.map.image.width,measurements,plates};
    renderer.dispose();
    return summary;
  });
  const {plates,...summary}=result;
  assert.deepEqual(errors,[]);
  assert.equal(summary.bones,65);
  assert.equal(summary.triangles,audit.rawUvTriangleCount);
  assert(summary.texture>0);
  for(const key of ['experimental-explain','experimental-wave']){
    const blender=audit.motionMeasurements[key].glbMotionMax;
    const three=summary.measurements[key].max;
    assert(three>.005 && three<blender+.0001 && three>blender*.7,`Unexpected ${key} motion ${three}`);
    assert.notEqual(plates[key],plates.rest);
  }
  for(const key of ['rest','experimental-wave','experimental-explain']){
    await writeFile(join(out,'browser-'+key+'.png'),Buffer.from(plates[key].split(',')[1],'base64'));
  }
  summary.glbSha256=audit.glbSha256;
  summary.browser='Chromium '+browser.version();
  await writeFile(join(out,'browser.json'),JSON.stringify(summary,null,2));
  console.log(summary);
}finally{
  await browser.close();
}
