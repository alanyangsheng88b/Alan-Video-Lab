// Independent, loopback-only visual comparison. Build each checkout first.
// Historical renderers see the same mesh, camera, cuts and timing, not unsupported Sculta metadata.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {parseArgs} from 'node:util';
import {pathToFileURL} from 'node:url';
import {chromium} from '@playwright/test';
import {preview,build} from 'vite';
import sharp from 'sharp';

const {values}=parseArgs({options:{
  out:{type:'string'},reference:{type:'string'},history:{type:'string'},candidate:{type:'string'},
  actor:{type:'string'},noGaze:{type:'boolean'},port:{type:'string',default:'4598'}
}});
const port=Number(values.port),host='127.0.0.1',origin='http://'+host+':'+port;
assert.ok(Number.isInteger(port)&&port>=1024&&port<=65535);
assert.ok(values.out&&values.reference,
  'node tests/hybrid-visual.probe.mjs --out NEW_DIR --reference CAD_PRO_ROOT [--history ALPHA11_ROOT] [--candidate HYBRID_ROOT] [--actor LICENSED_LOCAL_GLB]');
const out=resolve(values.out),reference=resolve(values.reference);
await mkdir(out,{mode:0o700});
const from=(root,file)=>import(pathToFileURL(join(root,file)).href);
const json=async path=>JSON.parse(await readFile(path,'utf8'));
const write=(file,data)=>writeFile(join(out,file),data,{flag:'wx',mode:0o600});
const hash=b=>createHash('sha256').update(b).digest('hex');
const hashJSON=o=>hash(JSON.stringify(o));
const {buildScultaScene}=await from(reference,'src/sculta-scene.mjs');
const {presenterScene}=await from(reference,'src/presenter-scene.mjs');
const asset=await json(join(reference,'public/sculta-examples/mosfet.json'));
const master=await buildScultaScene(asset,{mode:'demo'}),alan=presenterScene('point');
assert.equal(master.cad.sculta.assetSha256,'3b041b0071a0f6fe188beb7e6fb4828b6c1c7d367c49f728ce2a2f8346b743ec');
assert.deepEqual(master.objects.map(o=>o.id).sort(),['body','die','drain','gate','source','tab']);
const controls=ir=>hashJSON({objects:ir.objects.map(({id,position,rotation,scale,geometry})=>
    ({id,position,rotation,scale,geometry})),camera:[ir.camera.position,ir.camera.target,ir.camera.fov],
  tracks:ir.tracks,section:ir.cinema.section});
const production=values.candidate?await (await from(resolve(values.candidate),'src/sculta-scene.mjs'))
  .buildScultaScene(asset,{mode:'demo',view:'hybrid'}):null;
const baseline=controls(master),views=['engineering','cinematic','hybrid'];
const actorPath=resolve(values.actor||join(reference,'public/models/Alan_textured.glb'));
const actorBytes=await readFile(actorPath);
assert.ok(actorBytes.length<20*1024*1024&&actorBytes.toString('ascii',0,4)==='glTF');
const actorHash=hash(actorBytes);
const markers=[['package',0.8],['cut',3.8],['spread',8],['reach',13.5],['hold',16],['legacy',23.1]];
if(production)assert.equal(controls(production),baseline,'Engineered positions, mesh, camera or animation differ');
const report={poseGaze:values.noGaze?0:1,actorSha256:actorHash,assetSha256:master.cad.sculta.assetSha256,
  controlsSha256:baseline,width:1280,height:720,times:Object.fromEntries(markers),versions:{}};
function fixture(variant){
  const ir=structuredClone(views.includes(variant)?production:master),pose=structuredClone(alan);
  if(variant==='historic')delete ir.cad.sculta;
  if(views.includes(variant))ir.cad.sculta.view=variant;
  assert.equal(controls(ir),baseline);
  // Remove caption and callout overlays. The built-in scene header sits above the measured region.
  for(const s of [ir,pose]){s.captions=[];s.labels=[]}
  const scene=(id,start,value)=>({id,kind:'scene',track:1,scene:'generated',name:id,
    duration:value.duration,start,offset:0,ir:value});
  return {ratio:'16:9',fps:30,clips:[scene('device',0,ir),scene('alan',12,pose),
    {id:'principle',kind:'scene',track:1,scene:'mosfet',start:22,offset:0,duration:3,
      name:'MOSFET',voltage:5,drainVoltage:5,threshold:2.5}]};
}

