// Standalone review gate. Run from the repo root after npm run build.
// This uses a disposable synthetic scene, not the owner's project or preview assets.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile,writeFile,mkdir,lstat} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {parseArgs} from 'node:util';
import {chromium,expect} from '@playwright/test';
import {preview} from 'vite';
import {sample} from '../src/scene-ir.mjs';

const {values,positionals}=parseArgs({allowPositionals:true,options:{
  replay:{type:'boolean'},port:{type:'string',default:'4497'}
}});
const port=Number(values.port),host='127.0.0.1';
assert.ok(positionals.length===1&&Number.isInteger(port)&&port>1023&&port<65536,
  'Usage: node tests/collaboration-release.probe.mjs NEW_DIRECTORY [--replay] [--port=4497]');
const out=resolve(positionals[0]);
await mkdir(out,{mode:0o700}); // Refuse existing destinations and stale replies.
const put=(name,value)=>writeFile(join(out,name),JSON.stringify(value,null,2)+'\n',{flag:'wx',mode:0o600});
const hash=data=>createHash('sha256').update(JSON.stringify(data)).digest('hex');
const base='http://'+host+':'+port;
const desktop={width:1440,height:900},tablet={width:820,height:1180},
  phone={width:390,height:844},compact={width:320,height:720};
const scenario=[
  {name:'caption',clip:'subtitle-a',track:4,frame:12,first:0,last:29,tool:'box',box:[.18,.807,.82,.962],
   request:'把框中重复啰嗦的解说改成一句话，去掉英文标签，八到十二个汉字，以句号结尾。保留“栅极”和“电流”，不要动下一句。'},
  {name:'object',clip:'device-view',track:1,object:'gate',frame:21,first:14,last:38,tool:'circle',box:[.365,.325,.635,.675],
   request:'橙色栅极太遮挡底层了。请只在标记帧区间内把它的不透明度设为当前值与百分之二十的中间值，基底和字幕保持原样。'}
];
function fixture(){
  const box=(id,name,z,scale,color,opacity)=>({id,name,shape:'box',position:[0,0,z],rotation:[0,0,0],
    scale,color,opacity,metalness:.1,roughness:.7});
  const ir={version:1,title:'两层结构示意',duration:2,background:'#081326',
    camera:{position:[0,0,7],target:[0,0,0],fov:42},
    objects:[box('base','蓝色基底',-.5,[5,2.5,.2],'#1689d6',1),
      box('gate','橙色栅极',.3,[2.1,1.4,.3],'#f79122',.84)],
    tracks:[],captions:[],signals:[],review:['图示非按比例，色块仅用于交互验证。'],labels:[]};
  const caption=(id,start,text)=>({id,start,text,track:4,kind:'text',duration:1,name:'讲解字幕',offset:0});
  return {ratio:'16:9',fps:30,clips:[
    {id:'device-view',track:1,kind:'scene',scene:'generated',name:'器件演示',ir,start:0,duration:2,offset:0},
    caption('subtitle-a',0,'GaN：栅极就好像一个开关一样，它控制电流的通断。'),
    caption('subtitle-b',1,'第二句保持不变。')
  ]};
}

async function project(page,whileReviewing=false){
  // Read the same whole-project JSON the owner can download, not a mocked model or a single property.
  const event=page.waitForEvent('download');
  // While the modal owns the page, invoke only the read-only JSON exporter as an observer.
  // All approvals, denials and history actions use their visible controls.
  if(whileReviewing)await page.locator('#jsonOut').dispatchEvent('click');
  else await page.locator('#jsonOut').click();
  const payload=await event,stream=await payload.createReadStream(),chunks=[];
  for await(const chunk of stream)chunks.push(chunk);
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}
async function twoFrames(page){
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true)))));
}
async function setup(page){
  await page.goto(base+'/');
  await expect(page.locator('#status')).toHaveText('实时预览',{timeout:20000});
  await page.locator('#jsonFile').setInputFiles({name:'qa-scene.json',mimeType:'application/json',
    buffer:Buffer.from(JSON.stringify(fixture()))});
  await expect(page.locator('#lanes .clip')).toHaveCount(3);
  await expect(page.locator('#seek')).toHaveAttribute('max','2');
  await page.waitForFunction(()=>{
    const c=document.querySelector('#screen'),g=c.getContext('2d');
    const [r,,b]=g.getImageData(c.width/2,c.height/2,1,1).data;
    return r>b+30;
  },null,{timeout:15000});
  const src=await project(page);
  assert.equal(src.clips.length,3);
  assert.deepEqual(src.clips.map(c=>c.id),fixture().clips.map(c=>c.id));
  return src;
}


