// Deliberately small surface: the Studio writes STORE archives, not arbitrary
// user ZIPs. Check the central directory *and* local headers before allocating
// file copies or decoding any manifest. No extraction on the host filesystem.
import {check, LIMIT} from './codec.mjs';

export const ZIP_LIMIT = 70 * 1024 * 1024;
const sizes = new Map([
  ['character.glb',LIMIT], ['motion.glb',LIMIT],
  ['release.json',2*1024*1024], ['README.zh.md',16*1024],
  ['catalog.json',256*1024], ['source.delta',3*1024*1024]
]);
const decoder = new TextDecoder('utf-8',{fatal:true});
const table = Uint32Array.from({length:256},(_,i)=>{
  for(let j=0;j<8;j++) i=(i>>>1)^((i&1)?0xedb88320:0);
  return i;
});
function crc(bytes) {
  let n=0xffffffff;
  for(let i=0;i<bytes.length;i++) n=table[(n^bytes[i])&255]^(n>>>8);
  return (n^0xffffffff)>>>0;
}

export function unzipStored(buffer) {
  check(buffer instanceof ArrayBuffer && buffer.byteLength>=22 && buffer.byteLength<=ZIP_LIMIT,
    '仅支持 70 MiB 内的个人离线 ZIP');
  const v=new DataView(buffer), u=i=>v.getUint32(i,true), h=i=>v.getUint16(i,true);
  const end=v.byteLength-22, count=h(end+10), start=u(end+16);
  check(u(end)===0x06054b50 && !u(end+4) && !h(end+20) &&
    (count===4 || count===6) && h(end+8)===count && start+u(end+12)===end,
    '不是完整的 Alan ZIP 或版本不支持');
  const entries=new Map();
  let cursor=start, local=0;
  for(let i=0;i<count;i++){
    check(cursor+46<=end && u(cursor)===0x02014b50 && !u(cursor+8) && !h(cursor+30) &&
      !h(cursor+32) && !h(cursor+34) && u(cursor+42)===local && local+30<=start &&
      u(local)===0x04034b50 && !u(local+6) && !h(local+28),'ZIP 不支持压缩、加密、扩展或分卷');
    const len=h(cursor+28), size=u(cursor+20), begin=local+30+len;
    check(len>0 && len<=32 && cursor+46+len<=end && h(local+26)===len &&
      size>0 && begin+size<=start && size===u(cursor+24) && size===u(local+18) &&
      size===u(local+22) && u(cursor+16)===u(local+14),'ZIP 文件长度或目录不符');
    const name=decoder.decode(new Uint8Array(buffer,cursor+46,len));
    check(sizes.has(name) && !entries.has(name) && name.length===len && size<=sizes.get(name) &&
      name===decoder.decode(new Uint8Array(buffer,local+30,len)), 'ZIP 文件名或大小不符');
    check(crc(new Uint8Array(buffer,begin,size))===u(cursor+16),'ZIP 内容校验失败');
    entries.set(name,buffer.slice(begin,begin+size));
    local=begin+size;
    cursor+=46+len;
  }
  check(local===start && cursor===end && [...sizes.keys()].slice(0,count).every(k=>entries.has(k)),
    'ZIP 目录不完整');
  return entries;
}
