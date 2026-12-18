// Generates an original nonhuman optic cartridge stress fixture. No learned data.
// Use only for browser rendering/validation, never for reconstruction quality.
import { createHash } from 'node:crypto';
import { createWriteStream } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import { once } from 'node:events';
const out=process.argv[2]; if(!out)throw new Error('usage: node make-million-fixture.mjs target.ply [points]');
const count=Number(process.argv[3]||1180000); if(!Number.isSafeInteger(count)||count<100||count>1800000)throw new Error('points outside fixture budget');
const cols='x y z f_dc_0 f_dc_1 f_dc_2 opacity scale_0 scale_1 scale_2 rot_0 rot_1 rot_2 rot_3'.split(' ');
const header=Buffer.from(`ply\nformat binary_little_endian 1.0\ncomment Original analytic optic-cartridge load fixture; not a reconstruction\nelement vertex ${count}\n`+cols.map(n=>'property float '+n+'\n').join('')+'end_header\n');
const o=createWriteStream(out,{flags:'wx'}),hash=createHash('sha256');let written=0;
const emit=async b=>{written+=b.length;hash.update(b);if(!o.write(b))await once(o,'drain')};
const tau=2*Math.PI, GOLD=.6180339887498948, SILVER=.4142135623730951, dc=.28209479177387814;
const frac=x=>x-Math.floor(x),srgb=(y)=>(Math.max(0,Math.min(1,y))-.5)/dc;
await emit(header);
for(let off=0;off<count;off+=8192){
 const n=Math.min(8192,count-off), f=new Float32Array(n*14);
 for(let j=0;j<n;j++){
  const t=off+j, k=t/count, a=tau*frac(t*GOLD), rz=frac(t*SILVER);
  const cos=Math.cos(a),sin=Math.sin(a); let x,y,z,r,g,b,s,a0;
  if(k<.49){
   const v=2*rz-1,p=Math.sqrt(1-v*v),theta=2.12*p;
   x=.67*theta*cos;y=.55*theta*sin;z=.59*v;
   const strip=Math.cos(39*a+9*z)>.86, fac=.17+.18*(z+.6)+.14*Math.abs(cos);
   if(strip){r=fac+.07;g=fac+.46;b=fac+.35;}else{r=fac*.48;g=fac*.74;b=fac*.95;}
   s=.0045;a0=1.1;
  }else if(k<.83){
   const part=(Math.floor(t/11)%4), bb=tau*rz;
   const major=.68+.10*part,thick=.033+.011*(part%2);
   const radius=major+thick*Math.cos(bb);
   x=radius*cos;y=radius*sin;z= -.40+.255*part+thick*Math.sin(bb);
   r=.71+.10*Math.cos(a*8);g=.48+.08*Math.cos(a*8);b=.22+.08*Math.cos(a*8);
   s=.0033;a0=.97;
  }else{
   x=(2*rz-1)*1.20;y=(2*frac(t*.75487766624669)-1)*1.01;z= -.72-.07*Math.cos(a*3);
   if(Math.abs(x)>.975||Math.abs(y)>.88){r=.21;g=.41;b=.42;}else{r=.04+.03*Math.cos(a*4);g=.12+.05*Math.sin(a*5);b=.20+.04*Math.cos(a*2);}
   s=.0048;a0=.72;
  }
  const q=j*14, ls=Math.log(s);
  f[q]=x;f[q+1]=y;f[q+2]=z;f[q+3]=srgb(r);f[q+4]=srgb(g);f[q+5]=srgb(b);
  f[q+6]=a0;f[q+7]=ls;f[q+8]=ls;f[q+9]=ls;f[q+10]=1;
 }
 await emit(Buffer.from(f.buffer));
}
o.end();await once(o,'finish');
const receipt={scope:'original procedural nonhuman renderer stress fixture, not neural or reconstruction quality evidence', points:count,bytes:written,sha256:hash.digest('hex'),source:'make-million-fixture.mjs',format:'uncompressed binary_little_endian Gaussian PLY, SH0'};
await writeFile(out+'.json',JSON.stringify(receipt,null,2)+'\n');console.log(receipt);
