// Optional browser check. No fixture is bundled; use local, authorized MediaPipe
// pose.jpg, portrait.jpg, right_hands.jpg and pointing_up.jpg test images.
// node packages/alan-character-capture/vision-smoke.mjs path/to/stage path/to/fixtures [chromium]
import {chromium} from 'playwright';
import {join,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createServer} from 'node:http';
import {once} from 'node:events';
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const [stage,fixtures,executablePath]=process.argv.slice(2);
if(!stage||!fixtures)throw Error('Provide staged root and test fixture folder');
const root=dirname(fileURLToPath(import.meta.url));
const server=createServer(async(req,res)=>{
  if(req.method!=='GET'){res.writeHead(405);res.end();return}
  if(req.url==='/'){res.writeHead(200,{'Content-Type':'text/html'});res.end('<!doctype html><title>Detector smoke</title>');return}
  if(!/^\/(vision\/[a-z_\-.]+|pose\.jpg|portrait\.jpg|right_hands\.jpg|pointing_up\.jpg)$/.test(req.url)||req.url.includes('..')){res.writeHead(404);res.end();return}
  const file=req.url==='/vision/vision.mjs'?join(root,'vision.mjs'):join(req.url.startsWith('/vision/')?stage:fixtures,req.url.slice(1));
  try{
    const data=await readFile(file);
    res.writeHead(200,{'Content-Type':file.endsWith('.jpg')?'image/jpeg':file.endsWith('.task')?'application/octet-stream':
      file.endsWith('.wasm')?'application/wasm':'text/javascript'});
    res.end(data);
  }catch{res.writeHead(404);res.end()}
});
server.listen(0,'127.0.0.1');
await once(server,'listening');
const origin='http://127.0.0.1:'+server.address().port;
let browser;
try{
  browser=await chromium.launch({headless:true,executablePath,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  const context=await browser.newContext();
  const invalid=[];
  await context.route('**/*',route=>{
    const r=route.request();
    if(r.method()==='GET'&&new URL(r.url()).origin===origin)return route.continue();
    invalid.push(r.method()+' '+new URL(r.url()).origin);
    return route.abort();
  });
  const page=await context.newPage();
  await page.goto(origin);
  const result=await page.evaluate(async()=>{
    const {createVision}=await import('/vision/vision.mjs');
    const controller=new AbortController();
    const events=[];
    const engine=await createVision({signal:controller.signal,onProgress:v=>{if(v.stage==='verified')events.push(v.part)}});
    const frames=[];
    try{
      for(const [i,name] of ['pose','portrait','right_hands','pointing_up'].entries()){
        const img=new Image();img.src='/'+name+'.jpg';await img.decode();
        const frame=await engine.detect(img,i*1.1+.033);
        frames.push({t:frame.t,pose:frame.pose?.landmarks.length,world:frame.pose?.worldLandmarks.length,
          face:frame.face?.landmarks.length,blendshapes:Object.keys(frame.face?.blendshapes??{}).length,
          matrix:frame.face?.matrix.length,hands:frame.hands.map(x=>x.landmarks.length),ms:frame.inferenceMs});
      }
      controller.abort();
      const cancellation=await engine.detect(null,8).then(()=>false,e=>e.name==='AbortError');
      return {events,initMs:engine.info.ms,frames,cancellation};
    }finally{engine.close()}
  });
  assert.deepEqual(invalid,[]);
  assert.equal(result.cancellation,true);
  assert.deepEqual(result.events,['wasm','body','hands','face']);
  const [pose,face,hands,point]=result.frames;
  assert.equal(pose.pose,33);assert.equal(pose.world,33);assert.equal(face.face,478);
  assert.equal(face.blendshapes,52);assert.equal(face.matrix,16);
  assert.deepEqual(hands.hands,[21,21]);assert.deepEqual(point.hands,[21]);
  console.log(JSON.stringify({...result,invalid},null,2));
}finally{await browser?.close();server.close()}