const round=x=>Math.round(x*1e5)/1e5;
const percentile=(a,p)=>a.slice().sort((x,y)=>x-y)[Math.floor((a.length-1)*p)];
function pixels(rgb,width,height){
  const luma=new Float32Array(width*height);
  for(let i=0;i<luma.length;i++)luma[i]=.2126*rgb[3*i]+.7152*rgb[3*i+1]+.0722*rgb[3*i+2];
  // Fixed screen-space observation window common to every checkout.
  const samples=[],dx=width/5,dy=height/6;
  let clipped=0,edges=0,energy=0;
  for(let y=dy;y<height-height/10;y++)for(let x=dx;x<width-dx;x++){
    const i=y*width+x,v=luma[i],gx=v-luma[i-1],gy=v-luma[i-width];
    samples.push(v);if(v>=250)clipped++;
    const g=Math.hypot(gx,gy);energy+=g;
    if(g>=12)edges++;
  }
  const n=samples.length;
  return {sha256:hash(rgb),p05:round(percentile(samples,.05)),p95:round(percentile(samples,.95)),
    p99:round(percentile(samples,.99)),luma250Fraction:round(clipped/n),
    edgeCount:edges,meanGradient:round(energy/n)};
}

async function frames(page,variant){
  const data=fixture(variant);
  const info=await page.evaluate(p=>window.__alanRender.prepare(p),data);
  assert.equal(info.duration,25);
  const output={};
  for(const [name,t] of markers){
    if(['engineering','cinematic'].includes(variant)&&t>=12)continue;
    const start=performance.now();
    const encoded=await page.evaluate(t=>window.__alanRender.frame(t,1280,720),t);
    const frameMs=Math.round(performance.now()-start),png=Buffer.from(encoded,'base64');
    const {data:rgb,info}=await sharp(png).removeAlpha().raw().toBuffer({resolveWithObject:true});
    assert.deepEqual([info.width,info.height,info.channels],[1280,720,3]);
    const stats=pixels(rgb,info.width,info.height);
    assert.ok(stats.edgeCount>100,variant+' '+name+' missing detail or blank');
    output[name]={...stats,renderReadbackMs:frameMs};
    await write(variant+'-'+name+'.png',png);
  }
  assert.notEqual(output.cut.sha256,output.spread.sha256);
  if(output.reach)assert.notEqual(output.reach.sha256,output.hold.sha256);
  return output;
}

// Probe the actual presenter module independently of the cinematic renderer. The GLB is
// fed to the local test page, never sent to a remote service or copied into a build.
async function poseAudit(browser,root){
  const bundle=await build({root,configFile:false,logLevel:'error',publicDir:false,
    build:{write:false,minify:false,lib:{entry:'virtual:qa',formats:['es']},
      rollupOptions:{output:{inlineDynamicImports:true}}},
    plugins:[{name:'local-instrumentation',resolveId(id){if(id===join(root,'virtual:qa'))return join(root,'__probe.mjs')},
      load(id){if(id===join(root,'__probe.mjs'))return [
        'export {createPresenter} from '+JSON.stringify(join(root,'src/presenter.js')),
        'export {GLTFLoader} from "three/addons/loaders/GLTFLoader.js"'
      ].join(';')}}]});
  const source=(Array.isArray(bundle)?bundle[0]:bundle).output.find(e=>e.type==='chunk'&&e.isEntry).code;
  const page=await browser.newPage({serviceWorkers:'block'});
  try{
    await page.route('**/*',r=>{
      if(r.request().url()===origin+'/probe.mjs')return r.fulfill({body:source,contentType:'text/javascript'});
      if(r.request().url()===origin+'/pose')return r.fulfill({body:'<input type="file">',contentType:'text/html'});
      return r.abort();
    });
    await page.goto(origin+'/pose');
    await page.locator('input').setInputFiles({name:'actor.glb',mimeType:'model/gltf-binary',buffer:actorBytes});
    const series=await page.evaluate(async gaze=>{
      const {createPresenter,GLTFLoader}=await import('/probe.mjs');
      const gltf=await new GLTFLoader().parseAsync(await document.querySelector('input').files[0].arrayBuffer(),'');
      const model=createPresenter(gltf),bones={};
      model.root.traverse(o=>{if(o.isBone)bones[o.name.replace(/^mixamorig[:_]?/,'')]=o});
      const names=['Hips','Head','Spine2','LeftHand','RightHand','LeftFoot','RightFoot'];
      if(names.some(n=>!bones[n]))throw Error('Missing measured joints');
      const data={};
      try{
        for(const mode of ['point','explain','show','wave']){
          const height=2.8,position=[-1.35,0,0],target=[-.35,1.42,.1];
          const config={asset:'alan-original',position,height,yaw:0,motion:mode,target:'focus',
            footLock:1,face:{blink:true,gaze},take:[0,6].map(time=>({time,position,yaw:0,phase:0,mode,actionTime:time}))};
          const track=[];
          for(let i=0;i<=180;i++){
            model.pose(config,i/30,target,{});
            model.root.updateMatrixWorld(true);
            const p=Object.fromEntries(names.map(n=>[n,bones[n].matrixWorld.elements.slice(12,15).map(v=>v/height)]));
            track.push(p);
          }
          data[mode]=track;
        }
      }finally{model.dispose()}
      return {jointCount:Object.keys(bones).length,data};
    },report.poseGaze);
    assert.equal(series.jointCount,65);
    const result={};
    for(const [mode,track] of Object.entries(series.data)){
      assert.equal(track.length,181);
      const metrics={};
      for(const joint of Object.keys(track[0])){
        const dist=(a,b)=>Math.hypot(...a.map((v,k)=>v-b[k]));
        const steps=track.slice(1).map((p,i)=>dist(p[joint],track[i][joint]));
        const travel=steps.reduce((sum,v)=>sum+v,0);
        const maxFromStart=Math.max(...track.map(p=>dist(p[joint],track[0][joint])));
        assert.ok(Number.isFinite(travel)&&Number.isFinite(maxFromStart));
        metrics[joint]={path:round(travel),peakPerSec:round(30*Math.max(...steps)),
          p95PerSec:round(30*percentile(steps,.95)),maxFromStart:round(maxFromStart)};
      }
      result[mode]=metrics;
    }
    return {joints:series.jointCount,sampleHz:30,framesPerGesture:181,units:'actor heights',gestures:result};
  }finally{await page.close()}
}

