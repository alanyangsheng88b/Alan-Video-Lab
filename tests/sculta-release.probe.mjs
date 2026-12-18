// SPDX-License-Identifier: GPL-3.0-or-later
// Standalone CI gate: only two public JSON fixtures. No user DSL, credentials or model assets.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {lstatSync,mkdirSync,mkdtempSync,readFileSync,readdirSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {parseArgs} from 'node:util';
import {pathToFileURL} from 'node:url';

const provider=resolve('server/sculta'),pkg=join(provider,'node_modules/sculta-3d');
const version='0.4.6',engine='sculta-3d@'+version;
const integrity='sha512-RX7CRVzm3YJAaUkHTI7aRFLA+DwK/mBAJDiuO6fm9vUTT/U7Yosb4D7TSc0BLl2ytF/lDrQ+Mni5nTBeM0BETw==';
const wasmSha='ecc2059dc9b40a2a5a0be4de0147a12227dbd45405714ecfccac6bb23f4513d3';
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const readJson=path=>JSON.parse(readFileSync(path,'utf8'));
const bins={sculta:'bin/sculta.mjs','sculta-3d':'bin/sculta.mjs',
  'sculta-mcp':'bin/sculta-mcp.mjs','sculta-3d-mcp':'bin/sculta-mcp.mjs'};

function lockCheck(){
  const expected={'sculta-3d':version};
  const p=readJson(join(provider,'package.json'));
  assert.equal(p.private,true);
  assert.deepEqual(p.dependencies,expected);
  const lock=readJson(join(provider,'package-lock.json'));
  assert.equal(lock.lockfileVersion,3);
  assert.deepEqual(Object.keys(lock.packages).sort(),['','node_modules/sculta-3d']);
  assert.deepEqual(lock.packages[''].dependencies,expected);
  const dep=lock.packages['node_modules/sculta-3d'];
  assert.equal(dep.version,version);
  assert.equal(dep.license,'GPL-3.0-or-later');
  assert.equal(dep.resolved,'https://registry.npmjs.org/sculta-3d/-/sculta-3d-0.4.6.tgz');
  assert.equal(dep.integrity,integrity);
  assert.deepEqual(dep.bin,bins);
  const root=readJson('package.json');
  for(const key of ['dependencies','devDependencies','optionalDependencies'])
    assert.equal(root[key]?.['sculta-3d'],undefined,'Do not add the runtime to the browser build');
  console.log(engine,'isolated manifest and lock verified');
}

function run(args,input='',cwd=provider){
  // Use only fixed executables/arguments. The child gets no inherited auth, NODE_OPTIONS or log target.
  const r=spawnSync(process.execPath,args,{cwd,input,encoding:'utf8',env:{},timeout:30000,
    killSignal:'SIGKILL',maxBuffer:4*1024*1024});
  if(r.error)throw r.error;
  assert.equal(r.status,0,(r.stderr||r.stdout||'subprocess failed').slice(0,500));
  return r.stdout;
}

