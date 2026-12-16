import { test, expect } from '@playwright/test';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';

test('private client sends the same-origin write header expected by the TLS gateway', async ({page})=>{
  const js=await readFile('apps/alan-v4-studio/neural/worker-client.mjs','utf8');
  const writes: {method: string; origin?:string; referrer?:string}[]=[];
  const cap={available:true,provider:'TripoSR',requiresAlpha:true,rigging:false,expressions:false,gaussian:false,
    retentionSeconds:3600,consent:'process-v1',qualities:['standard'],maxBytes:10485760,maxPixels:12000000,
    accept:['image/png'],registry:{version:4,profiles:{cpu:{available:true,provider:'triposr-cpu'},high:{available:false},ultra:{available:false}}}};
  let base='';
  const respond=(res:import('node:http').ServerResponse,status:number,data:unknown)=>{
    res.writeHead(status,{'Content-Type':'application/json'});res.end(JSON.stringify(data));
  };
  const id='0123456789abcdef0123456789abcdef';
  const server=createServer(async (req,res)=>{
    res.setHeader('Referrer-Policy','no-referrer');
    if(req.url==='/')return void res.end('<meta name="referrer" content="no-referrer"><h1>Loopback request contract</h1>');
    if(req.url==='/worker-client.mjs'){res.setHeader('Content-Type','text/javascript');return void res.end(js)}
    if(req.url==='/v1/capabilities')return respond(res,200,cap);
    if(req.method!=="POST" && req.method!=="DELETE"){res.writeHead(404);return void res.end()}
    writes.push({method:req.method??'',origin:req.headers.origin,referrer:req.headers.referer});
    if(req.headers.origin!==base)return respond(res,403,{error:'cross_origin_denied'});
    if(req.method==='DELETE'){res.writeHead(204);return void res.end()}
    const h=createHash('sha256');for await (const data of req)h.update(data);
    return respond(res,202,{id,status:'queued',stage:'queued',quality:'standard',sourceSha256:h.digest('hex'),error:null});
  });
  await new Promise<void>(resolve=>server.listen(0,'127.0.0.1',resolve));
  try{
    const address=server.address();if(!address||typeof address==='string')throw Error('loopback address missing');
    base='http://127.0.0.1:'+address.port;
    await page.goto(base);
    const ok=await page.evaluate(async ()=>{
      const url='/worker-client.mjs';
      const {createWorkerClient}=await import(url);
      const api=createWorkerClient();
      const cap=await api.capabilities();
      const fixture=new Blob([new Uint8Array([137,80,78,71,13,10,26,10,0,0,0,13,73,72,68,82,0,0,0,32,0,0,0,32,8,6,0,0,0])],{type:'image/png'});
      const item=await api.submit(fixture,cap,{quality:'standard',consent:true});
      await api.erase(item.id);
      return item.id;
    });
    expect(ok).toBe(id);
    expect(writes.map(({method,origin})=>[method,origin])).toEqual([['POST',base],['DELETE',base]]);
    expect(writes.every(w=>!w.referrer||w.referrer===base+'/')).toBe(true);
  }finally{server.closeAllConnections();await new Promise<void>(resolve=>server.close(()=>resolve()))}
});
