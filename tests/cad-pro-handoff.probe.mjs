// Standalone CAD Studio Pro acceptance. Uses only synthetic data and the actual isolated CLI.
// Build from public sources with no deployment variables. Live mode waits for independent answers.
// --replay uses previously witnessed proposals; it never requests a model or bypasses review.
import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
import {lstat,mkdir,readFile,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {setTimeout as wait} from 'node:timers/promises';
import {parseArgs} from 'node:util';
import {chromium,expect} from '@playwright/test';
import {preview} from 'vite';
import initOcct from 'occt-import-js';
import {importCAD} from '../src/cad-import.js';
import {readRequest,generateSculta} from '../server/sculta/provider.mjs';

const {values}=parseArgs({options:{
  out:{type:'string'},port:{type:'string',default:'4597'},replay:{type:'boolean'}
}});
const host='127.0.0.1',port=Number(values.port);
assert.ok(values.out&&Number.isInteger(port)&&port>=1024&&port<=65535,
  'node tests/cad-pro-handoff.probe.mjs --out NEW_DIRECTORY [--replay] [--port=4597]');
const out=resolve(values.out),base='http://'+host+':'+port,guard=randomUUID();
await mkdir(out,{mode:0o700});
const put=(file,data)=>writeFile(join(out,file),JSON.stringify(data,null,2)+'\n',{flag:'wx',mode:0o600});
const sha=x=>createHash('sha256').update(x).digest('hex');
const witness=new URL('./fixtures/cad-pro-handoff.json',import.meta.url);
const cases=[
  {name:'create',diameter:9,text:'建三件式实验面板，单位毫米，Y 向上。青色底板 base 居中于原点，XZ 外形 34×22，四角做 3×3 倒角，八边形草图拉伸成厚 3。X、Z 同号的两角各开 Ø3 通孔，孔心距相邻外边各 5。顶面中央放独立金色 ring，绕 Y 旋转后打孔，外径 9、内径 4、高 5。顶面 X=10、Z=0 放绿色圆柱灯 lamp，直径 4、高 3。'},
  {name:'resize',target:'ring',diameter:11,text:'只把 ring 外径加大 2 毫米，内径、高度、位置和颜色不变。不要改底板、指示灯、字幕或其他轨道。'}
];
const seed={ratio:'16:9',fps:30,clips:[
  {id:'keep',kind:'text',track:4,start:0,offset:0,duration:2,name:'独立字幕',text:'保留这句：尺寸为教学示意。'}
]};
const transcript={},requests=[],errors=[],away=[];
const report={mode:values.replay?'recorded reply replay':'external handoff',
  build:JSON.parse(await readFile('dist/build-info.json','utf8'))};
const localProvider={
  name:'private-test-route',
  configurePreviewServer(server){
    server.middlewares.use(async(req,res,next)=>{
      if(req.url!=='/api/sculta/generate')return next();
      if(req.method!=='POST'||req.headers.host!==host+':'+port||req.headers['x-qa-id']!==guard){
        res.writeHead(403).end();return;
      }
      const start=performance.now();
      try{
        const input=await readRequest(req);
        assert.deepEqual(Object.keys(input).sort(),['parameters','template']);
        assert.equal(input.template,'recipe');
        const result=await generateSculta(input);
        requests.push({input,result,ms:Math.round(performance.now()-start)});
        res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'}).end(JSON.stringify(result));
      }catch(e){
        errors.push('CAD generation: '+e.message);
        res.writeHead(422).end();
      }
    });
  }
};

async function download(page,trigger){
  const event=page.waitForEvent('download');
  await trigger();
  const file=await event,stream=await file.createReadStream(),chunks=[];
  for await(const chunk of stream)chunks.push(chunk);
  return Buffer.concat(chunks);
}
const project=async page=>JSON.parse(await download(page,()=>page.locator('#jsonOut').dispatchEvent('click')));
const state=page=>page.evaluate(()=>window.alanEditor.cad.read());
const loadProject=(page,doc)=>page.locator('#jsonFile').setInputFiles({
  name:'synthetic.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(doc))
});
async function answer(task,request){
  await put(task.name+'-request.json',request);
  if(values.replay){
    const saved=JSON.parse(await readFile(witness,'utf8'))[task.name];
    assert.equal(saved.request.revision,saved.reply.revision);
    assert.equal(saved.request.targetId,saved.reply.targetId);
    assert.equal(request.targetId,saved.request.targetId);
    assert.equal(saved.request.request,task.text);
    assert.equal(request.request,task.text);
    assert.equal(request.scope,saved.request.scope);
    assert.deepEqual(request.example.parameters,saved.request.example.parameters);
    return {...saved.reply,revision:request.revision};
  }
  const path=join(out,task.name+'-reply.json');
  console.log('Review '+task.name+'-request.json; atomically place the assistant JSON in '+path);
  const deadline=Date.now()+600000;
  while(Date.now()<deadline){
    const s=await lstat(path).catch(e=>{if(e.code!=='ENOENT')throw e});
    if(!s){await wait(300);continue}
    assert.ok(s.isFile()&&s.size>0&&s.size<=16384);
    return JSON.parse(await readFile(path,'utf8'));
  }
  throw Error('Assistant reply timed out; no default answer used');
}

async function layout(page){
  const checks=[];
  for(const [width,height] of [[320,700],[390,844],[844,390],[820,1180],[1440,900]]){
    await page.setViewportSize({width,height});
    await page.evaluate(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(()=>ok(true)))));
    const info=await page.locator('#scultaDialog').evaluate(d=>{
      const visible=[...d.querySelectorAll('button')].filter(b=>b.getBoundingClientRect().width);
      const bad=visible.filter(el=>{
        const r=el.getBoundingClientRect();
        return r.left< -1||r.right>innerWidth+1||r.width<44||r.height<44;
      }).map(el=>el.id||el.textContent.slice(0,18));
      return {overflow:d.scrollWidth-d.clientWidth,buttons:visible.length,bad};
    });
    assert.ok(info.overflow<=1&&info.buttons>0);assert.deepEqual(info.bad,[]);
    checks.push({width,height,buttons:info.buttons});
    if([390,1440].includes(width))await page.screenshot({timeout:60000,path:join(out,'request-'+width+'.png')});
  }
  return checks;
}