async function engineCheck(){
  const p=readJson(join(pkg,'package.json'));
  assert.equal(p.name,'sculta-3d');assert.equal(p.version,version);
  assert.equal(p.license,'GPL-3.0-or-later');assert.deepEqual(p.bin,bins);
  assert.equal(p.exports['.'].node,'./lib/index.mjs');
  assert.equal(p.exports['.'].workerd,'./lib/workerd.mjs');
  assert.equal(sha(readFileSync(join(pkg,'wasm/sculta.wasm'))),wasmSha);
  const cli=(args,input)=>run(['--permission','--allow-fs-read='+pkg,join(pkg,bins.sculta),...args],input,pkg);
  assert.equal(cli(['--version']).trim(),'sculta '+version);
  const code='units("mm")\nprobe = box(40,20,4)';
  const ok=JSON.parse(cli(['eval','--strict','--json','-'],code+'\n'));
  assert.equal(ok.ok,true);assert.deepEqual(ok.parts.probe.size,[40,20,4]);
  assert.equal(ok.parts.probe.watertight,true);
  const {loadSculta}=await import(pathToFileURL(join(pkg,p.exports['.'].node)).href);
  const session=(await loadSculta()).createSession();
  try{
    const cut=code+' | cut(cyl(2,8)) | cut(cyl(1,8) | move(10,0,0))';
    const plate=session.eval(cut,{strict:true}).parts.probe;
    assert.equal(plate.genus,2);assert.equal(plate.watertight,true);
    const before=Buffer.from(session.exportSceneBytes('glb')),rev=session.syncStatus().rev;
    // npm 0.4.6 is not the current repository language: a mesh list must fail, not silently change state.
    assert.throws(()=>session.eval('probe = box(1,1,1)\nbad = union([sphere(1),sphere(2)])',{strict:true}),/expected mesh/);
    assert.equal(session.syncStatus().rev,rev);
    assert.deepEqual(Buffer.from(session.exportSceneBytes('glb')),before);
  }finally{session.free()}
  const requests=[
    {id:1,method:'initialize',params:{protocolVersion:'2024-11-05',capabilities:{},clientInfo:{name:'alan-cad-check',version:'1'}}},
    {method:'notifications/initialized'},
    {id:2,method:'tools/list',params:{}},
    {id:3,method:'tools/call',params:{name:'eval',arguments:{code,strict:true}}},
    {id:4,method:'tools/call',params:{name:'inspect',arguments:{part:'probe'}}}
  ];
  const response=cli(['mcp'],requests.map(x=>JSON.stringify({jsonrpc:'2.0',...x})+'\n').join(''))
    .trim().split('\n').map(JSON.parse);
  assert.deepEqual(response.map(x=>x.id),[1,2,3,4]);
  const [init,list,build,inspect]=response.map(x=>x.result);
  assert.deepEqual(init.serverInfo,{name:'sculta-mcp',version});
  assert.equal(init.protocolVersion,'2024-11-05');
  const tools=list.tools.map(t=>t.name).sort();
  assert.deepEqual(tools,['eval','export','inspect','tx']);
  for(const reply of [build,inspect]){
    assert.equal(reply.isError,false);
    assert.match(reply.content[0].text,/probe:.*WT=ok.*size=\[40\.00,20\.00,4\.00\]/);
  }
  console.log(engine,'CLI, JS rollback and stdio handshake verified',init.protocolVersion,tools);
}

const formats={
  glb:['model.glb','model/gltf-binary'],stl:['model.stl','model/stl'],step:['model.step','model/step'],
  png:['preview.png','image/png'],svg:['blueprint.svg','image/svg+xml']
};
const names=['model.sculta','result.json',...Object.values(formats).map(([file])=>file)];