// Visible shape, not just the stored data, must remain fitted to the displayed (non-letterboxed) pixels.
async function inspectShape(page,viewport,s){
  await page.setViewportSize(viewport);await twoFrames(page);
  const selector=s.tool==='box'?'rect':'ellipse';
  const shape=page.locator('#reviewSurface '+selector);
  await expect(shape).toBeVisible();
  await expect.poll(()=>shape.evaluate(el=>{
    const frame=el.ownerSVGElement.getBoundingClientRect(),canvas=document.querySelector('#screen');
    const r=canvas.getBoundingClientRect(),scale=Math.min(r.width/canvas.width,r.height/canvas.height);
    return Math.max(Math.abs(frame.width-canvas.width*scale),Math.abs(frame.height-canvas.height*scale),
      Math.abs(frame.x-r.x-(r.width-frame.width)/2),Math.abs(frame.y-r.y-(r.height-frame.height)/2));
  })).toBeLessThan(2);
  const box=await shape.evaluate(el=>{
    const b=el.getBoundingClientRect(),r=el.ownerSVGElement.getBoundingClientRect();
    return [(b.left-r.left)/r.width,(b.top-r.top)/r.height,(b.right-r.left)/r.width,(b.bottom-r.top)/r.height];
  });
  const maxError=Math.max(...box.map((v,i)=>Math.abs(v-s.box[i])));
  assert.ok(maxError<.015,'mark moved on resize: '+viewport.width+'px, '+box);
  await expect(page.locator('#markSend')).toBeInViewport();
  assert.ok(await page.locator('#reviewMarks').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  const screenshotName=s.name+'-mark-'+viewport.width+'.png', captureStarted=performance.now();
  try{await page.screenshot({path:join(out,screenshotName)})}
  catch(error){
    console.error('Scoped review screenshot failed',JSON.stringify({screenshotName,viewport,
      elapsedMs:Math.round(performance.now()-captureStarted),shapeVisible:true,alignmentError:maxError}));
    throw error;
  }
  return {width:viewport.width,maxError};
}
async function annotate(page,s){
  await page.locator('#reviewOpen').click();
  const surface=page.locator('#reviewSurface');
  await page.locator('#markFrame').fill(String(s.frame));
  await page.locator('#markFrame').press('Tab');
  await expect(surface).toHaveAttribute('data-ready','true',{timeout:12000});
  await page.locator('#markClip').selectOption(s.clip);
  if(s.object)await page.locator('#markObject').selectOption(s.object);
  await page.locator('[data-mark-tool="'+s.tool+'"]').click();
  const {x,y,width,height}=await surface.boundingBox();
  const [l,t,r,b]=s.box;
  await page.mouse.move(x+l*width,y+t*height);
  await page.mouse.down();await page.mouse.move(x+r*width,y+b*height,{steps:8});await page.mouse.up();
  await page.locator('#markStart').fill(String(s.first));
  await page.locator('#markEnd').fill(String(s.last));
  await page.locator('#markRequest').fill(s.request);
  const sizes=[];
  for(const v of [desktop,tablet,phone,compact])sizes.push(await inspectShape(page,v,s));
  await page.locator('#markSave').tap();
  await expect(page.locator('#markStatus')).toContainText('已记录');
  const note=await page.evaluate(()=>window.alanReviewMarks.current());
  assert.equal(note.frame,s.frame);assert.equal(note.time,s.frame/30);
  assert.equal(note.timecode,'00:00:00:'+String(s.frame).padStart(2,'0'));
  assert.equal(note.startFrame,s.first);assert.equal(note.endFrame,s.last);
  assert.equal(note.track,s.track);assert.equal(note.clipId,s.clip);
  assert.equal(note.objectId,s.object??null);assert.equal(note.text,s.request);
  await page.locator('#markClose').tap();
  await page.setViewportSize(desktop);await twoFrames(page);
  return {note,sizes};
}

async function handoff(page,s,note){
  await page.locator('#reviewOpen').click();
  await page.locator('#markHistory').selectOption(note.id);
  await expect(page.locator('#reviewSurface')).toHaveAttribute('data-ready','true',{timeout:12000});
  await page.locator('#markSend').click();
  await expect(page.locator('#reviewNoteText')).toHaveText(s.request);
  await expect(page.locator('#reviewStill canvas')).toBeVisible({timeout:10000});
  await page.locator('#reviewChat').click();
  const brief=JSON.parse(await page.locator('#reviewBrief').inputValue());
  assert.equal(brief.noteId,note.id);assert.equal(brief.revision,await revision(page));
  for(const [k,v] of Object.entries(brief.annotation))assert.deepEqual(v,note[k]);
  for(const key of ['id','text','frame','fps','startFrame','endFrame','tool','track','clipId','objectId','x1','y1','x2','y2'])
    assert.deepEqual(brief.annotation[key],note[key]);
  assert.equal(brief.target.clipId,s.clip);assert.equal(brief.target.objectId,s.object??null);
  assert.ok(!JSON.stringify(brief).includes('第二句保持不变'));
  return brief;
}
const revision=page=>page.evaluate(()=>window.alanEditor.revision());
const witnessFile=new URL('./fixtures/collaboration-handoff.json',import.meta.url);
async function exchange(s,brief){
  await put(s.name+'-request.json',brief);
  if(values.replay){
    const recorded=JSON.parse(await readFile(witnessFile,'utf8'))[s.name];
    // Only re-bind the browser-issued nonce and revision. Do not generate a reply in this probe.
    assert.deepEqual(brief.target,recorded.request.target);
    for(const key of ['text','tool','frame','startFrame','endFrame','fps','clipId','track','objectId'])
      assert.equal(brief.annotation[key],recorded.request.annotation[key]);
    assert.equal(recorded.reply.noteId,recorded.request.noteId);
    assert.equal(recorded.reply.revision,recorded.request.revision);
    return {...recorded.reply,noteId:brief.noteId,revision:brief.revision};
  }
  const path=join(out,s.name+'-reply.json');
  console.log('Read '+join(out,s.name+'-request.json')+'; place the returned JSON in '+path);
  const deadline=Date.now()+600000;
  while(Date.now()<deadline){
    const stat=await lstat(path).catch(e=>{if(e.code!=='ENOENT')throw e});
    if(!stat){await delay(300);continue}
    assert.ok(stat.isFile()&&stat.size>0&&stat.size<64000);
    return JSON.parse(await readFile(path,'utf8'));
  }
  throw Error('No assistant reply received. No fallback was attempted.');
}


async function compare(page,s){
  const start=performance.now();
  await page.locator('#reviewCompare').click();
  await expect(page.locator('#reviewFrames')).toBeVisible({timeout:12000});
  await expect(page.locator('#reviewFrameStatus')).toContainText((s.frame/30).toFixed(3));
  const elapsedMs=performance.now()-start;
  const pixels=await page.evaluate(async()=>{
    const read=async selector=>{
      const img=document.querySelector(selector);
      if(!img.src.startsWith('data:image/png;base64,'))throw Error('Expected a local PNG');
      await img.decode();const canvas=document.createElement('canvas');
      canvas.width=img.naturalWidth;canvas.height=img.naturalHeight;
      const ctx=canvas.getContext('2d');ctx.drawImage(img,0,0);
      return ctx.getImageData(0,0,canvas.width,canvas.height);
    };
    const a=await read('#reviewBeforeFrame'),b=await read('#reviewAfterFrame');
    const {width,height}=a;
    if(width!==b.width||height!==b.height||width<300||height<150)throw Error('Invalid comparison dimensions');
    let changed=0,x0=width,y0=height,x1=0,y1=0;
    for(let i=0;i<a.data.length;i+=4){
      if(a.data[i]===b.data[i]&&a.data[i+1]===b.data[i+1]&&a.data[i+2]===b.data[i+2]&&a.data[i+3]===b.data[i+3])continue;
      changed++;
      const x=(i/4)%width,y=Math.floor(i/4/width);
      x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);
    }
    return {width,height,changed,x0,y0,x1,y1};
  });
  const {changed,width,height,x0,x1,y0,y1}=pixels;
  assert.ok(changed>30,'approval must show a real change in decoded pixels');
  if(!s.object)assert.ok(y0>.78*height,'A subtitle changed pixels outside its band');
  else assert.ok(x0>.34*width&&x1<.66*width&&y0>.28*height&&y1<.72*height,'Unexpected object diff outside the plate');
  await page.screenshot({path:join(out,s.name+'-comparison.png')});
  return {...pixels,elapsedMs:Math.round(elapsedMs)};
}
function checkAccepted(s,prior,after,op){
  const expected=structuredClone(prior),target=expected.clips.find(c=>c.id===s.clip);
  assert.equal(op.clipId,s.clip);
  if(!s.object){
    assert.equal(op.op,'subtitle.text');
    assert.match(op.value,/^\p{Script=Han}{8,12}。$/u);assert.match(op.value,/栅极/);assert.match(op.value,/电流/);
    target.text=op.value;assert.deepEqual(after,expected);
  }else{
    assert.equal(op.op,'object.opacity');assert.equal(op.objectId,s.object);
    const ir=after.clips.find(c=>c.id===s.clip).ir;
    const original=target.ir.objects.find(o=>o.id===s.object).opacity;
    assert.ok(Math.abs(op.value-(original+.20)/2)<1e-8);
    assert.equal(ir.tracks.length,1);assert.equal(ir.tracks[0].object,s.object);assert.equal(ir.tracks[0].property,'opacity');
    for(let f=0;f<60;f++){
      const active=f>=s.first&&f<=s.last;
      assert.ok(Math.abs(sample(ir.tracks[0].keys,f/30)-(active?op.value:original))<1e-8,'scope mismatch at F'+f);
    }
    target.ir.tracks=ir.tracks;assert.deepEqual(after,expected);
  }
}


