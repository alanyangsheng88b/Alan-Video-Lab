// Strict metadata/length admission for unextended legacy gzip SPZ v2/v3.
// Original implementation based on the pinned protocol (not a decoder).
const MiB=1024**2,HEADER=16,MAGIC=0x5053474e;
export const SPZ_LIMITS=Object.freeze({
 desktop:Object.freeze({points:2_000_000,compressedBytes:96*MiB,decodedBytes:160*MiB,timeoutMs:30_000}),
 mobile:Object.freeze({points:700_000,compressedBytes:48*MiB,decodedBytes:64*MiB,timeoutMs:30_000}),
});
const fail=(msg)=>new Error('SPZ：'+msg);
function budget(v,key,ceiling){const n=v[key];if(!Number.isSafeInteger(n)||n<1||n>ceiling)throw fail('无效的校验上限。');return n;}
function parse(h,maxPoints,maxBytes){
 const d=new DataView(h.buffer,h.byteOffset,HEADER);
 if(d.getUint32(0,true)!==MAGIC)throw fail('GZIP 内不是标准 NGSP 高斯文件。');
 const version=d.getUint32(4,true),count=d.getUint32(8,true),shDegree=h[12],fractionalBits=h[13],flags=h[14];
 if(version!==2&&version!==3)throw fail('仅支持 GZIP 封装的 SPZ v2/v3。');
 if(!count||count>maxPoints)throw fail('高斯数超过当前设备的上限或为零。');
 if(shDegree>3||fractionalBits>23||(flags&~1)!==0||h[15]!==0)throw fail('不支持的球谐阶数、坐标精度或扩展标志。');
 const shBytes=3*((shDegree+1)**2-1);
 const bytesPerPoint=9+1+3+3+(version===2?3:4)+shBytes;
 const decodedBytes=HEADER+count*bytesPerPoint;
 if(decodedBytes>maxBytes)throw fail('解压后的记录超出当前设备上限。');
 return {version,count,shDegree,fractionalBits,antialiased:!!(flags&1),decodedBytes,bytesPerPoint};
}
// Passing only metadata + source file to the renderer need not retain any unpacked bytes.
export async function inspectGaussianSPZ(blob,limits=SPZ_LIMITS.desktop,{signal}={}){
 const maxPoints=budget(limits,'points',SPZ_LIMITS.desktop.points);
 const maxCompressed=budget(limits,'compressedBytes',SPZ_LIMITS.desktop.compressedBytes);
 const maxDecoded=budget(limits,'decodedBytes',SPZ_LIMITS.desktop.decodedBytes);
 const timeoutMs=budget(limits,'timeoutMs',120_000);
 if(!(blob instanceof Blob)||blob.size<18||blob.size>maxCompressed)throw fail('压缩文件大小超出校验范围。');
 if(signal?.aborted)throw fail('已取消校验。');
 if(typeof DecompressionStream!=='function')throw fail('此浏览器不支持本地 GZIP 解压。');
 let cursor=0;
 const bounded=new ReadableStream({async pull(controller){
  if(cursor>=blob.size){controller.close();return;}
  const start=cursor;cursor=Math.min(blob.size,cursor+16*1024);
  controller.enqueue(new Uint8Array(await blob.slice(start,cursor).arrayBuffer()));
 }});
 const reader=bounded.pipeThrough(new DecompressionStream('gzip')).getReader();
 const header=new Uint8Array(HEADER);let got=0,stat;
 const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];
 let component=0,partial=0,partialBytes=0,rot=0,rotBytes=0;
 function inspectRanges(chunk,offset){
  const posEnd=HEADER+stat.count*9;
  const rotStart=HEADER+stat.count*16, width=stat.version===2?3:4, rotEnd=rotStart+stat.count*width;
  for(let i=Math.max(0,HEADER-offset),end=Math.min(chunk.length,posEnd-offset);i<end;i++){
   partial|=chunk[i]<<(8*partialBytes++);
   if(partialBytes===3){
    const xyz=(partial<<8>>8)*2**(-stat.fractionalBits);
    if(Math.abs(xyz)>1e5)throw fail('坐标超出查看器的有限范围。');
    const k=component++%3;
    if(xyz<lo[k])lo[k]=xyz;if(xyz>hi[k])hi[k]=xyz;
    partial=0;partialBytes=0;
   }
  }
  for(let i=Math.max(0,rotStart-offset),end=Math.min(chunk.length,rotEnd-offset);i<end;i++){
   rot|=chunk[i]<<(8*rotBytes++);
   if(rotBytes===width){
    let norm=0;
    for(let j=0;j<3;j++){
     const q=stat.version===2?((rot>>>(8*j)&255)/127.5-1):((rot>>>(10*j)&511)/511)*Math.SQRT1_2;
     norm+=q*q;
    }
    if(norm>(stat.version===2?1.02:.77))throw fail('旋转四元数不合法。');
    rot=0;rotBytes=0;
   }
  }
 }
 let stop,rejectRead,done=false;
 const onAbort=()=>end(fail('已取消校验。'));
 function end(err){if(stop||done)return;stop=err;rejectRead?.(err);void reader.cancel().catch(()=>{});}
 const timer=setTimeout(()=>end(fail('校验超时。')),timeoutMs);
 signal?.addEventListener('abort',onAbort,{once:true});
 if(signal?.aborted)onAbort();
 function guarded(promise){
  if(stop)return Promise.reject(stop);
  return new Promise((resolve,reject)=>{
   rejectRead=reject;promise.then(resolve,reject);
  }).finally(()=>{rejectRead=null;});
 }
 try{
  for(;;){
   let next;
   if(stop)throw stop;
   try{next=await guarded(reader.read());}
   catch(e){throw stop||fail('GZIP 无效、截断或校验和错误。');}
   if(stop)throw stop;
   if(next.done)break;
   const chunk=next.value;
   if(got<HEADER)header.set(chunk.subarray(0,HEADER-got),got);
   const offset=got;got+=chunk.byteLength;
   if(got>=HEADER&&!stat)stat=parse(header,maxPoints,maxDecoded);
   if(got>(stat?.decodedBytes??maxDecoded))throw fail('解压内容长于声明的固定记录。');
   if(stat)inspectRanges(chunk,offset);
  }
  if(!stat||got!==stat.decodedBytes)throw fail('记录长度与声明不一致。');
  // Gzip ISIZE is modulo 2^32; budgets stay below that threshold.
  // Require the final member size to equal the whole exact plaintext, avoiding
  // acceptance of concatenated or empty trailing members by lenient runtimes.
  const trailer=await guarded(blob.slice(blob.size-4).arrayBuffer());
  if(trailer.byteLength!==4||new DataView(trailer).getUint32(0,true)!==got)throw fail('GZIP 尾部长度不符；不接受拼接成员。');
  done=true;
  return {...stat,sourceBytes:blob.size,format:'spz',quantized:true,encodedBounds:{lo,hi}};
 }finally{
  clearTimeout(timer);signal?.removeEventListener('abort',onAbort);
  if(!done)void reader.cancel().catch(()=>{});
  reader.releaseLock();
 }
}
