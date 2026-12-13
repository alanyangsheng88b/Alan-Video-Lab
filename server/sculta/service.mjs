// This endpoint does not perform identity checks for end users. A trusted
// same-origin reverse proxy must authorize the owner before attaching a token.
import {createServer} from 'node:http';
import {timingSafeEqual} from 'node:crypto';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {bodyLimit,failure,generateSculta,ProviderError,readRequest} from './provider.mjs';

const requireValue=(ok,status,code,message)=>{
 if(!ok)throw new ProviderError(code,message,status);
};
function authorize(req,secret,origin){
 requireValue(req.socket.remoteAddress==='127.0.0.1',403,'FORBIDDEN','仅接收本机代理请求');
 requireValue(req.url==='/api/sculta/generate',404,'NOT_FOUND','接口不存在');
 requireValue(req.method==='POST',405,'POST_ONLY','仅支持 POST');
 const credentials=Buffer.from(req.headers.authorization??'');
 requireValue(req.headersDistinct.authorization?.length===1&&credentials.length===secret.length&&
  timingSafeEqual(credentials,secret),401,'UNAUTHORIZED','需要有效的建模服务凭据');
 const site=req.headers['sec-fetch-site'];
 const expectedOrigin=origin||'http://127.0.0.1:'+req.socket.localPort;
 requireValue((!site||site==='same-origin'||site==='none')&&
  (!req.headers.origin||req.headers.origin===expectedOrigin),403,'ORIGIN','不接受跨站建模');
 requireValue(/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(req.headers['content-type']??'')&&
  !req.headers['content-encoding'],415,'JSON_ONLY','仅接受未压缩的 JSON');
 requireValue(Number(req.headers['content-length']??0)<=bodyLimit,413,'BODY_TOO_LARGE','请求超过 4096 字节');
}
export function createScultaServer({token,origin}={}){
 if(typeof token!=='string'||!/^[a-zA-Z0-9_-]{32,128}$/.test(token))
  throw Error('请设置 32 至 128 位随机 ALAN_SCULTA_TOKEN（base64url）');
 if(origin!==undefined&&(!/^https:\/\//.test(origin)||new URL(origin).origin!==origin))
  throw Error('ALAN_SCULTA_ORIGIN 应是 HTTPS 来源，不带路径');
 const secret=Buffer.from('Bearer '+token);
 const server=createServer({maxHeaderSize:8192,headersTimeout:5000,requestTimeout:10000,connectionsCheckingInterval:1000},
  async(req,res)=>{
   const controller=new AbortController();
   res.once('close',()=>controller.abort());
   const reply=(status,data)=>{
    if(res.destroyed||res.headersSent)return;
    res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store',
     'X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'",'Connection':'close'});
    res.end(JSON.stringify(data));
   };
   try{
    authorize(req,secret,origin);
    const input=await readRequest(req);
    const result=await generateSculta(input,{signal:controller.signal});
    reply(200,result);
   }catch(error){
    const {status,code,message}=failure(error);
    reply(status,{error:{code,message}});
   }
  });
 server.maxConnections=12;
 server.setTimeout(30000);
 return server;
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const port=Number(process.env.ALAN_SCULTA_PORT??8787);
 if(!Number.isInteger(port)||port<1024||port>65535)throw Error('ALAN_SCULTA_PORT 应为 1024 到 65535 的整数');
 const server=createScultaServer({token:process.env.ALAN_SCULTA_TOKEN,origin:process.env.ALAN_SCULTA_ORIGIN});
 server.listen(port,'127.0.0.1',()=>console.log('Sculta provider: http://127.0.0.1:'+port+'/api/sculta/generate'));
 for(const sig of ['SIGINT','SIGTERM'])process.once(sig,()=>{server.close();server.closeAllConnections()});
}