const targets=[];
if(values.history)targets.push(['historic',resolve(values.history)]);
targets.push(['cad',reference]);
if(values.candidate)targets.push(['candidate',resolve(values.candidate)]);
const browser=await chromium.launch({headless:true,
  args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
  report.browser=browser.version();
  for(const [name,root] of targets){
    const server=await preview({root,configFile:false,publicDir:false,
      preview:{host,port,strictPort:true,open:false}});
    try{
      const pkg=await json(join(root,'package.json'));
      const meta=await json(join(root,'dist/build-info.json')).catch(e=>{if(e.code!=='ENOENT')throw e});
      const entry=report.versions[name]={version:pkg.version,commit:meta?.commit??null};
      entry.poses=await poseAudit(browser,root);
      console.log('Pose',name,JSON.stringify(entry.poses.gestures.point));
      for(const variant of name==='candidate'?views:[name]){
        const page=await browser.newPage({viewport:{width:1440,height:900},serviceWorkers:'block'});
        const errors=[],away=[];
        let actorLoads=0;
        try{
          page.on('pageerror',e=>errors.push(e.message));
          await page.route('**/*',r=>{
            const url=new URL(r.request().url());
            if(url.origin!==origin){away.push(url.origin);return r.abort()}
            // Identical stock or explicitly supplied licensed fixture in every renderer.
            if(url.pathname==='/models/Alan_textured.glb'){
              actorLoads++;return r.fulfill({contentType:'model/gltf-binary',body:actorBytes});
            }
            return r.continue();
          });
          await page.goto(origin+'/?alan-render=1',{waitUntil:'domcontentloaded'});
          await page.waitForFunction(()=>!!window.__alanRender);
          entry[variant]=await frames(page,variant);
          if(entry[variant].reach)assert.ok(actorLoads>0,'Actor was not loaded');
          assert.deepEqual(errors,[]);assert.deepEqual(away,[]);
          console.log('Frames',variant,entry[variant].spread);
        }finally{await page.close()}
      }
      if(name==='candidate'){
        for(const phase of ['cut','spread'])assert.equal(new Set(views.map(v=>entry[v][phase].sha256)).size,3,
          'Each view must alter the measured image: '+phase);
      }
      await write(name+'.json',JSON.stringify(entry,null,2)+'\n');
    }finally{await new Promise(ok=>server.httpServer.close(()=>ok()))}
  }
}finally{await browser.close()}
await write('visual.json',JSON.stringify(report,null,2)+'\n');
console.log('Visual benchmark passed',Object.keys(report.versions));
