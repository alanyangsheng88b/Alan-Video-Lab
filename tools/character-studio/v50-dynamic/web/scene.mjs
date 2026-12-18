import {bind,projectFace,add,sub,mul,dot,cross} from './binding.mjs';
const TAU=Math.PI*2, norm=v=>mul(v,1/Math.hypot(...v));
const rot=(p,k,a,axis)=>{const q=sub(p,k),c=Math.cos(a),s=Math.sin(a);return add(k, axis==='x'?[q[0],c*q[1]-s*q[2],s*q[1]+c*q[2]]:[c*q[0]-s*q[1],s*q[0]+c*q[1],q[2]]);};
const parts=[];
function ell(name,center,scale,color,role='body', rows=9, slices=14){
 const vertices=[], idx=[];
 for(let i=0;i<=rows;i++)for(let j=0;j<slices;j++){
  const a=Math.PI*i/rows,b=TAU*j/slices;
  vertices.push(add(center,[scale[0]*Math.sin(a)*Math.cos(b),scale[1]*Math.cos(a),scale[2]*Math.sin(a)*Math.sin(b)]));
 }
 for(let i=0;i<rows;i++)for(let j=0;j<slices;j++){
  const a=i*slices+j,b=i*slices+(j+1)%slices,c=a+slices,d=b+slices;
  if(i>0)idx.push([a,b,c]);if(i<rows-1)idx.push([b,d,c]);
 }
 const faces=idx.map((f,i)=>{
  const t=f.map(j=>vertices[j]), e=sub(t[1],t[0]), v=sub(t[2],t[0]), X=norm(e), Z=norm(cross(e,v)),Y=cross(Z,X);
  const A=Math.max(.018,Math.hypot(...e)*.36),B=Math.max(.014,Math.abs(dot(v,Y))*.40),C=.009;
  const cov=X.map((x,j)=>X.map((u,k)=>x*u*A*A+Y[j]*Y[k]*B*B+Z[j]*Z[k]*C*C));
  return {f,id:parts.length+':'+i,b:bind(t,[.333333333333,.333333333334,.333333333333],cov,.003)};
 });
 parts.push({name,center,color,role,vertices,faces});
}
ell('颈部',[0,2.87,0],[.14,.23,.14],[199,126,92]);
ell('头部',[0,3.27,0],[.38,.46,.33],[222,151,111],'head',14,22);
ell('发型',[0,3.56,-.068],[.394,.25,.32],[34,45,61],'hair',12,18);
for(const s of [-1,1]){
 ell('耳朵',[s*.366,3.24,0],[.069,.12,.069],[203,125,94],'head');
 ell('眼球',[s*.143,3.33,.286],[.079,.054,.052],[238,233,219],'eye');
 ell('虹膜',[s*.143,3.327,.334],[.032,.035,.014],[53,110,105],'iris');
 ell('眼眉',[s*.146,3.439,.283],[.097,.022,.020],[53,47,49],'brow');
 ell('嘴角',[s*.068,3.081,.292],[.05,.025,.022],[150,65,66],'mouth');
}
ell('鼻部',[0,3.225,.308],[.077,.081,.076],[223,148,106],'head');
ell('嘴唇',[0,3.079,.304],[.107,.029,.020],[150,65,66],'mouth');
ell('内搭',[0,2.31,-.005],[.447,.57,.21],[105,115,130],'body',12,20);
ell('上衣',[0,2.31,0],[.488,.60,.239],[47,134,137],'cloth',13,24);
ell('胸针',[.235,2.49,.209],[.058,.058,.025],[233,185,104],'pin');
ell('骨盆',[0,1.71,0],[.36,.24,.20],[57,68,89]);
for(const s of [-1,1]){
 ell('衣袖',[s*.51,2.29,0],[.136,.37,.143],[53,132,138],s<0?'la':'ra');
 ell('前臂',[s*.62,1.82,.024],[.098,.26,.098],[212,142,102],s<0?'la':'ra');
 ell('手',[s*.64,1.52,.03],[.085,.136,.062],[220,146,110],s<0?'la':'ra');
 ell('裤腿',[s*.178,1.25,0],[.177,.55,.176],[54,65,85],s<0?'ll':'rl');
 ell('小腿',[s*.178,.55,.01],[.138,.325,.137],[53,65,85],s<0?'ll':'rl');
 ell('鞋',[s*.18,.17,.078],[.167,.136,.25],[29,45,56],s<0?'ll':'rl');
}
export const defaults={yaw:18,pitch:3,zoom:1,time:0,smile:.32,jaw:0,gaze:0,blink:0,mode:'hybrid',clip:'walk',opacity:.64,radius:1,garment:true,pin:true};
const roles=new Set(['cloth','la','ra']);
export function pose(p,role,s){
 const u=s.time*TAU, cyc=Math.sin(u), dir=role[0]==='l'?1:-1, shift=s.clip==='walk'?cyc*.32:0;
 if(role==='la'||role==='ra')p=rot(p,[-dir*.47,2.63,0],s.clip==='wave'&&role==='ra'?1.73+.40*cyc:shift*dir,'z');
 if(role==='ll'||role==='rl')p=rot(p,[-dir*.18,1.65,0],shift*dir,'x');
 if(role==='mouth'){p=[p[0]*(1+s.smile*.20),p[1]+Math.abs(p[0])*s.smile*.40-s.jaw*.063,p[2]+s.jaw*.025];}
 if(role==='iris')p=[p[0]+s.gaze*.030,p[1],p[2]];
 if(role==='eye'||role==='iris'){p=[p[0],3.33+(p[1]-3.33)*(1-s.blink*.89),p[2]-s.blink*.026];}
 if(role==='brow')p=[p[0],p[1]+s.smile*.025,p[2]];
 if(s.clip==='squat'){const a=(1-Math.cos(u))*.5;p=[p[0],p[1]-a*.46*Math.min(1,p[1]/1.55),p[2]+a*.14*Math.exp(-((p[1]-1.22)**2))];}
 return p;
}
// Reuse one small radial sprite per quantized light/material color.
const spriteCache=new WeakMap();
function sprite(ctx,rgb){
 const key=rgb.join(',');
 let cache=spriteCache.get(ctx);
 if(!cache)spriteCache.set(ctx,cache=new Map());
 let img=cache.get(key);if(img)return img;
 img=ctx.canvas.ownerDocument?ctx.canvas.ownerDocument.createElement('canvas'):new OffscreenCanvas(32,32);
 img.width=img.height=32;const c=img.getContext('2d');
 const g=c.createRadialGradient(16,16,0,16,16,15.5);
 g.addColorStop(0,'rgba('+key+',1)');g.addColorStop(.55,'rgba('+key+',0.63)');g.addColorStop(1,'rgba('+key+',0)');
 c.fillStyle=g;c.fillRect(0,0,32,32);
 if(cache.size>=192)cache.delete(cache.keys().next().value);
 cache.set(key,img);return img;
}
// Coarse center-visibility map for Hybrid only. Exact silhouette clipped via Canvas.
function visibility(faces,w,h){
 const step=4, cols=Math.ceil(w/step),rows=Math.ceil(h/step),depth=new Float32Array(cols*rows);depth.fill(-Infinity);
 for(const {pp:[[ax,ay,az],[bx,by,bz],[cx,cy,cz]]} of faces){
  const det=(by-cy)*(ax-cx)+(cx-bx)*(ay-cy);if(Math.abs(det)<1e-8)continue;
  const x0=Math.max(0,Math.ceil(Math.min(ax,bx,cx)/step-.5)),x1=Math.min(cols-1,Math.floor(Math.max(ax,bx,cx)/step-.5));
  const y0=Math.max(0,Math.ceil(Math.min(ay,by,cy)/step-.5)),y1=Math.min(rows-1,Math.floor(Math.max(ay,by,cy)/step-.5));
  for(let j=y0;j<=y1;j++)for(let i=x0;i<=x1;i++){
   const dx=(i+.5)*step-cx,dy=(j+.5)*step-cy;
   const u=((by-cy)*dx+(cx-bx)*dy)/det,v=((cy-ay)*dx+(ax-cx)*dy)/det;
   if(u<0||v<0||u+v>1)continue;
   const z=cz+u*(az-cz)+v*(bz-cz),index=j*cols+i;
   if(z>depth[index])depth[index]=z;
  }
 }
 return ([x,y,z])=>{
  if(x<0||y<0||x>=w||y>=h)return false;
  return z+.04>=depth[Math.floor(y/step)*cols+Math.floor(x/step)];
 };
}
function facePath(ctx,pp){ctx.moveTo(pp[0][0],pp[0][1]);ctx.lineTo(pp[1][0],pp[1][1]);ctx.lineTo(pp[2][0],pp[2][1]);ctx.closePath();}
export function render(ctx,w,h,s,face=false){
 const a=s.yaw*Math.PI/180,b=s.pitch*Math.PI/180, ca=Math.cos(a),sa=Math.sin(a),cb=Math.cos(b),sb=Math.sin(b);
 const x=[ca,0,-sa],y=[sa*sb,-cb,ca*sb],z=[sa*cb,sb,ca*cb], scale=(face?h/.99:h/4.3)*s.zoom;
 const focus=[0,face?3.28:1.95,0], screen=p=>{const d=sub(p,focus);return [w*.5+dot(x,d)*scale,h*.50+dot(y,d)*scale,dot(z,d)]};
 const g=ctx.createRadialGradient(w/2,h*.41,h*.02,w/2,h*.6,w*.66);g.addColorStop(0,'#23323c');g.addColorStop(1,'#10171d');
 ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
 if(!face){
 ctx.lineWidth=1;ctx.strokeStyle='#40546060';
 for(let i=-6;i<=6;i++){const t=i*.38;for(const [a,b] of [[[t,0,-2.28],[t,0,2.28]],[[-2.28,0,t],[2.28,0,t]]]){const [x,y]=screen(a),[u,v]=screen(b);ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(u,v);ctx.stroke();}}
 }
 const faces=[], splats=[];let count=0,culled=0,checksum=0,occluded=0;
 const blended=s.mode==='hybrid'||s.mode==='bind', hasMesh=s.mode!=='splat', hasSplats=(s.mode==='splat'||blended)&&s.opacity>0;
 for(const part of parts){
  if(face&&part.center[1]<2.85 || !s.garment&&(part.role==='cloth'||part.name==='衣袖') || !s.pin&&part.role==='pin')continue;
  const v=part.vertices.map(p=>pose(p,part.role,s)), p=v.map(screen);
  for(const {f,b} of part.faces){
   const i=f[0],j=f[1],k=f[2],A=v[i],B=v[j],C=v[k],n=cross(sub(B,A),sub(C,A)),area=Math.hypot(...n);
   if(area<1e-10){culled++;continue}
   // Mode-independent checksum tracks the deformed surface, rather than doing
   // needless full covariance math just for UI text on every Mesh frame.
   count++;checksum+=(A[0]+B[0]+C[0])*(count%13)+(A[1]+B[1]+C[1])*(count%11)+(A[2]+B[2]+C[2])*(count%7);
   const signed=dot(z,n)/area;
   if(hasMesh&&signed<=0)continue;
   const light=.48+.5*Math.abs((.25*n[0]+.71*n[1]+.66*n[2])/area);
   const pp=[p[i],p[j],p[k]], d=(pp[0][2]+pp[1][2]+pp[2][2])/3;
   if(hasMesh)faces.push({d,pp,rgb:part.color.map(x=>Math.round(x*light)).join(',')});
   if(hasSplats&&(!blended||signed>.14)){
    const g=projectFace(b,[A,B,C],x,y);if(!g)continue;
    const xyz=screen(g.center),quantized=Math.round(light*36)/36;
    splats.push({d:xyz[2],xyz,e:g,rgb:part.color.map(x=>Math.round(x*quantized)),signed});
   }
  }
 }
 faces.sort((a,b)=>a.d-b.d);
 for(const q of faces){ctx.beginPath();facePath(ctx,q.pp);ctx.fillStyle='rgb('+q.rgb+')';ctx.fill();ctx.strokeStyle=ctx.fillStyle;ctx.lineWidth=.45;ctx.stroke();}
 if(splats.length){
  ctx.save();let visible;
  if(blended){
   visible=visibility(faces,w,h);ctx.beginPath();
   for(const q of faces)facePath(ctx,q.pp);
   ctx.clip();
  }
  splats.sort((a,b)=>a.d-b.d);
  for(const q of splats){
   if(blended&&!visible(q.xyz)){occluded++;continue}
   const [px,py]=q.xyz, size=scale*s.radius*(blended?1.3:1.55);
   const a=Math.max(.65,q.e.radii[0]*size),b=Math.max(.65,q.e.radii[1]*size);
   const cs=Math.cos(q.e.angle),sn=Math.sin(q.e.angle);
   ctx.setTransform(cs*a,sn*a,-sn*b,cs*b,px,py);
   ctx.globalAlpha=s.opacity*(blended?Math.min(.50,.66*q.signed):1);
   ctx.drawImage(sprite(ctx,q.rgb),-1,-1,2,2);
  }
  ctx.restore();
 }
 if(s.mode==='bind'&&!face){
  const pairs=[[[0,1.65,0],[0,2.65,0],'body'],[[0,2.65,0],[0,3.27,0],'head'],[[-.47,2.63,0],[-.65,1.51,.03],'la'],[[.47,2.63,0],[.65,1.51,.03],'ra'],[[-.18,1.65,0],[-.18,.19,.03],'ll'],[[.18,1.65,0],[.18,.19,.03],'rl']];
  ctx.lineWidth=2;ctx.strokeStyle='#b5fff0';ctx.fillStyle='#b5fff0';for(const [a,b,r] of pairs){const p=screen(pose(a,r,s)),q=screen(pose(b,r,s));ctx.beginPath();ctx.moveTo(...p.slice(0,2));ctx.lineTo(...q.slice(0,2));ctx.stroke();ctx.beginPath();ctx.arc(q[0],q[1],3.4,0,TAU);ctx.fill();}
 }
 return {count,culled,occluded,checksum:Number(checksum.toFixed(7))};
}
