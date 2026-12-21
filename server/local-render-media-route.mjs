// Local Playwright-only route adapter; no HTTP service, arbitrary path
// resolution, production route or remote compute. The existing blanket
// loopback restriction stays installed. A later caller supplies the verified
// stage from withStagedLocalMedia and invokes the localRender-only method.
import {randomBytes} from 'node:crypto';
import {localMediaOrigin,localMediaRoutePath,localVideoTicket} from '../src/local-render-media-bridge.mjs';
import {readVerifiedLocalMediaBytes} from './local-media-stage.mjs';

export async function withLocalRenderVideoRoute(page,origin,stage,invoke,{signal}={}){
 const root=localMediaOrigin(origin),plan=stage?.plan;
 if(!plan||!(stage.staged instanceof Map)||typeof invoke!=='function'||stage.staged.size!==plan.media.length)
  throw Error('Verified local staged media required');
 const ticket=localVideoTicket(plan,randomBytes(16).toString('hex')),routes=[],claimed=new Set(),delivered=new Set();
 for(const pin of plan.media){
  const row=stage.staged.get(pin.key);
  if(!row||row.pin.key!==pin.key||row.pin.bytes!==pin.bytes||row.pin.sha256!==pin.sha256||
    row.pin.kind!==pin.kind||row.pin.decoder!==pin.decoder||row.meta.kind!==pin.kind||
    pin.kind==='video'&&row.meta.audioExcluded!==true)
   throw Error('Verified local staged media mismatch');
 }
 try{
  for(const pin of ticket.media){
   const url=root+localMediaRoutePath(ticket.token,pin.index),row=stage.staged.get(pin.key);
   const handler=async route=>{
    if(route.request().url()!==url||route.request().method()!=='GET'||claimed.has(pin.index)||signal?.aborted){await route.abort('blockedbyclient');return}
    claimed.add(pin.index);
    // Do not send a pathname, or trust a stale stat: read/verify exactly the
    // stage bytes that will be fulfilled. Browser independently rehashes.
    try{
     const body=await readVerifiedLocalMediaBytes(row.file,row.pin,signal);
     await route.fulfill({status:200,headers:{'content-type':'video/webm','content-length':String(body.length),'cache-control':'no-store','x-content-type-options':'nosniff'},body});
     delivered.add(pin.index);
    }catch{await route.abort('blockedbyclient').catch(()=>{});throw Error('Verified local visual media delivery failed')}
   };
   await page.route(url,handler);routes.push([url,handler]);
  }
  signal?.throwIfAborted();
  const result=await invoke(ticket);
  signal?.throwIfAborted();
  if(delivered.size!==ticket.media.length)throw Error('Not all verified local visual media was consumed');
  return result;
 }finally{
  const cleanup=await Promise.allSettled(routes.map(([url,handler])=>page.unroute(url,handler)));
  if(cleanup.some(x=>x.status==='rejected'))throw Error('Local visual media route cleanup failed');
 }
}