// Narrow seek-to-visible-change probe: the actual center pixel must switch between two
// independently checked opacity states. Includes requestAnimationFrame + readback costs.
async function measureSeeks(page){
  return page.evaluate(async()=>{
    const c=document.querySelector('#screen'),ctx=c.getContext('2d'),seek=document.querySelector('#seek');
    const pixel=()=>[...ctx.getImageData(c.width/2,c.height/2,1,1).data.slice(0,3)];
    const distance=(a,b)=>Math.max(...a.map((v,i)=>Math.abs(v-b[i])));
    const frame=()=>new Promise(resolve=>requestAnimationFrame(resolve));
    const point=async(f,from)=>{
      const at=performance.now();
      seek.value=String(f/30);seek.dispatchEvent(new Event('input',{bubbles:true}));
      while(performance.now()-at<3000){
        await frame();
        const rgb=pixel();
        if(distance(rgb,from)>12)return {rgb,ms:performance.now()-at};
      }
      throw Error('No center pixel transition after seek to F'+f);
    };
    // Establish the two endpoints independently before measuring repeat accesses.
    seek.value='0.7';seek.dispatchEvent(new Event('input',{bubbles:true}));await frame();await frame();
    const inside=pixel(),outside=(await point(6,inside)).rgb,ms=[];
    if(inside[0]>=outside[0]||inside[2]<=outside[2])throw Error('Gate did not reveal the blue backing');
    for(let i=0;i<20;i++){
      const from=i%2?inside:outside,to=i%2?outside:inside;
      const step=await point(i%2?6:21,from);
      if(distance(to,step.rgb)>3)throw Error('Non-repeatable seek pixels');
      ms.push(step.ms);
    }
    ms.sort((a,b)=>a-b);
    const percentile=p=>Number(ms[Math.ceil(p*ms.length)-1].toFixed(2));
    return {inside,outside,canvas:[c.width,c.height],n:ms.length,p50Ms:percentile(.5),p95Ms:percentile(.95)};
  });
}
async function submit(page,reply){
  await page.locator('#reviewPatch').fill(JSON.stringify(reply));
  await page.locator('#reviewCheck').click();
}
async function verifyFlow(page,s,prior){
  const {note,sizes}=await annotate(page,s);
  const before=await project(page);
  const expected=structuredClone(prior);
  expected.annotations=[...(prior.annotations??[]),note];
  assert.deepEqual(before,expected);
  const brief=await handoff(page,s,note),reply=await exchange(s,brief);
  assert.equal(reply.noteId,brief.noteId);assert.equal(reply.revision,brief.revision);
  assert.equal(reply.operations.length,1);
  const op=reply.operations[0];
  assert.notDeepEqual(reply.operations,brief.example.operations,'Do not use the UI example as an assistant response');
  // Negative controls are mutations of the returned message, never substitutes for it.
  const wrong=structuredClone(reply);
  if(s.object)wrong.operations[0].objectId='base';else wrong.operations[0].clipId='subtitle-b';
  await submit(page,wrong);
  await expect(page.locator('#reviewStatus')).toContainText('不允许');
  await expect(page.locator('#reviewAccept')).toBeHidden();
  assert.equal(await revision(page),brief.revision);
  await submit(page,reply);
  await expect(page.locator('#reviewAccept')).toBeVisible();
  await expect(page.locator('#reviewDiff .review-before pre')).toHaveText(String(s.object?brief.target.opacity:brief.target.text));
  await expect(page.locator('#reviewDiff .review-after pre')).toHaveText(String(op.value));
  const comparison=await compare(page,s);
  assert.equal(await revision(page),brief.revision);
  assert.deepEqual(await project(page,true),before);
  assert.equal(await page.evaluate(()=>window.alanEditor.history()[0].status),'pending');
  await page.setViewportSize(phone);await twoFrames(page);
  await expect(page.locator('#reviewReject')).toBeInViewport();
  await expect(page.locator('#reviewAccept')).toBeInViewport();
  await page.screenshot({path:join(out,s.name+'-phone-review.png')});
  await page.locator('#reviewReject').tap();
  await expect(page.locator('#reviewStatus')).toContainText('已拒绝');
  assert.equal(await page.evaluate(()=>window.alanEditor.history()[0].status),'rejected');
  await page.locator('#reviewClose').tap();
  await page.setViewportSize(desktop);await twoFrames(page);
  assert.equal(await revision(page),brief.revision);
  assert.deepEqual(await project(page),before);
  assert.deepEqual(await handoff(page,s,note),brief);
  await submit(page,reply);
  await expect(page.locator('#reviewAccept')).toBeVisible();
  assert.equal(await revision(page),brief.revision);
  await page.locator('#reviewAccept').click();
  await expect(page.locator('#editReviewDialog')).toBeHidden();
  assert.notEqual(await revision(page),brief.revision);
  assert.equal(await page.evaluate(()=>window.alanEditor.history()[0].status),'accepted');
  const after=await project(page);
  checkAccepted(s,before,after,op);
  await page.locator('#undo').click();assert.deepEqual(await project(page),before);
  await page.locator('#redo').click();assert.deepEqual(await project(page),after);
  // Real stale response: replay the old envelope after native history has advanced the revision.
  const newBrief=await handoff(page,s,note);
  assert.notEqual(newBrief.revision,reply.revision);
  await submit(page,reply);
  await expect(page.locator('#reviewStatus')).toContainText('版本已变化');
  await expect(page.locator('#reviewAccept')).toBeHidden();
  await page.locator('#reviewClose').click();
  assert.deepEqual(await project(page),after);
  const metrics={sizes,comparison,before:hash(before),after:hash(after),
    checks:['scope refusal','unchanged during review','reject','accept only target','undo','redo','stale refusal']};
  await put(s.name+'-before.json',before);await put(s.name+'-accepted.json',after);
  console.log('Passed',s.name,JSON.stringify(metrics));
  return {after,metrics,request:brief,reply};
}
const server=await preview({configFile:false,preview:{host,port,strictPort:true,open:false}});
let browser,page;
try{
  browser=await chromium.launch({headless:true,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  page=await browser.newPage({viewport:desktop,acceptDownloads:true,hasTouch:true});
  page.setDefaultTimeout(12000);
  const errors=[],away=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',route=>{
    const dest=new URL(route.request().url());
    if(dest.origin===base||dest.protocol==='data:')return route.continue();
    away.push(dest.origin);return route.abort();
  });
  let prior=await setup(page);
  const transcript={},report={mode:values.replay?'recorded response replay':'external handoff',
    browser:browser.version(),build:JSON.parse(await readFile('dist/build-info.json','utf8'))};
  for(const s of scenario){
    const step=await verifyFlow(page,s,prior);
    prior=step.after;report[s.name]=step.metrics;
    transcript[s.name]={request:step.request,reply:step.reply};
  }
  report.seek=await measureSeeks(page);
  assert.deepEqual(errors,[]);assert.deepEqual(away,[]);
  await put('transcript.json',transcript);await put('report.json',report);
  console.log(JSON.stringify(report));
}catch(e){
  if(page){
    console.warn(await page.locator('#markStatus,#reviewStatus,#reviewFrameStatus,#notice').allTextContents().catch(()=>[]));
    await page.screenshot({path:join(out,'failure.png')}).catch(()=>{});
  }
  throw e;
}finally{
  await browser?.close();
  await new Promise(resolve=>server.httpServer.close(()=>resolve()));
}
