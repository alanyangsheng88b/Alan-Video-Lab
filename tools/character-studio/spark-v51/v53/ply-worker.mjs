import { SPZ_LIMITS, inspectGaussianSPZ } from './spz.mjs';
import { EDIT_LIMITS, gaussianHeader, inspectGaussianPLY, rendererPLY } from './ply.mjs';
async function readGzip(file,limits){
 if(typeof DecompressionStream!=='function')throw Error('此浏览器不支持本机 GZIP 解压，请打开未压缩 PLY。');
 const reader=file.stream().pipeThrough(new DecompressionStream('gzip')).getReader();
 const head=new Uint8Array(16384);let headSize=0,output=null,cursor=0,last=0;
 try{
  while(true){
   const {value,done}=await reader.read();if(done)break;
   if(!output){
    const take=Math.min(value.byteLength,head.length-headSize);
    head.set(value.subarray(0,take),headSize);headSize+=take;
    if(/\nend_header\r?\n/.test(new TextDecoder().decode(head.subarray(0,headSize)))){
     const stat=gaussianHeader(head.subarray(0,headSize),null,limits);
     output=new Uint8Array(stat.exact);
     if(headSize+value.byteLength-take>output.byteLength)throw Error('解压内容超过 PLY 声明的字节数。');
     output.set(head.subarray(0,headSize));cursor=headSize;
     output.set(value.subarray(take),cursor);cursor+=value.byteLength-take;
    }else if(headSize===head.length)throw Error('无法在前 16 KiB 找到有效 PLY 文件头。');
   }else{
    if(cursor+value.byteLength>output.byteLength)throw Error('解压内容超过 PLY 声明的字节数。');
    output.set(value,cursor);cursor+=value.byteLength;
   }
   const now=performance.now();
   if(now-last>250){self.postMessage({type:'progress',decoded:output?cursor:headSize});last=now;}
  }
 }catch(e){await reader.cancel().catch(()=>{});throw e;}
 finally{reader.releaseLock();}
 if(!output||cursor!==output.byteLength)throw Error('GZIP 解压结果不完整，字节数与 PLY 声明不一致。');
 return output.buffer;
}
self.onmessage=async ({data:{file,mobile}})=>{
 try{
  const limits=mobile?EDIT_LIMITS.mobile:EDIT_LIMITS.desktop;
  if(!(file instanceof Blob)||file.size>limits.bytes)throw Error('文件超出设备字节数上限。');
  if(typeof file.name==='string'&&/\.spz$/i.test(file.name)){
   self.postMessage({type:'progress',format:'spz'});
   const stat=await inspectGaussianSPZ(file,mobile?SPZ_LIMITS.mobile:SPZ_LIMITS.desktop);
   const bytes=await file.arrayBuffer();
   self.postMessage({type:'result',bytes,stat:{...stat,payloadBytes:stat.decodedBytes,metadata:[],gz:false}},[bytes]);
   return;
  }
  const prefix=new Uint8Array(await file.slice(0,16384).arrayBuffer());
  const gz=prefix[0]===0x1f&&prefix[1]===0x8b;
  if(!gz)gaussianHeader(prefix,file.size,limits);
  const buffer=gz?await readGzip(file,limits):await file.arrayBuffer();
  const stat=inspectGaussianPLY(buffer,limits),bytes=rendererPLY(buffer,stat);
  self.postMessage({type:'result',bytes,stat:{...stat,sourceBytes:file.size,payloadBytes:buffer.byteLength,gz,format:gz?'ply.gz':'ply'}},[bytes]);
 }catch(error){self.postMessage({type:'error',message:error?.message||'校验失败。'});}
};
