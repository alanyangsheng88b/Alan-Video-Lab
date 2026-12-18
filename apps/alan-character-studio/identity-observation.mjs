/**
 * Ephemeral, browser-local projection reference. No RGBA/landmarks survive
 * this step. The small foreground bit mask is a user-picture derivative, not
 * telemetry or a project field. Callers must keep it only for local fitting.
 */
const WIDTH=128,HEIGHT=192;
const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x));
const round=x=>Math.round(x*100)/100;
const mid=a=>a.sort((l,r)=>l-r)[a.length>>1]??0;
const rgb=v=>/^#[\da-f]{6}$/i.test(v??'')?[1,3,5].map(i=>parseInt(v.slice(i,i+2),16)):null;
const d=(a,b)=>Math.hypot(...a.map((n,i)=>n-b[i]));
const rowExtent=(data,w,y,x0,x1,check=()=>true)=>{
 let l=Infinity,r=-Infinity,n=0;
 for(let x=x0;x<x1;x++)if(data[x+y*w]&&check(x,y)){l=Math.min(l,x);r=x;n++}
 return {l,r,n,width:n?r-l+1:0,mid:n?(l+r)*.5:0};
};
const boundsOf=(mask,w,h)=>{
 let x=w,y=h,r=-1,b=-1;
 for(let j=0;j<h;j++){
  const row=rowExtent(mask,w,j,0,w);
  if(!row.n)continue;
  x=Math.min(x,row.l);y=Math.min(y,j);r=Math.max(r,row.r);b=j;
 }
 return b>=y?{x,y,width:r-x+1,height:b-y+1}:null;
};
function poseEvidence(input,b,shape){
 const none={category:'unknown',confidence:0,basis:'limited-view'};
 if(input.framing!=='full'||!input.box||!b)return none;
 const {box,mask,image:{width:w,height:h},p}=input,H=box.height;
 const row=t=>rowExtent(mask,w,clamp(Math.round(b.top+b.height+t*H),box.y,Math.min(h-1,box.y+box.height-1)),
   Math.max(0,box.x),Math.min(w,box.x+box.width));
 const shoulder=Array.from({length:12},(_,i)=>row(.003+i*.007)).filter(a=>a.n);
 const wide=shoulder.sort((a,z)=>z.width-a.width)[0];
 const waist=mid(Array.from({length:15},(_,i)=>row(.12+i*.009).width));
 const middle=mid(Array.from({length:12},(_,i)=>row(.09+i*.013).width));
 const rightLeft=wide&&Math.min(b.cx-wide.l,wide.r-b.cx);
 const heightBalance=shape?.profile===true&&!input.frontal;
 if(!heightBalance&&wide?.width>.55*H&&wide.width>waist*1.58&&rightLeft>.215*H){
  return {category:'t-pose',confidence:.78,basis:'bilateral-shoulder-span'};
 }
 const s=p?.(11),t=p?.(12),l=p?.(15),r=p?.(16),a=p?.(23),z=p?.(24);
 if(s&&t&&l&&r&&a&&z){
  const sy=(s.y+t.y)*.5,hip=(a.y+z.y)*.5,k=(s.x+t.x)*.5;
  const centered=(l.x-k)*(r.x-k)<0&&Math.min(Math.abs(l.x-k),Math.abs(r.x-k))>.033*H;
  const visible=(x,y)=>x>=0&&x<w&&y>=0&&y<h&&mask[Math.floor(y)*w+Math.floor(x)];
  if(Math.abs(s.y-t.y)>.075*H||hip-sy<.102*H||![s,t,l,r].every(v=>visible(v.x,v.y)))return none;
  if(centered&&Math.max(Math.abs(l.y-sy),Math.abs(r.y-sy))<.074*H&&Math.abs(l.x-r.x)>.50*H)
   return {category:'t-pose',confidence:.91,basis:'bilateral-wrists'};
  if(centered&&Math.min(l.y-sy,r.y-sy)>.09*H&&Math.max(l.y,r.y)<hip+.22*H)
   return {category:'lowered-arms',confidence:.90,basis:'bilateral-wrists'};
  return {category:'unknown',confidence:0,basis:'noncanonical-wrists'};
 }
 // Without reliable wrists, a sustained two-sided sleeve/body run supports a
 // lowered-arms silhouette class only. It is not a hand landmark estimate.
 const good=Array.from({length:11},(_,i)=>row(.065+i*.014)).filter(a=>a.n&&
   Math.abs(a.mid-b.cx)<a.width*.18&&a.width>=.25*H&&a.n/a.width>.71).length;
 if(!heightBalance&&good>=8&&middle<.62*H&&middle>=.23*H&&wide?.width<1.55*middle)
  return {category:'lowered-arms',confidence:.62,basis:'compact-silhouette'};
 return none;
}

