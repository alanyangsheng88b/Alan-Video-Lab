// Narrow loader gate: canonical uncompressed Gaussian PLY, not generic point PLY.
const gaussian = ['x','y','z','f_dc_0','f_dc_1','f_dc_2','opacity','scale_0','scale_1','scale_2','rot_0','rot_1','rot_2','rot_3'];
export const LIMIT=64*1024*1024;
const reject=()=>{throw Error('仅支持不超过 64 MiB、含高斯参数的标准二进制 PLY。普通点云及压缩 PLY 不在此入口支持。')};
export function inspectGaussianPLY(buffer,maxPoints=700000){
 if(!(buffer instanceof ArrayBuffer)||buffer.byteLength>LIMIT||buffer.byteLength<100)reject();
 const h=new TextDecoder().decode(buffer.slice(0,16384)), end=/\nend_header\r?\n/.exec(h);
 if(!end||!/^(ply\r?\nformat binary_little_endian 1\.0\r?\n)/.test(h))reject();
 const lines=h.slice(0,end.index).split(/\r?\n/),offset=end.index+end[0].length;
 if(/[\u0080-\uFFFF]/.test(h.slice(0,offset)))reject();
 const e=lines.filter(l=>l.startsWith('element '));
 const match=/^element vertex ([1-9]\d{0,6})$/.exec(e[0]||''),count=Number(match?.[1]);
 if(e.length!==1||!count||count>maxPoints)reject();
 const fields=lines.filter(l=>l.startsWith('property ')).map(l=>/^property (?:float|float32) ([a-z_0-9]+)$/.exec(l)?.[1]);
 if(fields.some(l=>!l)||fields.length>70||new Set(fields).size!==fields.length||!gaussian.every(f=>fields.includes(f))||offset+fields.length*4*count!==buffer.byteLength)reject();
 const bv=new DataView(buffer),stride=fields.length*4,keys=['x','y','z','scale_0','scale_1','scale_2','opacity','rot_0','rot_1','rot_2','rot_3'].map(x=>fields.indexOf(x)*4);
 for(let i=offset;i<buffer.byteLength;i+=stride){
  let q=0;
  for(let j=0;j<keys.length;j++){
   const v=bv.getFloat32(i+keys[j],true),cap=j<3?1e5:j<6?25:j===6?100:2;
   if(!Number.isFinite(v)||Math.abs(v)>cap)reject();
   if(j>=7)q+=v*v;
  }
  if(!(q>.01&&q<5))reject();
 }
 return {count,stride};
}
