// Private loopback contract only. The upstream is a deterministic HTTP stub,
// not evidence of a live model. No network access outside the two processes.
import {once} from 'node:events';
import {createServer} from 'node:http';
import {spawn} from 'node:child_process';
import {randomUUID} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import {makeRequest} from '../src/one-ai-assistant.mjs';
const calls=[];
const fake=createServer(async(req,res)=>{
 let body='';
 for await(const data of req)body+=data;
 const data=JSON.parse(body);
 calls.push(JSON.parse(data.messages.at(-1).content));
 const command=calls.length===1?{op:'motion',motion:'wave'}:{op:'delete'};
 res.end(JSON.stringify({choices:[{message:{content:JSON.stringify(command)}}]}));
});
fake.listen(0,'127.0.0.1');await once(fake,'listening');
const target='https://editor.example.invalid',secret=randomUUID();
const bridge=spawn(process.execPath,[fileURLToPath(new URL('../server/ai.mjs',import.meta.url))],{
 env:{AI_PROVIDER:'ollama',AI_ENDPOINT:'http://127.0.0.1:'+fake.address().port+'/fake',
 ALAN_ASSISTANT_ORIGIN:target,ALAN_ASSISTANT_PROXY_KEY:secret},
 stdio:['ignore','pipe','inherit']});
const api='http://127.0.0.1:8787/api/alan/assistant';
const headers={origin:target,'x-alan-proxy-key':secret,'Content-Type':'application/json'};
const req=makeRequest('让 Alan 挥手');
const post=(data=req,h=headers)=>fetch(api,{method:'POST',headers:h,body:JSON.stringify(data)});
try{
 await Promise.race([once(bridge.stdout,'data'),once(bridge,'exit').then(()=>{throw Error('The isolated bridge could not start; check local port 8787.')})]);
 assert.equal((await post(req,{...headers,origin:'https://bad.example.invalid'})).status,403);
 assert.equal((await post(req,{...headers,'x-alan-proxy-key':'bad'})).status,403);
 assert.equal((await post({...req,project:{clips:[]}})).status,400);
 assert.deepEqual(await (await fetch(api,{headers})).json(),{version:1,enabled:true});
 assert.deepEqual(calls,[]);
 assert.deepEqual(await (await post()).json(),{requestId:req.requestId,command:{op:'motion',motion:'wave'}});
 assert.equal((await post()).status,502);
 assert.deepEqual(calls,[{prompt:req.prompt},{prompt:req.prompt}]);
 console.log('PASS: loopback assistant guard, request minimization and untrusted response validation (stub model).');
}finally{bridge.kill();fake.closeAllConnections();fake.close()}