const close=(actual,expected)=>assert.ok(Math.abs(actual-expected)<.001,actual+' vs '+expected+' mm');
const extent=xyz=>[0,1,2].map(k=>{
  const axis=xyz.map(p=>p[k]);
  return Math.max(...axis)-Math.min(...axis);
});
function readGeometry(bytes){
  // Measure actual position records, not declared accessor min/max. Include other channels
  // and indices in the identity check; do not compare GLB offsets or shared container headers.
  assert.equal(bytes.toString('ascii',0,4),'glTF');assert.equal(bytes.readUInt32LE(4),2);
  assert.equal(bytes.readUInt32LE(8),bytes.length);
  const end=20+bytes.readUInt32LE(12),doc=JSON.parse(bytes.subarray(20,end));
  const binary=bytes.subarray(end+8);
  const geometry={};
  for(const n of doc.nodes){
    if(n.mesh==null)continue;
    assert.ok(['ring','base','lamp'].includes(n.name)&&!geometry[n.name]&&!n.matrix&&!n.rotation);
    const [primitive]=doc.meshes[n.mesh].primitives;
    const scale=n.scale??[1,1,1],translation=n.translation??[0,0,0];
    const digest=createHash('sha256').update(JSON.stringify({scale,translation,material:doc.materials?.[primitive.material]}));
    const xyz=[];
    for(const [key,index] of Object.entries({...primitive.attributes,indices:primitive.indices})){
      const a=doc.accessors[index],view=doc.bufferViews[a.bufferView];
      const width=({SCALAR:1,VEC2:2,VEC3:3,VEC4:4})[a.type]*({5121:1,5123:2,5125:4,5126:4})[a.componentType];
      assert.ok(Number.isFinite(width)&&width>0&&a.count>0&&a.count<200000);
      const offset=(view.byteOffset??0)+(a.byteOffset??0);
      digest.update([key,a.type,a.componentType,a.count].join(':'));
      for(let i=0;i<a.count;i++){
        const at=offset+i*(view.byteStride??width),record=binary.subarray(at,at+width);
        assert.equal(record.length,width);digest.update(record);
        if(key==='POSITION'){
          assert.equal(a.componentType,5126);
          xyz.push([0,1,2].map(k=>(record.readFloatLE(k*4)*scale[k]+translation[k])*1000));
        }
      }
    }
    geometry[n.name]={sha256:digest.digest('hex'),xyz};
  }
  assert.deepEqual(Object.keys(geometry).sort(),['base','lamp','ring']);
  return geometry;
}
function checkModel(raw,diameter){
  const {ring,base,lamp}=readGeometry(raw.glb);
  const points=(list,p)=>list.filter(q=>q.every((v,k)=>Math.abs(v-p[k])<.001));
  extent(base.xyz).forEach((v,k)=>close(v,[34,3,22][k]));
  extent(ring.xyz).forEach((v,k)=>close(v,[diameter,5,diameter][k]));
  extent(lamp.xyz).forEach((v,k)=>close(v,[4,3,4][k]));
  close(Math.min(...lamp.xyz.map(p=>p[0])),8);close(Math.min(...lamp.xyz.map(p=>p[2])),-2);
  const top=Math.max(...base.xyz.map(p=>p[1]));
  close(top,1.5);close(Math.min(...ring.xyz.map(p=>p[1])),top);close(Math.min(...lamp.xyz.map(p=>p[1])),top);
  for(const sx of [-1,1])for(const sz of [-1,1]){
    for(const [x,z] of [[17,8],[14,11]]){
      assert.ok(points(base.xyz,[x*sx,top,z*sz]).length>0,'missing chamfer vertex');
    }
    if(sx===sz)for(const level of [-top,top]){
      const edge=base.xyz.filter(([x,y,z])=>Math.abs(y-level)<.001&&Math.abs(Math.hypot(x-12*sx,z-6*sz)-1.5)<.001);
      assert.ok(edge.length>=8,'missing cut edge');
    }
  }
  const radii=ring.xyz.map(([x,,z])=>Math.hypot(x,z));
  close(Math.max(...radii),diameter/2);close(Math.min(...radii),2);
  return {base:base.sha256,ring:ring.sha256,lamp:lamp.sha256};
}

