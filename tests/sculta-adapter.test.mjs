import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash,randomBytes} from 'node:crypto';
import {generateSculta,readRequest} from '../server/sculta/provider.mjs';
import {once} from 'node:events';
import {execFile} from 'node:child_process';
import {mkdtemp,readFile,rm,access} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {Readable} from 'node:stream';
import {createScultaServer} from '../server/sculta/service.mjs';
import {checkBlueprint} from '../server/sculta/checks.mjs';

const flange={template:'flange',parameters:{}},mosfet={template:'mosfet',parameters:{}};
const hash=b=>createHash('sha256').update(b).digest('hex');
const unpack=(result,key)=>Buffer.from(result.files[key].base64,'base64');

test('typed recipes only: reject passthrough language, command, file, URL and unsupported dimensions',async()=>{
 for(const input of [null,[],{}, {template:'../../outside'}, {...flange,source:'load("example")'}, {...flange,args:['--out']},
  {...flange,env:{PATH:'x'}}, {...flange,url:'https://example.invalid/'}, {...flange,parameters:{width:1e5}},
  {...flange,parameters:{thickness:0}}, {...mosfet,parameters:{leadLength:'12'}}, {...mosfet,parameters:{leadLength:NaN}},
  JSON.parse('{"template":"flange","parameters":{"__proto__":{"file":"x"}}}')])
  await assert.rejects(generateSculta(input),{code:'INVALID_REQUEST'});
});

test('the actual pinned external engine generates checked flange and assembly exports',async()=>{
 for(const input of [flange,mosfet]){
  const r=await generateSculta(input);
  assert.equal(r.engine,'sculta-3d@0.4.6');
  assert.equal(r.model.unit,'mm');
  for(const key of ['glb','stl','step','png','svg']){
   const b=unpack(r,key);
   assert.ok(b.length>128);assert.equal(b.length,r.files[key].bytes);assert.equal(hash(b),r.files[key].sha256);
  }
  const b=unpack(r,'glb'),g=JSON.parse(b.subarray(20,20+b.readUInt32LE(12)));
  const names=input===flange?['plate']:['body','tab','die','gate','drain','source'];
  assert.deepEqual(g.nodes.map(x=>x.name).sort(),names.sort());
  if(input===flange){
   assert.deepEqual(g.accessors[0].max.map((v,i)=>Math.round((v-g.accessors[0].min[i])*1e6)/1e3),[40,4,20]);
   assert.equal((unpack(r,'step').toString().match(/CYLINDRICAL_SURFACE/g)??[]).length,5);
  }
 }
});

test('bounded reader refuses oversized chunked or malformed data before compilation',async()=>{
 const stream=(...buffers)=>Readable.from(buffers);
 await assert.rejects(readRequest(stream(Buffer.alloc(16384),Buffer.alloc(1))),{code:'BODY_TOO_LARGE'});
 await assert.rejects(readRequest(stream(Buffer.from([0xff]))),{code:'INVALID_REQUEST'});
});

test('single-slot admission, cancellation, deadline and recovery',async()=>{
 const ac=new AbortController();
 const running=generateSculta(flange,{signal:ac.signal});
 await assert.rejects(generateSculta(mosfet),{code:'BUSY'});
 setTimeout(()=>ac.abort(),35);
 await assert.rejects(running,{code:'CANCELLED'});
 await assert.rejects(generateSculta(flange,{timeoutMs:5}),{code:'TIMEOUT'});
 const stopped=AbortSignal.abort();
 await assert.rejects(generateSculta(mosfet,{signal:stopped}),{code:'CANCELLED'});
 assert.equal((await generateSculta(mosfet)).model.template,'mosfet');
});

function runCli(where,request){
 return new Promise((resolve,reject)=>{
  const child=execFile(process.execPath,['server/sculta/cli.mjs','generate','--out',where],
   {timeout:30000},(err,stdout,stderr)=>err?reject(new Error(stderr)):resolve(JSON.parse(stdout)));
  child.stdin.end(JSON.stringify(request));
 });
}
test('real loopback API authenticates, bounds inputs and matches one-shot CLI bytes',async t=>{
 const temp=await mkdtemp(join(tmpdir(),'alan-sculta-test-'));
 t.after(()=>rm(temp,{recursive:true,force:true}));
 const token=randomBytes(32).toString('base64url');
 assert.throws(()=>createScultaServer());
 assert.throws(()=>createScultaServer({token:'password'}));
 assert.throws(()=>createScultaServer({token,origin:'https://example.invalid/route'}));
 const server=createScultaServer({token});
 server.listen(0,'127.0.0.1');await once(server,'listening');
 t.after(()=>new Promise(resolve=>server.close(resolve)));
 const endpoint='http://127.0.0.1:'+server.address().port+'/api/sculta/generate';
 const post=(body,headers={},url=endpoint)=>fetch(url,{method:'POST',body,
  headers:{'Content-Type':'application/json',Authorization:'Bearer '+token,...headers}});
 const req=JSON.stringify(flange);
 for(const [call,status] of [
  [()=>post(req,{Authorization:''}),401],
  [()=>post(req,{Authorization:'Bearer '+token.slice(1)}),401],
  [()=>post(req,{Origin:'https://other.invalid'}),403],
  [()=>post(req,{'Sec-Fetch-Site':'cross-site'}),403],
  [()=>post(req,{'Content-Type':'text/plain'}),415],
  [()=>post(req,{},endpoint+'?command=x'),404],
  [()=>post(' '.repeat(16385)),413],
  [()=>post('{'),400],
  [()=>post(JSON.stringify({...flange,source:'load("file")'})),400]
 ]){
  const r=await call();assert.equal(r.status,status);
  const msg=await r.text();
  assert.ok(!msg.includes(token));assert.ok(JSON.parse(msg).error.code);
  assert.equal(r.headers.get('access-control-allow-origin'),null);
 }
 const dest=join(temp,'verified');
 const cli=await runCli(dest,flange);
 const response=await post(req);
 assert.equal(response.status,200);
 const result=await response.json();
 const canonical=await readFile(join(dest,'result.json'),'utf8');
 assert.deepEqual(result,JSON.parse(canonical));
 assert.equal(result.source,await readFile(join(dest,'model.sculta'),'utf8'));
 for(const [k,f] of Object.entries(result.files)){
  const data=await readFile(join(dest,f.name));
  assert.equal(hash(data),cli.files[k]);assert.deepEqual(data,unpack(result,k));
 }
 await assert.rejects(runCli(dest,mosfet),/DESTINATION/);
 assert.equal(await readFile(join(dest,'result.json'),'utf8'),canonical);
 const invalid=join(temp,'invalid');
 await assert.rejects(runCli(invalid,{...flange,arbitrary:'x'}),/INVALID_REQUEST/);
 await assert.rejects(access(invalid),{code:'ENOENT'});
});

test('reject active, external or escaped SVG instead of returning it for download',()=>{
 const svg=x=>Buffer.from('<svg xmlns="http://www.w3.org/2000/svg">'+x+'</svg>');
 checkBlueprint(svg('<text x="12">40 mm</text>'));
 for(const attack of ['<script/>','<rect onload="x"/>','<image href="x"/>','<text>&#60;</text>',
  '<line stroke="url(other)"/>','<foreignObject/>','<!DOCTYPE>'])
  assert.throws(()=>checkBlueprint(svg(attack)));
});
