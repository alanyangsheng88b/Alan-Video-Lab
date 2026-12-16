import test from 'node:test';
import assert from 'node:assert/strict';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {tmpdir} from 'node:os';
import {mkdtemp, writeFile, rm, readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {createHash, randomBytes} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {scene,clip} from './scene.mjs';
import {normalizeProject, soundtrack} from '../project.mjs';
import {createMotionService} from '../server.mjs';

const exec = promisify(execFile);
const sha = b=>createHash('sha256').update(b).digest('hex');
const cli = fileURLToPath(new URL('../cli.mjs', import.meta.url));
const sleep = ms=>new Promise(r=>setTimeout(r,ms));
const run = (input, output) => exec(process.execPath, [cli, input, output], {timeout:60_000});
const project = (c=clip())=>({ratio:'16:9', fps:30, clips:[c]});

test('camera-free motion path accepts only supported SceneIR; no silent 3D, data or effect loss', () => {
  for (const orientation of ['landscape', 'portrait']) {
    const p = normalizeProject(scene('cinema', orientation));
    assert.equal(p.width, orientation==='portrait'?1080:1920);
    assert.equal(p.height, orientation==='portrait'?1920:1080);
    assert.equal(p.frames, 180);
  }
  for (const patch of [
    {motion:null}, {version:1}, {unknown:'anything'}, {duration:1e4},
    {presenter:{}}, {captions:[{start:0,end:1,text:'missing'}]},
    {objects:[{id:'block',name:'demo',shape:'box',position:[0,0,0],rotation:[0,0,0],scale:[1,1,1],
      color:'#abcdef',opacity:1,metalness:0,roughness:0}]}
  ]) assert.throws(()=>normalizeProject({...scene(),...patch}));
  for (const patch of [
    {offset:-1}, {start:61}, {duration:7}, {asset:'x'}, {track:7}, {kind:'image'},
    {ir:{...scene(),motion:{...scene().motion,url:'file:///tmp/anything'}}}
  ]) assert.throws(()=>normalizeProject(project({...clip(),...patch})));
  assert.throws(()=>normalizeProject({...project(),assets:[{}]}));
  assert.throws(()=>normalizeProject({...project(),fps:3000}));
  assert.throws(()=>normalizeProject({...project(),ratio:'3:4'}));
  for(const [ratio,width,height] of [['4:3',1440,1080],['1:1',1080,1080],['16:9',1920,1080]]){
    const output=normalizeProject({...project(clip(scene('ui','portrait'))),ratio});
    assert.deepEqual([output.width,output.height,output.clips[0].ir.motion.orientation],[width,height,'portrait']);
  }
  assert.throws(()=>normalizeProject({...project(),motionProjectVersion:2}));
  assert.equal(normalizeProject({...project(),motionProjectVersion:1,fps:60}).frames,360);
});
test('split, mute, trim and delayed clips reuse the same SceneIR audio samples', () => {
  const c = clip();
  const reference = soundtrack(normalizeProject(c.ir));
  assert.ok(reference.some(Boolean));
  const p = project({...c,duration:2.25});
  p.clips.push({...c,id:'two',start:2.25,duration:3.75,offset:2.25});
  assert.deepEqual(soundtrack(normalizeProject(p)), reference);
  const slice = soundtrack(normalizeProject(project({...c,offset:1.25,start:.5,duration:2})));
  assert.deepEqual(slice.subarray(24000), reference.subarray(60000,156000));
  assert.ok(!slice.subarray(0,24000).some(Boolean));
  assert.throws(()=>normalizeProject({...p,muted:[2]}));
});
test('CLI encodes and decodes a real portrait MP4, and never overwrites a prior good render', async t => {
  const dir=await mkdtemp(join(tmpdir(),'alan-cli-test-'));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  const input=join(dir,'project.json'), output=join(dir,'out.mp4');
  const c=clip(scene('type','portrait')); c.duration=1;
  await writeFile(input,JSON.stringify({...project(c),ratio:'9:16'}));
  const {stdout}=await run(input,output);
  const bytes=await readFile(output);
  assert.equal(JSON.parse(stdout).sha256,sha(bytes));
  const {stdout:info}=await exec('ffprobe',['-v','error','-count_frames','-show_streams','-of','json',output]);
  const [v,a]=JSON.parse(info).streams;
  assert.deepEqual([v.width,v.height,v.codec_name,v.nb_read_frames,v.r_frame_rate],[1080,1920,'h264','30','30/1']);
  assert.deepEqual([a.codec_name,a.sample_rate],['aac','48000']);
  await assert.rejects(run(input,output));
  assert.equal(sha(await readFile(output)),sha(bytes));
});
test('HTTP: token + origin, schema, coalescing, isolated readback, cancellation and delete', async t => {
  const token=randomBytes(32).toString('hex'), other=randomBytes(32).toString('hex');
  const service=await createMotionService({tokens:[sha(token),sha(other)],timeoutMs:60_000});
  const {server}=service;
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  t.after(()=>service.close());
  const url='http://127.0.0.1:'+server.address().port+'/v1/motion/jobs';
  const fetchJob=(path='',method='GET',data,auth=token,headers={})=>fetch(url+path,{
    method,body:data&&JSON.stringify(data),
    headers:{'content-type':'application/json',authorization:'Bearer '+auth,...headers}});
  const post=(body,token,headers)=>fetchJob('','POST',body,token,headers);
  assert.equal((await post(scene(),'x'.repeat(32))).status,401);
  assert.equal((await post(scene(),token,{origin:'https://invalid.example'})).status,403);
  assert.equal((await post(scene(),token,{'content-type':'text/plain'})).status,415);
  assert.equal((await post({x:'x'.repeat(524288)})).status,413);
  assert.equal((await post({bad:'x'})).status,422);
  const raw = project({...clip(), duration:1});
  const created=await post(raw);
  assert.equal(created.status,202);
  const job=await created.json(),path='/'+job.id;
  const dup=await (await post(raw)).json();
  assert.equal(dup.id,job.id);
  assert.equal((await fetchJob(path,'GET',undefined,other)).status,404);
  const queued=await (await post(scene('science'))).json();
  assert.equal((await post(scene('ui'))).status,429);
  assert.equal((await fetchJob('/'+queued.id,'DELETE')).status,204);
  const waitUntil=async(id,condition)=>{
    for(let i=0;i<300;i++){
      const j=await (await fetchJob('/'+id)).json();
      if(condition(j))return j;
      if(j.status==='failed')assert.fail(JSON.stringify(j));
      await sleep(100);
    }
    assert.fail('job timed out');
  };
  const done=await waitUntil(job.id,j=>j.status==='completed');
  assert.equal(done.rendered,done.frames);
  assert.equal((await fetchJob(path+'/file','GET',undefined,other)).status,404);
  const file=await fetchJob(path+'/file');
  assert.equal(file.status,200);
  assert.equal(sha(Buffer.from(await file.arrayBuffer())),done.sha256);
  const hit=await post(raw);
  assert.equal(hit.status,200); assert.equal((await hit.json()).id,job.id);
  assert.equal((await fetchJob(path,'DELETE')).status,204);
  assert.equal((await fetchJob(path)).status,404);
  const active=await (await post(scene('ui'))).json();
  await waitUntil(active.id,j=>j.rendered>0);
  assert.equal((await fetchJob('/'+active.id,'DELETE')).status,204);
  assert.equal((await fetchJob('/'+active.id+'/file')).status,404);
});

test('HTTP: bounded timeout terminates the isolated worker; failed jobs expire and can be retried', async t=>{
  const secret=randomBytes(32).toString('hex');
  await assert.rejects(createMotionService({tokens:[]}));
  await assert.rejects(createMotionService({tokens:[sha(secret)],origin:'http://not-https.example'}));
  const service=await createMotionService({tokens:[sha(secret)],timeoutMs:10,ttlMs:800});
  await new Promise(r=>service.server.listen(0,'127.0.0.1',r));
  t.after(()=>service.close());
  const url='http://127.0.0.1:'+service.server.address().port+'/v1/motion/jobs';
  const headers={'content-type':'application/json',authorization:'Bearer '+secret};
  const start=async()=> (await fetch(url,{method:'POST',headers,body:JSON.stringify(scene())})).json();
  const {id}=await start();
  const path=url+'/'+id;
  let failed;
  for(let i=0;i<100;i++){
    const item=await (await fetch(path,{headers})).json();
    if(item.status==='failed'){failed=item;break;}
    await sleep(20);
  }
  assert.equal(failed?.error,'timeout');
  assert.equal((await fetch(path+'/file',{headers})).status,409);
  assert.notEqual((await start()).id,id);
  await sleep(850);
  assert.equal((await fetch(path,{headers})).status,404);
});