async function exportsFor(page,task,generated,occt){
  const raw={},files={};
  assert.equal(generated.result.engine,'sculta-3d@0.4.6');
  assert.equal(generated.result.model.unit,'mm');
  for(const key of ['glb','step','stl','png','svg']){
    const button=page.locator('#scultaExports').getByRole('button',{name:key.toUpperCase(),exact:true});
    const data=await download(page,()=>button.click()),meta=generated.result.files[key];
    assert.equal(data.length,meta.bytes);assert.equal(sha(data),meta.sha256);
    files[key]={bytes:data.length,sha256:sha(data)};raw[key]=data;
  }
  const parts=checkModel(raw,task.diameter);
  const glb=await importCAD(raw.glb.buffer.slice(raw.glb.byteOffset,raw.glb.byteOffset+raw.glb.length),'support.glb');
  glb.cad.dimensionsMm.forEach((v,k)=>close(v,[34,8,22][k]));
  const tris=glb.objects.reduce((n,obj)=>n+obj.geometry.indices.length/3,0);
  assert.equal(raw.stl.readUInt32LE(80),tris);assert.equal(raw.stl.length,84+tris*50);
  assert.equal(raw.png.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
  assert.match(raw.svg.toString('utf8'),/^<svg\s/);
  const step=occt.ReadStepFile(new Uint8Array(raw.step),{linearUnit:'millimeter'});
  assert.equal(step.success,true);assert.equal(step.meshes.length,3);
  const cloud=[];
  for(const m of step.meshes){
    const a=m.attributes.position.array;
    for(let i=0;i<a.length;i+=3)cloud.push([a[i],a[i+1],a[i+2]]);
  }
  const native=extent(cloud);
  native.forEach((v,k)=>close(v,[34,22,8][k])); // STEP Z-up; glTF Y-up.
  return {files,parts,triangles:tris,glbMillimetres:glb.cad.dimensionsMm,stepMillimetres:native};
}


async function briefFor(page,task){
  const request=page.locator('#scultaRecipeRequest');
  if(!await request.isVisible())await page.locator('#scultaRecipeOpen').click();
  await expect(request).toBeVisible();
  if(task.target)await page.locator('#scultaRecipeTarget').selectOption(task.target);
  await request.fill(task.text);
  const exported=page.locator('#scultaRecipeBrief');
  await expect.poll(async()=> (await exported.inputValue()).includes(task.text)).toBe(true);
  const brief=JSON.parse(await exported.inputValue());
  assert.equal(brief.revision,(await state(page)).revision);
  assert.equal(brief.targetId,task.target??(await state(page)).model.id);
  assert.ok(!JSON.stringify(brief).includes(seed.clips[0].text));
  return brief;
}
async function propose(page,reply){
  await page.locator('#scultaRecipePatch').fill(JSON.stringify(reply));
  await page.locator('#scultaRecipeCheck').click();
}
async function verifyHistory(page,task,original){
  const prior=await state(page),count=requests.length;
  const request=await briefFor(page,task);
  if(!task.target)report.viewports=await layout(page);
  const reply=await answer(task,request);
  assert.equal(reply.revision,request.revision);
  assert.equal(reply.targetId,request.targetId);
  assert.notDeepEqual(reply.parameters,request.example?.parameters);
  transcript[task.name]={request,reply};
  // A wrong target, the right answer pending review, and a rejection must all preserve state.
  await propose(page,{...reply,targetId:'unrelated'});
  await expect(page.locator('#scultaReview')).toBeHidden();
  await expect(page.locator('#scultaStatus')).toContainText(/目标|范围/);
  assert.deepEqual(await state(page),prior);
  await propose(page,reply);
  await expect(page.locator('#scultaReview')).toBeVisible();
  await expect(page.locator('#scultaDiff')).not.toBeEmpty();
  assert.deepEqual(await state(page),prior);
  assert.deepEqual(await project(page),original);
  await page.setViewportSize({width:390,height:844});
  await expect(page.locator('#scultaReject')).toBeInViewport();
  await page.screenshot({timeout:60000,path:join(out,task.name+'-review.png')});
  await page.locator('#scultaReject').tap();
  await page.setViewportSize({width:1440,height:900});
  assert.deepEqual(await state(page),prior);
  assert.deepEqual(await project(page),original);
  assert.deepEqual(await briefFor(page,task),request);
  await propose(page,reply);
  await page.locator('#scultaAccept').click();
  const accepted=await state(page);
  assert.notEqual(accepted.revision,prior.revision);
  assert.equal(accepted.model.template,'recipe');
  const solids=accepted.model.parameters.solids;
  assert.deepEqual(solids.map(s=>s.id).sort(),['base','lamp','ring']);
  const part=id=>solids.find(s=>s.id===id);
  assert.equal(part('base').features[0].shape,'extrude');
  assert.equal(part('ring').features[0].shape,'revolve');
  if(task.target){
    assert.deepEqual(reply.parameters.solids.map(s=>s.id),['ring']);
    for(const id of ['base','lamp'])assert.deepEqual(part(id),prior.model.parameters.solids.find(s=>s.id===id));
    const old=prior.model.parameters.solids.find(s=>s.id==='ring');
    assert.equal(part('ring').color,old.color);
    const features=structuredClone(old.features);
    for(const point of features[0].sketch.points)point[0]+=1;
    assert.deepEqual(part('ring').features,features);
  }
  await page.locator('#scultaUndo').click();
  const undone=await state(page);
  assert.deepEqual(undone.model,prior.model);assert.equal(undone.source,prior.source);
  await page.locator('#scultaRedo').click();
  const redone=await state(page);
  assert.deepEqual(redone.model,accepted.model);assert.equal(redone.source,accepted.source);
  assert.notEqual(redone.revision,accepted.revision);
  if(task.target){
    await briefFor(page,task);
    await propose(page,reply);
    await expect(page.locator('#scultaReview')).toBeHidden();
    await expect(page.locator('#scultaStatus')).toContainText(/版本|过期|失效/);
    assert.deepEqual(await state(page),redone);
  }
  assert.equal(requests.length,count,'No generation before explicit approval and action');
  assert.deepEqual(await project(page),original);
  return redone;
}
async function generate(page,task,original,occt){
  const approved=await verifyHistory(page,task,original);
  const at=requests.length;
  const button=page.locator('#scultaGenerate');
  if(!await button.isVisible())await page.locator('#scultaService > summary').click();
  const start=performance.now();
  await button.click();
  await expect(page.locator('#scultaInsert')).toBeEnabled({timeout:45000});
  await expect(page.locator('#scultaViewport canvas')).toBeVisible();
  const clickToPreviewMs=Math.round(performance.now()-start);
  const generated=requests[at];
  assert.equal(requests.length,at+1);
  assert.deepEqual(generated.input,{template:'recipe',parameters:approved.model.parameters});
  assert.equal(generated.result.source,approved.source);
  const checked=await exportsFor(page,task,generated,occt);
  await page.screenshot({timeout:60000,path:join(out,task.name+'-3d.png')});
  assert.deepEqual(await project(page),original);
  const metrics={...checked,providerMs:generated.ms,clickToPreviewMs,sourceSha256:sha(generated.result.source)};
  console.log(task.name,JSON.stringify(metrics));
  return metrics;
}

async function timeline(page,original){
  // Capture two actual rendered views, not labels or an elapsed timer.
  const viewport=page.locator('#scultaViewport canvas');
  const first=await viewport.evaluate(c=>c.toDataURL());
  await page.locator('[data-cad-mode=demo]').click();
  await expect(page.locator('#scultaInsert')).toBeEnabled({timeout:20000});
  await page.locator('#scultaSeek').fill('65');
  await expect(page.locator('#scultaInsert')).toBeEnabled({timeout:20000});
  const second=await viewport.evaluate(c=>c.toDataURL());
  assert.ok(first.length>3000&&second.length>3000&&sha(first)!==sha(second));
  await page.locator('#scultaInsert').click();
  await expect(page.locator('#scultaDialog')).toBeHidden({timeout:20000});
  const doc=await project(page),added=doc.clips.find(c=>c.ir?.cad?.sculta);
  assert.equal(doc.clips.length,original.clips.length+1);
  const prior=structuredClone(doc);
  prior.clips=prior.clips.filter(c=>c.id!==added.id);
  assert.deepEqual(prior,original);
  assert.equal(added.track,1);assert.equal(added.start,2);
  assert.deepEqual(added.ir.objects.map(o=>o.id).sort(),['base','lamp','ring']);
  const record=added.ir.cad.sculta;
  assert.equal(record.template,'recipe');assert.equal(record.mode,'demo');
  assert.equal(record.assetSha256,report.resize.files.glb.sha256);
  assert.equal(record.sourceSha256,report.resize.sourceSha256);
  assert.ok(added.ir.tracks.some(t=>t.object==='@camera'));
  assert.ok(added.ir.tracks.some(t=>['ring','base'].includes(t.object)));
  assert.ok(added.ir.captions.length>0);
  await page.locator('#undo').click();assert.deepEqual(await project(page),original);
  await page.locator('#redo').click();assert.deepEqual(await project(page),doc);
  await loadProject(page,original);await expect(page.locator('#lanes .clip')).toHaveCount(1);
  await loadProject(page,doc);await expect(page.locator('#lanes .clip')).toHaveCount(2);
  assert.deepEqual(await project(page),doc);
  return {start:added.start,duration:added.duration,tracks:added.ir.tracks.length,
    captions:added.ir.captions.length,undo:true,redo:true,reloaded:true};
}


const server=await preview({configFile:false,plugins:[localProvider],preview:{host,port,strictPort:true,open:false}});
let browser,page;
try{
  const occt=await initOcct();
  browser=await chromium.launch({headless:true,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  report.browser=browser.version();
  page=await browser.newPage({viewport:{width:1440,height:900},hasTouch:true,acceptDownloads:true,
    extraHTTPHeaders:{'x-qa-id':guard},serviceWorkers:'block'});
  page.setDefaultTimeout(30000);
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',r=>{
    const url=new URL(r.request().url());
    if(url.origin===base||url.protocol==='data:')return r.continue();
    away.push(url.origin);return r.abort();
  });
  await page.goto(base+'/');
  await expect(page.locator('#status')).toHaveText('实时预览',{timeout:25000});
  await loadProject(page,seed);
  await expect(page.locator('#lanes .clip')).toHaveCount(1);
  const original=await project(page);
  assert.equal(original.clips[0].id,'keep');
  await page.locator('#scultaOpen').click();
  await expect(page.locator('#scultaInsert')).toBeEnabled({timeout:22000});
  for(const task of cases)report[task.name]=await generate(page,task,original,occt);
  for(const id of ['base','lamp'])assert.equal(report.create.parts[id],report.resize.parts[id]);
  assert.notEqual(report.create.parts.ring,report.resize.parts.ring);
  report.timeline=await timeline(page,original);
  assert.equal(requests.length,2);assert.deepEqual(away,[]);assert.deepEqual(errors,[]);
  await put('transcript.json',transcript);await put('report.json',report);
  console.log('CAD handoff passed',JSON.stringify(report));
}catch(e){
  console.warn({errors,away,status:await page?.locator('#scultaStatus,#notice').allTextContents().catch(()=>[])});
  await page?.screenshot({path:join(out,'failure.png')}).catch(()=>{});
  throw e;
}finally{
  await browser?.close();
  await new Promise(resolve=>server.httpServer.close(()=>resolve()));
}