function pantsRow(input,fit){
 const {box,palette,mask,image}=input,{clothing,evidence}=fit;
 if(!['jeans','trousers'].includes(clothing?.bottom)||!Number.isFinite(evidence?.waist))return null;
 const col=rgb(palette?.pants),top=rgb(palette?.shirt);
 if(!col||!top||d(col,top)<29)return null;
 const {data,width:w,height:h}=image;
 const y0=box.y+evidence.waist*box.height, end=box.y+box.height-1;
 const rows=[];
 for(let i=0;i<12;i++){
  const y=Math.round(y0+(end-y0)*(.19+i*.020));
  if(y>=h)break;
  const cx=input.bodyCX;
  const line=rowExtent(mask,w,y,Math.max(0,Math.round(cx-box.height*.225)),
      Math.min(w,Math.round(cx+box.height*.225)),(x,y)=>{
       const off=(x+y*w)*4, c=[data[off],data[off+1],data[off+2]];
       return d(c,col)<68&&d(c,col)<d(c,top)*.90;
  });
  if(line.n>=.12*box.height&&line.n<line.width*.995&&line.width>.165*box.height&&Math.abs(line.mid-cx)<.08*box.height)
   rows.push({...line,y});
 }
 return rows.length>=4?rows.sort((a,z)=>a.width-z.width)[rows.length>>1]:null;
}
const valid=[0,-.245,.245];
export function buildIdentityObservation(input,fit={}){
 const {image,mask,box,method,framing}=input??{},b=fit.bounds;
 if(!image||!mask||!box||!b||!(box.width>=5&&box.height>=8)||mask.length!==image.width*image.height)return null;
 const {width:w,height:h}=image;
 // One common projection preserves aspect ratio; never stretch a portrait
 // to a whole-body canvas, and do not clip a posed wide subject to fit height.
 const scale=Math.min((WIDTH-10)/box.width,(HEIGHT-12)/box.height);
 const ox=(WIDTH-box.width*scale)*.5-box.x*scale,oy=(HEIGHT-box.height*scale)*.5-box.y*scale;
 const out=new Uint8Array(WIDTH*HEIGHT);
 for(let y=2;y<HEIGHT-2;y++)for(let x=2;x<WIDTH-2;x++){
  const px=(x+.5-ox)/scale,py=(y+.5-oy)/scale;
  let hits=0;
  for(const dy of valid)for(const dx of valid){
   const i=Math.floor(px+dx/scale),j=Math.floor(py+dy/scale);
   if(i>=0&&i<w&&j>=0&&j<h&&mask[i+j*w])hits++;
  }
  out[x+y*WIDTH]=Number(hits>=5);
 }
 const bounds=boundsOf(out,WIDTH,HEIGHT);
 if(!bounds)return null;
 const map=(x,y,w,h,short=true)=>{
  const left=clamp(x*scale+ox,0,WIDTH-1),top=clamp(y*scale+oy,0,HEIGHT-1);
  const width=round(clamp(w*scale,.5,WIDTH-left)),height=round(clamp(h*scale,.5,HEIGHT-top));
  return short?{x:round(left),y:round(top),w:width,h:height}:{x:round(left),y:round(top),width,height};
 };
 const head=b.width>4&&b.height>5?map(b.cx-b.width*.5,b.top,b.width,b.height,false):null;
 const eyes=fit.eyeBoxes?.filter(q=>q&&q.w>=2&&q.h>=1).map(q=>map(q.x,q.y,q.w,q.h)).sort((l,r)=>l.x-r.x);
 const paired=eyes?.length===2&&eyes[0].x+eyes[0].w<eyes[1].x&&
   Math.abs(eyes[0].y+eyes[0].h*.5-eyes[1].y-eyes[1].h*.5)<(head?.height??bounds.height)*.15;
 const frontal=paired&&(['landmarks','landmarks+contrast','contrast'].includes(fit.evidence?.eyes));
 const continuity=box.count/(box.width*box.height);
 const borderBad=method==='border'&&box.count/w/h>.78;
 const dark=method==='crop'||borderBad||continuity<.16||bounds.width<16||bounds.height<26;
 const clipped=framing==='full'&&((box.x<=1||box.x+box.width>=w-1)&&input.method!=='alpha'||box.y+box.height>=h-1);
 const pose=poseEvidence(input,b,fit.shape);
 const reasons=[];
 if(dark)reasons.push('mask-not-reliable');
 if(!frontal)reasons.push('front-not-confirmed');
 if(clipped)reasons.push('body-cropped');
 if(framing!=='full')reasons.push('not-full-body');
 if(pose.category==='unknown')reasons.push('pose-not-confirmed');
 const features={...(head?{head}:{}),evidence:{head:b.measured?'skin-edge':'foreground-envelope'}};
 if(frontal){
  features.eyes=eyes;features.evidence.eyes=fit.evidence?.eyes;
  if(fit.mouthBox?.w>=2&&fit.mouthBox?.h>=1){
   const q=fit.mouthBox;features.mouth=map(q.x,q.y,q.w,q.h);
   features.evidence.mouth=fit.evidence?.mouth;
  }
  const hairline=fit.forehead?.[3]??b.hairline;
  if(hairline>.10&&hairline<.57){
   features.hairline={y:round(clamp((b.top+hairline*b.height)*scale+oy,0,HEIGHT-1))};
   features.evidence.hairline=fit.forehead?'local-forehead-transitions':'skin-hair-colour-boundary';
  }
 }
 const row=!dark&&framing==='full'&&frontal?pantsRow(input,fit):null;
 if(row){
  features.pants={width:round(row.width*scale),y:round(row.y*scale+oy)};
  features.evidence.pants='foreground-colour-span';
 }
 const shirt=frontal&&!dark?fit.shirtObservation:null;
 if(shirt){
  features.shirt={width:round(shirt.width*scale),y:round(shirt.y*scale+oy)};
  features.evidence.shirt='segmented-torso-color-span';
 }
 return {width:WIDTH,height:HEIGHT,mask:out,bounds,framing,method,pose,features,
   alignment:frontal?'frontal':'ambiguous',trusted:frontal&&!dark&&!clipped,reasons,sourceGarments:fit.clothingEvidence};
}
