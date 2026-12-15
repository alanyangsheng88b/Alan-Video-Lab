// Derive the exact approved source from a portable release, without storing a
// second copy of the mesh/atlas. The publisher keeps its original BIN prefix
// except normalized unused joint lanes. Preserve the original header & sparse
// 32-bit replacements. The reader verifies the *reconstructed source* against
// a compile-time SHA pin, never a digest supplied only by the downloaded ZIP.
import {check,read} from './codec.mjs';
const MAGIC=0x31444c41; // ALD1
const LIMIT=3*1024*1024;

export function sourceDelta(source,character){
  const a=read(source).bin, b=read(character).bin;
  const header=a.byteOffset, length=a.byteLength;
  check(b.byteLength>=length && header+12<=LIMIT,'源模型与烘焙文件不一致');
  const left=new Uint32Array(a.buffer,header,length/4);
  const right=new Uint32Array(b.buffer,b.byteOffset,length/4);
  let size=12+header;
  for(let i=0;i<left.length;i++)if(left[i]!==right[i]) size+=8;
  check(size<=LIMIT,'发布差量超限');
  const out=new ArrayBuffer(size), v=new DataView(out);
  v.setUint32(0,MAGIC,true);v.setUint32(4,header,true);v.setUint32(8,length,true);
  new Uint8Array(out,12,header).set(new Uint8Array(source,0,header));
  let at=12+header;
  for(let i=0;i<left.length;i++)if(left[i]!==right[i]){
    v.setUint32(at,i*4,true);
    v.setUint32(at+4,new DataView(source,header+i*4,4).getUint32(0,true),true);
    at+=8;
  }
  return out;
}

export function recoverSource(delta,character){
  check(delta instanceof ArrayBuffer && delta.byteLength>=12 && delta.byteLength<=LIMIT,'发布差量不完整');
  const v=new DataView(delta), u=i=>v.getUint32(i,true), header=u(4), length=u(8);
  const bin=read(character).bin;
  check(u(0)===MAGIC && header>=32 && header%4===0 && header+12<=v.byteLength &&
    (v.byteLength-header-12)%8===0 && length>0 && length%4===0 &&
    length<=bin.byteLength && length+header<=20*1024*1024,'发布差量越界');
  const source=new Uint8Array(header+length), dst=new DataView(source.buffer);
  source.set(new Uint8Array(delta,12,header));
  source.set(bin.subarray(0,length),header);
  let last=-4;
  for(let at=12+header;at<v.byteLength;at+=8){
    const offset=u(at);
    check(offset%4===0 && offset>last && offset+4<=length,'发布差量索引无效');
    dst.setUint32(header+offset,u(at+4),true);
    last=offset;
  }
  return source.buffer;
}