function verifyResult(folder,example){
  assert.ok(lstatSync(folder).isDirectory());
  assert.deepEqual(readdirSync(folder).sort(),[...names].sort());
  const bytes={};
  for(const file of names){
    const path=join(folder,file),stat=lstatSync(path);
    assert.ok(stat.isFile()&&stat.size>0&&stat.size<8*1024*1024);
    bytes[file]=readFileSync(path);
  }
  const result=JSON.parse(bytes['result.json']);
  assert.equal(result.version,1);assert.equal(result.engine,engine);
  assert.equal(result.model.template,example);assert.equal(result.model.unit,'mm');
  assert.equal(bytes['model.sculta'].toString(),result.source);
  assert.match(result.source,/^units\("mm"\)\n/);
  assert.deepEqual(Object.keys(result.files).sort(),Object.keys(formats).sort());
  for(const [key,[file,mime]] of Object.entries(formats)){
    const meta=result.files[key],b=bytes[file];
    assert.equal(meta.name,file);assert.equal(meta.mime,mime);
    assert.equal(meta.bytes,b.length);assert.equal(meta.sha256,sha(b));
    assert.equal(meta.base64,b.toString('base64'));
  }
  assert.equal(bytes['preview.png'].subarray(0,8).toString('hex'),'89504e470d0a1a0a');
  assert.match(bytes['model.step'].toString('utf8'),/^ISO-10303-21;/);
  const stl=bytes['model.stl'];
  assert.equal(84+50*stl.readUInt32LE(80),stl.length);
  // A download-only regression guard for this fixed generator, not a general SVG sanitizer.
  const svg=bytes['blueprint.svg'].toString('utf8');
  assert.match(svg,/^<svg\s/);
  assert.doesNotMatch(svg,/<(?:script|foreignObject|image|use|style)\b|\son\w+\s*=|href\s*=|<!|url\((?!#)/i);
  const glb=bytes['model.glb'];
  assert.equal(glb.toString('ascii',0,4),'glTF');assert.equal(glb.readUInt32LE(4),2);
  assert.equal(glb.readUInt32LE(8),glb.length);assert.equal(glb.toString('ascii',16,20),'JSON');
  const g=JSON.parse(glb.subarray(20,20+glb.readUInt32LE(12)));
  const expected=example==='flange'?['plate']:['body','die','drain','gate','source','tab'];
  assert.deepEqual(g.nodes.map(n=>n.name).sort(),expected);
  assert.deepEqual(result.model.parts.map(p=>p.id).sort(),expected);
  if(example==='flange'){
    const pos=g.accessors[g.meshes[g.nodes[0].mesh].primitives[0].attributes.POSITION];
    const mm=pos.max.map((v,i)=>Math.round((v-pos.min[i])*1e6)/1e3);
    assert.deepEqual(mm,[40,4,20]); // glTF is Y-up, metres.
    assert.equal((bytes['model.step'].toString().match(/CYLINDRICAL_SURFACE/g)??[]).length,5);
  }
  return bytes;
}

// This is the edge request handler inside Node, not the deployed Worker or its authorization gate.
async function compareHandler(input,first){
  const {createCadWorker}=await import('../server/sculta-edge/api.mjs');
  const {compileScultaRequest}=await import('../src/sculta-model.mjs');
  const {loadSculta}=await import(pathToFileURL(join(pkg,'lib/index.mjs')).href);
  const origin='https://studio.example.test';
  const worker=createCadWorker({frontendOrigin:origin,compile:compileScultaRequest,loadEngine:loadSculta});
  const response=await worker.fetch(new Request('https://engine.example.test/api/sculta/generate',{
    method:'POST',headers:{Origin:origin,'Content-Type':'text/plain;charset=UTF-8'},body:input
  }));
  assert.equal(response.status,200);
  const a=JSON.parse(first['result.json']),b=await response.json();
  assert.deepEqual(b.model,a.model);assert.equal(b.source,a.source);assert.equal(b.engine,a.engine);
  for(const key of Object.keys(formats)){
    const f=b.files[key];
    assert.equal(f.sha256,sha(Buffer.from(f.base64,'base64')));
    assert.equal(f.sha256,a.files[key].sha256,key+' content differs across CLI / edge handler');
  }
}

async function collect(choice,out){
  mkdirSync(out,{mode:0o700}); // Must be fresh. Never upload the package tree or the working directory.
  const scratch=mkdtempSync(join(tmpdir(),'alan-cad-'));
  try{await generateFixtures(choice,out,scratch)}
  finally{rmSync(scratch,{recursive:true,force:true})}
}
async function generateFixtures(choice,out,scratch){
  const commit=process.env.GITHUB_SHA??null;
  assert.ok(commit===null||/^[0-9a-f]{40}$/.test(commit));
  const manifest={version:1,commit,engine,integrity,wasmSha256:wasmSha,
    lockSha256:sha(readFileSync(join(provider,'package-lock.json'))),examples:{}};
  for(const example of choice==='all'?['flange','mosfet']:[choice]){
    const input=readFileSync('tests/fixtures/sculta/'+example+'.json');
    assert.deepEqual(JSON.parse(input),{template:example,parameters:{}});
    const generate=index=>{
      const folder=join(scratch,example+index);
      run([join(provider,'cli.mjs'),'generate','--out',folder],input);
      return verifyResult(folder,example);
    };
    const first=generate(1),second=generate(2);
    await compareHandler(input,first);
    const dest=join(out,example);mkdirSync(dest);
    const record=manifest.examples[example]={};
    for(const [file,bytes] of Object.entries({'request.json':input,...first})){
      const sha256=sha(bytes);
      if(file!=='request.json')assert.equal(sha(second[file]),sha256,example+'/'+file+' is not reproducible');
      record[file]={sha256,bytes:bytes.length};
      writeFileSync(join(dest,file),bytes,{flag:'wx'});
    }
    console.log(example,'two CLI runs match; all 5 file digests agree with the Node-hosted edge handler',record['model.glb']);
  }
  writeFileSync(join(out,'public-manifest.json'),JSON.stringify(manifest,null,2)+'\n',{flag:'wx'});
}

const {values}=parseArgs({options:{preflight:{type:'boolean'},'engine-only':{type:'boolean'},
  out:{type:'string'},example:{type:'string',default:'all'}}});
assert.ok(['all','flange','mosfet'].includes(values.example),'Expected all, flange or mosfet');
lockCheck();
if(!values.preflight){
  await engineCheck();
  if(!values['engine-only']){
    assert.ok(values.out,'Supply --out NEW_DIRECTORY for generated public examples');
    await collect(values.example,resolve(values.out));
  }
}
