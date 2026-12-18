// Original diagnostic asset; not trained and not packaged with the application.
export function fixture(){
 const n=180,fields=['x','y','z','f_dc_0','f_dc_1','f_dc_2','opacity','scale_0','scale_1','scale_2','rot_0','rot_1','rot_2','rot_3'];
 const h=Buffer.from('ply\nformat binary_little_endian 1.0\nelement vertex '+n+'\n'+fields.map(f=>'property float '+f+'\n').join('')+'end_header\n');
 const p=Buffer.alloc(n*fields.length*4);
 for(let i=0;i<n;i++){
  const a=i*.109,b=i/180, x=Math.cos(a)*(.3+b*.3),y=(b-.5)*1.4,z=Math.sin(a)*(.3+b*.3);
  const r=[x,y,z,-1.3,.5,.37,2,-2.75,-2.95,-3.3,1,0,0,0];
  r.forEach((v,j)=>p.writeFloatLE(v,(i*fields.length+j)*4));
 }
 return Buffer.concat([h,p]);
}
