// Preserve sparse shape deltas, skin binds, compressed embedded images and
// glTF extensions verbatim. Only append newly sampled, aligned data views.
import {sha256} from '../alan-character-assets/index.mjs';

const ENCODER=new TextEncoder(), DECODER=new TextDecoder('utf-8',{fatal:true});
const align=n=>(n+3)&~3, zero='0'.repeat(64);
const JSON_TAG=0x4e4f534a, BIN_TAG=0x004e4942, MAGIC=0x46546c67;
export const check=(ok,message='角色 GLB 文件无效')=>{if(!ok)throw new Error(message)};
export const LIMIT=32*1024*1024;

export function read(buffer){
  check(buffer instanceof ArrayBuffer && buffer.byteLength>=32 && buffer.byteLength<=LIMIT);
  const view=new DataView(buffer), u=i=>view.getUint32(i,true);
  check(u(0)===MAGIC && u(4)===2 && u(8)===view.byteLength && u(16)===JSON_TAG);
  const end=20+u(12);
  check(end%4===0 && end+8<=view.byteLength && end<2*1024*1024 &&
    u(end+4)===BIN_TAG && u(end)%4===0 && end+8+u(end)===view.byteLength);
  const text=DECODER.decode(new Uint8Array(buffer,20,end-20));
  const json=JSON.parse(text);
  check(json?.asset?.version==='2.0' && json.buffers?.length===1 &&
    !('uri' in json.buffers[0]) && json.buffers[0].byteLength>0 &&
    json.buffers[0].byteLength<=u(end) && u(end)-json.buffers[0].byteLength<=3);
  check(!json.images||json.images.every(image=>Number.isInteger(image.bufferView)&&!('uri' in image)),
    '请使用内嵌纹理的角色文件');
  return {json,bin:new Uint8Array(buffer,end+8),text};
}

export function appendData(g,original){
  const parts=[original];
  let size=align(original.byteLength);
  return {
    add(array,type,target,bounds=false) {
      const width=({SCALAR:1,VEC2:2,VEC3:3,VEC4:4})[type];
      const componentType=array instanceof Uint16Array ? 5123 :
        array instanceof Uint32Array ? 5125 : array instanceof Float32Array ? 5126 : 0;
      check(width && array.length && array.length%width===0 && componentType);
      check(align(size+array.byteLength)<=LIMIT,'采样结果超过 32 MiB');
      const a={bufferView:g.bufferViews.length,componentType,count:array.length/width,type};
      if(bounds){a.min=Array(width).fill(Infinity);a.max=Array(width).fill(-Infinity)}
      for(let i=0;i<array.length;i++){
        check(Number.isFinite(array[i]),'动画样本含无效数字');
        if(bounds){
          const j=i%width;
          a.min[j]=Math.min(a.min[j],array[i]);a.max[j]=Math.max(a.max[j],array[i]);
        }
      }
      const v={buffer:0,byteOffset:size,byteLength:array.byteLength};
      if(target)v.target=target;
      g.bufferViews.push(v);
      parts.push(new Uint8Array(array.buffer,array.byteOffset,array.byteLength));
      size+=align(array.byteLength);
      return g.accessors.push(a)-1;
    },
    finish(){
      const out=new Uint8Array(size);
      let at=0;
      for(const part of parts){out.set(part,at);at+=align(part.byteLength)}
      return out;
    }
  };
}

// Corruption check, NOT an author signature. Untrusted input may only
// restore a validated local recipe; it is never passed to a scene loader.
function stampOffset(text,digest){
  const key='"alanIntegrity":"', search=key+digest+'"', i=text.indexOf(search);
  check(/^[a-f0-9]{64}$/.test(digest) && i>=0 && i===text.lastIndexOf(search),'未识别的角色发布包');
  return 20+ENCODER.encode(text.slice(0,i+key.length)).length;
}
export async function seal(g,bin){
  g.buffers[0].byteLength=bin.length;
  (g.asset.extras??={}).alanIntegrity=zero;
  const text=JSON.stringify(g), raw=ENCODER.encode(text);
  const end=20+align(raw.length), length=end+8+align(bin.length);
  check(length<=LIMIT,'导出超过 32 MiB');
  const out=new Uint8Array(length), view=new DataView(out.buffer);
  [MAGIC,2,length,end-20,JSON_TAG].forEach((v,i)=>view.setUint32(i*4,v,true));
  out.set(raw,20);out.fill(32,20+raw.length,end);
  view.setUint32(end,align(bin.length),true);view.setUint32(end+4,BIN_TAG,true);
  out.set(bin,end+8);
  out.set(ENCODER.encode(await sha256(out)),stampOffset(text,zero));
  return out.buffer;
}
export async function verify(buffer){
  const {json,text,bin}=read(buffer);
  const digest=json.asset.extras?.alanIntegrity, start=stampOffset(text,digest);
  const scratch=new Uint8Array(buffer.slice(0));
  scratch.fill(48,start,start+64);
  check(await sha256(scratch)===digest,'发布包校验失败，请重新导出');
  return {json,bin};
}
