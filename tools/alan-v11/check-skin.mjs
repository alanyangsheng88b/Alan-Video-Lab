// Run from repo root. Inputs and WebGL readbacks stay OUTSIDE public/ and Git.
// node tools/alan-v11/check-skin.mjs /private/v112.glb /private/output [v113.glb]
import {chromium} from '@playwright/test';
import sharp from 'sharp';
import {createServer} from 'vite';
import {mkdir,writeFile,readFile,realpath} from 'node:fs/promises';
import {resolve,relative,isAbsolute,sep} from 'node:path';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';

const [baseline,dir,candidate]=process.argv.slice(2);
assert.ok(baseline&&dir,'Expected private source GLB and external output directory');
const root=await realpath('.'),out=resolve(dir);
const outside=path=>relative(root,path).startsWith('..'+sep)||isAbsolute(relative(root,path));
assert.ok(outside(out),'Refusing in-repository readbacks');
await mkdir(out,{recursive:true,mode:0o700});
for(const file of [out,baseline,candidate].filter(Boolean))assert.ok(outside(await realpath(file)),'Use external private paths only');
// This A/B is restricted to the same Medium rig: the comparison region
// is the V11.2 blush footprint, not a landmark detector for other cameras.
async function cheekContrast(out,name,mask){
 const data=await sharp(resolve(out,name+'.png')).removeAlpha().raw().toBuffer();
 const sum=[0,0],count=[0,0];
 for(let y=0;y<512;y++)for(let x=0;x<512;x++){
  const i=(512*y+x)*3;
  const cheek=mask[i]>=211&&mask[i+1]===0&&mask[i+2]===0;
  const control=(x-218)**2+(y-263)**2<49||(x-296)**2+(y-263)**2<49;
  if(!cheek&&!control)continue;
  assert.ok(!cheek||!control,'Overlap: check framing');
  const k=cheek?0:1;
  sum[k]+=data[i]-data[i+1];count[k]++;
 }
 assert.ok(count[0]>100&&count[1]>100,'Missing cheek area: check framing');
 return +(sum[0]/count[0]-sum[1]/count[1]).toFixed(2);
}
const server=await createServer({configFile:false,publicDir:false,logLevel:'error',server:{host:'127.0.0.1',port:0,hmr:false},plugins:[{
 name:'skin-check',
 resolveId(id){if(id==='/skin-probe.js')return '\0skin-probe'},
 load(id){if(id==='\0skin-probe')return `
 import * as T from 'three';
 import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
 import {createFacePass} from '/src/face-pro-pass.js';
 import {createPresenter} from '/src/presenter.js';
 import {preparePresenterSurface} from '/src/presenter-finish.mjs';
 import {characterTake} from '/src/character-take.mjs';
 import {v11Body} from '/src/v11-portrait-material.mjs';
 export {T,GLTFLoader,createFacePass,createPresenter,preparePresenterSurface,characterTake,v11Body};
 `},
 configureServer(s){s.middlewares.use('/blank',(_,res)=>{res.setHeader('Content-Type','text/html');res.end('<input type=file>')})}
}]});
let browser;
const errors=[];
try{
 await server.listen();
 const base=server.resolvedUrls.local[0];
 browser=await chromium.launch({executablePath:process.env.CHROMIUM,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const page=await browser.newPage();
 page.on('pageerror',e=>errors.push(String(e)));
 page.on('console',msg=>{if(msg.type()==='error'){errors.push(msg.text());console.error(msg.text())}});
 await page.route('**/*',route=>route.request().url().startsWith(base)?route.continue():route.abort());
 await page.goto(base+'blank');
 await page.evaluate(async()=>{
  const {T,GLTFLoader,createFacePass,createPresenter,preparePresenterSurface,characterTake,v11Body}=await import('/skin-probe.js');
  const renderer=new T.WebGLRenderer({antialias:true});
  renderer.outputColorSpace=T.SRGBColorSpace;
  renderer.shadowMap.type=T.PCFSoftShadowMap;
  const size=512;renderer.setSize(size,size);
  const pass=createFacePass(renderer),draw=renderer.render.bind(renderer);
  let actor,body,mode;
  window.loadRig=async(finishOnly)=>{
   const f=document.querySelector('input').files[0];
   const gltf=await new GLTFLoader().parseAsync(await f.arrayBuffer(),'');
   // Optional isolation experiment: never write the marker to the input.
   if(finishOnly)gltf.scene.traverse(m=>{if(m.material?.name==='tripo_mat_af9a3f0f')m.userData.alanSculptRevision=113});
   actor?.dispose();actor=createPresenter(preparePresenterSurface(gltf));body=v11Body(actor);
   if(!body)throw Error('Expected private V11 rig');
   const gl=renderer.getContext(),ext=gl.getExtension('WEBGL_debug_renderer_info');
   return {renderer:ext&&gl.getParameter(ext.UNMASKED_RENDERER_WEBGL),vertexColors:!!body.geometry.attributes.color,
    map:body.material.map.colorSpace,bones:body.skeleton.bones.length,channels:actor.faceCapabilities.arkitChannels.length,
    sculpt:body.userData.alanSculptRevision??body.parent.userData.alanSculptRevision??null};
  };
  renderer.render=(scene,camera)=>{
   if(mode==='beauty'||!scene.isScene)return draw(scene,camera);
   const m=body.material,key=m.customProgramCacheKey(),hook=m.onBeforeCompile,tones=renderer.toneMapping;
   const saves=[],env=scene.environment,shadow=renderer.shadowMap.enabled;
   const before=m.customProgramCacheKey;
   try{
    if(mode==='white'){
     scene.traverse(l=>{if(l.isLight){saves.push([l,l.color.clone(),l.groundColor?.clone()]);l.color.set(0xffffff);l.groundColor?.set(0xffffff)}});
     scene.environment=null;
    }
    if(mode==='no-env')scene.environment=null;
    if(mode==='no-shadow')renderer.shadowMap.enabled=false;
    if(mode==='no-aces')renderer.toneMapping=T.NoToneMapping;
    m.customProgramCacheKey=()=>key+'-'+mode;
    m.needsUpdate=true;
    m.onBeforeCompile=(shader,r)=>{
     hook.call(m,shader,r);
     const readback='\n gl_FragColor = vec4(diffuseColor.rgb,1.0);\n #include <colorspace_fragment>\n return;\n';
     let s=shader.fragmentShader;
     if(mode==='atlas')s=s.replace('#include <map_fragment>','#include <map_fragment>'+readback);
     if(mode==='unlit')s=s.replace('#include <metalnessmap_fragment>',readback+'#include <metalnessmap_fragment>');
     if(mode==='no-scatter')s=s.replace(/wrap \+= .*?;/g,'wrap += vec3(0.0);');
     if(mode==='no-blush')s=s.replace(/float blush = .*?;/g,'float blush = 0.;');
     if(mode==='mask')s=s.replace('#include <metalnessmap_fragment>','gl_FragColor = vec4(blush, 0., 0., 1.); return;\n#include <metalnessmap_fragment>');
     if(['atlas','unlit','no-scatter','no-blush','mask'].includes(mode)&&s===shader.fragmentShader)throw Error('missing probe: '+mode);
     shader.fragmentShader=s;
    };
    return draw(scene,camera);
   }finally{
    m.customProgramCacheKey=before;m.onBeforeCompile=hook;m.needsUpdate=true;
    renderer.toneMapping=tones;renderer.shadowMap.enabled=shadow;scene.environment=env;
    for(const [l,color,ground] of saves){l.color.copy(color);if(ground)l.groundColor.copy(ground)}
   }
  };
  window.capture=({probe='beauty',yaw=0,expression='neutral',wardrobe={},zoom=1})=>{
   mode=probe;
   const take=characterTake({duration:4,speed:1,intensity:1,expression,acting:null,wardrobe,shot:'wide'});
   const {canvas}=pass.render(actor,take,expression==='wink'?.39:.88,size,size,{yaw,zoom,focus:'face'});
   return canvas.toDataURL('image/png').split(',')[1];
  };
 });
 const info={browser:browser.version(),camera:'face, 512px, yaw 0 unless noted, 0.88s'};
 for(const [label,path] of [['v112',baseline],['finish-only',baseline],...(candidate?[['v113',candidate]]:[])]){
  await page.setInputFiles('input',path);
  info[label]={...await page.evaluate(only=>window.loadRig(only),label==='finish-only'),sha256:createHash('sha256').update(await readFile(path)).digest('hex')};
  console.log(label,info[label]);
  assert.equal(info[label].sculpt,label==='v112'?null:113);
  for(const probe of label==='v112'?['beauty','atlas','unlit','white','no-env','no-shadow','no-aces','no-scatter','no-blush','mask']:['beauty','unlit']){
   const image=await page.evaluate(probe=>window.capture({probe}),probe);
   await writeFile(resolve(out,label+'-'+probe+'.png'),Buffer.from(image,'base64'),{mode:0o600});
  }
  for(const [suffix,settings] of [['45',{yaw:-Math.PI/4}],['laugh',{expression:'laugh'}],['side',{yaw:-Math.PI/2}],['near',{zoom:1.65}]]){
   const image=await page.evaluate(settings=>window.capture(settings),settings);
   await writeFile(resolve(out,label+'-'+suffix+'.png'),Buffer.from(image,'base64'),{mode:0o600});
  }
 }
 // Re-load the untouched rollback after the new shader was already in cache.
 await page.setInputFiles('input',baseline);
 await page.evaluate(()=>window.loadRig(false));
 const after=await page.evaluate(()=>window.capture({}));
 assert.ok(Buffer.from(after,'base64').equals(await readFile(resolve(out,'v112-beauty.png'))),'V11.2 rollback changed');
 info.sameRendererRollback=true;
 assert.deepEqual(errors,[]);
 const mask=await sharp(resolve(out,'v112-mask.png')).removeAlpha().raw().toBuffer();
 const contrast=info.cheekRedContrast={};
 for(const probe of ['beauty','atlas','unlit','white','no-env','no-shadow','no-aces','no-scatter','no-blush'])
  contrast['v112-'+probe]=await cheekContrast(out,'v112-'+probe,mask);
 for(const probe of ['beauty','unlit'])contrast['finish-only-'+probe]=await cheekContrast(out,'finish-only-'+probe,mask);
 // Small local controls are diagnostic evidence, not a likeness score.
 console.log('Relative R-G in 8-bit sRGB levels (cheeks minus inner cheek)',contrast);
 assert.ok(contrast['v112-no-blush']<contrast['v112-beauty']-2,'Blush ablation did not isolate the legacy effect');
 assert.ok(Math.abs(contrast['finish-only-unlit'])<Math.abs(contrast['v112-unlit'])/2,'Tint excess remains in the unlit finish');
 await writeFile(resolve(out,'skin.json'),JSON.stringify(info,null,2),{mode:0o600});
}finally{
 await browser?.close();await server.close();
}
