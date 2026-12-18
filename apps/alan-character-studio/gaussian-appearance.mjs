/**
 * Small front-observation residual field. This is not texture reconstruction,
 * view synthesis, or a captured 3DGS scene. The display still uses the rigged
 * CPU mesh as its geometry; unseen surfaces retain their generated colour.
 *
 * Source pixels and masks are synchronously reduced, never kept by the
 * opaque token. The token is a WeakMap key only; serializing it contains no
 * source-derived data. Colour transfer affects preview splats only.
 */
const FIELDS=new WeakMap();
const APPLIED=new WeakSet();
const clamp=(v,lo=0,hi=1)=>Math.max(lo,Math.min(hi,v));
const rgb=s=>/^#[a-f\d]{6}$/i.test(s??'')?[1,3,5].map(x=>parseInt(s.slice(x,x+2),16)/255):null;
const lum=c=>c[0]*.2126+c[1]*.7152+c[2]*.0722;
const chroma=(a,b)=>Math.hypot(a[0]-a[1]-(b[0]-b[1]),a[1]-a[2]-(b[1]-b[2]));
const delta=(a,b)=>Math.hypot(...a.map((x,i)=>x-b[i]));
const linear=v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4;
const srgb=v=>v<=.0031308?v*12.92:1.055*v**(1/2.4)-.055;
const smooth=(x,a,b)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t)};
const mean=v=>[0,1,2].map(k=>v.reduce((n,c)=>n+c[k],0)/v.length);
const plausible=b=>b&&[b.cx,b.top,b.width,b.height].every(Number.isFinite)&&b.width>=16&&b.height>=16;

function kernel(image,mask,b,u,v,accept,wide=1){
 const x=b.cx+(u-.5)*b.width,y=b.top+v*b.height;
 const sx=Math.max(1,b.width/36)*wide,sy=Math.max(1,b.height/39)*wide;
 const {width:w,height:h,data}=image,good=[];
 for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++){
  const px=Math.round(x+i*sx),py=Math.round(y+j*sy),n=px+py*w;
  if(px<0||px>=w||py<0||py>=h||!mask[n]||data[n*4+3]<148)continue;
  const c=[data[n*4]/255,data[n*4+1]/255,data[n*4+2]/255];
  if(accept(c,u+i*sx/b.width,v+j*sy/b.height))good.push(c);
 }
 return good.length>=7?mean(good):null; // No averaging across an untrusted edge.
}

function field(image,mask,b,kind,expected,predicate){
 const size=kind==='garment'?24:18;
 const cells=new Int8Array(size*size*3),confidence=new Uint8Array(size*size);
 let valid=0;
 for(let j=0;j<size;j++)for(let i=0;i<size;i++){
  const u=i/(size-1),v=j/(size-1);
  const colour=kernel(image,mask,b,u,v,predicate);
  if(!colour)continue;
  const offset=(i+j*size)*3;
  // Keep distinctive chroma, avoid painting scene lighting into the actor.
  // A coarser field dampens cast shadows and exposure gradients on the face.
  const dark=lum(colour)-lum(expected);
  const low=kind==='garment'?null:kernel(image,mask,b,u,v,predicate,3.2);
  const base=kind==='garment'?expected:(low??expected).map((v,k)=>v*.34+expected[k]*.66);
  const width=kind==='garment'?.32:kind==='hair'?.125:.13;
  const diff=colour.map((x,k)=>clamp(x-base[k]-dark*(kind==='garment'?.48:.69),-width,width));
  if(kind!=='garment'&&Math.max(...diff.map(Math.abs))<.016)continue;
  confidence[i+j*size]=255;
  for(let k=0;k<3;k++)cells[offset+k]=Math.round(diff[k]*350);
  valid++;
 }
 return valid?{size,cells,confidence,valid}:null;
}

function noFeatures(face,u,v){
 const x=u-.5, eye=face.eyeY??.54, mouth=1-(face.lowerLip??.21), reach=(face.eyeSpacing??.39)*.5;
 const ew=(face.eyeWidth??.19)*.64,eh=ew*(face.eyeOpen??.6)+.055;
 if(((Math.abs(x)-reach)/ew)**2+((v-eye)/eh)**2<1)return false;
 if((x/((face.lipWidth??.22)*.66+.025))**2+((v-mouth)/.083)**2<1)return false;
 return true;
}

export function buildSourceAppearance(input,fit){
 const {image,mask,palette,method}=input??{};
 const b=fit?.bounds, evidence=fit?.evidence, face=fit?.face??{}, garment=fit?.garment;
 if(!image||!palette||!(mask instanceof Uint8Array)||!Number.isInteger(image.width)||!Number.isInteger(image.height)||
   image.data?.length!==image.width*image.height*4||mask.length!==image.width*image.height||
   !plausible(b)||method==='crop'||method==='border'&&input.box?.count>=mask.length*.81||
   !['landmarks','landmarks+contrast','contrast'].includes(evidence?.eyes))return null;
 const skin=rgb(palette.skin),hair=rgb(palette.hair),shirt=rgb(palette.shirt),pants=rgb(palette.pants);
 if(!(skin&&hair&&shirt&&pants))return null;
 // Use a relative hue/brightness test rather than a fixed range of skin tone.
 const skinlike=c=>chroma(c,skin)<.115&&Math.abs(lum(c)-lum(skin))<.19;
 const s=field(image,mask,b,'face',skin,(c,u,v)=>u>.09&&u<.91&&v>.27&&v<.94&&noFeatures(face,u,v)&&skinlike(c));
 const h=field(image,mask,b,'hair',hair,(c,u,v)=>v<.47&&u>.09&&u<.91&&
   !skinlike(c)&&delta(c,hair)<.24&&lum(c)<lum(hair)+.15);
 let g;
 if(plausible(garment)&&evidence.clothing==='colour-bands'){
  const gb=garment.bag,bag=rgb(gb?.color);
  g=field(image,mask,garment,'garment',shirt,(c,u,v)=>{
   if(u<.11||u>.89||v<.09||v>.93||skinlike(c)||lum(c)<.08)return false;
   if(delta(c,pants)<.12&&delta(c,pants)<delta(c,shirt)*.65)return false;
   if(bag){
    const t=clamp((v-gb.offset)/Math.max(.05,gb.y-gb.offset));
    const crossing=.5+gb.side*(-gb.start+(gb.e+gb.start)*t);
    const strap=Math.abs(u-crossing)<.083&&v>gb.offset-.09&&v<gb.y+.065;
    const pouch=v>gb.y-.23&&Math.abs(u-(.5+gb.side*gb.e))<.181;
    if((strap||pouch)&&chroma(c,bag)<.23&&delta(c,bag)<.40)return false;
   }
   return true;
  });
 }
 if(!(s||h||g))return null;
 const key=Object.freeze({kind:'local-appearance-v1'});
 // These are quantized bounded *residuals*, not raw ICC/RGBA/landmarks.
 FIELDS.set(key,{face:s,hair:h,garment:g});
 return key;
}
const empty=reason=>({sampled:0,face:0,hair:0,garment:0,reason});
function sample(atlas,u,v){
 if(!atlas||u<=0||u>=1||v<=0||v>=1)return null;
 const {size,cells,confidence}=atlas,x=u*(size-1),y=v*(size-1),ix=Math.floor(x),iy=Math.floor(y);
 const fx=x-ix,fy=y-iy,r=[0,0,0];
 let weight=0;
 for(let j=0;j<2;j++)for(let i=0;i<2;i++){
  const p=ix+i+(iy+j)*size, w=(i?fx:1-fx)*(j?fy:1-fy)*confidence[p]/255;
  weight+=w;
  for(let k=0;k<3;k++)r[k]+=w*cells[p*3+k]/350;
 }
 // Empty cells bleed toward zero, not an adjacent colour across a silhouette.
 return weight>.59?r:null;
}

const category=name=>name==='Identity_Skin'?'face':/^Identity_(?:hoodie|shirt|tee|longSleeve|jacket)$/.test(name)?'garment':
 /^IdentityHair_(?:Base|Locks)$/.test(name)?'hair':'';

export function applyGaussianAppearance(binding,appearance, options={}){
 const atlas=FIELDS.get(appearance);
 if(!atlas)return empty('no-compatible-front-source');
 const {count,restPositions:p,restNormals:n,colors:c,meshNames:names,meshIndices:ids}=binding??{};
 if(!Number.isInteger(count)||count<1||p?.length!==count*3||n?.length!==count*3||c?.length!==count*3||
    ids?.length!==count||!Array.isArray(names))return empty('no-neutral-binding');
 if(APPLIED.has(binding))return empty('already-applied');
 const isPart=names.map(category);
 const bounds={face:[Infinity,Infinity,-Infinity,-Infinity],garment:[Infinity,Infinity,-Infinity,-Infinity]};
 for(let i=0;i<count;i++){
  const kind=isPart[ids[i]];
  if(kind!=='face'&&kind!=='garment')continue;
  const [x,y]=p.subarray(i*3,i*3+2), b=bounds[kind];
  b[0]=Math.min(b[0],x);b[1]=Math.min(b[1],y);b[2]=Math.max(b[2],x);b[3]=Math.max(b[3],y);
 }
 const out=empty('masked-front-observation');
 for(let i=0;i<count;i++){
  const kind=isPart[ids[i]],j=i*3;
  if(!kind||options[kind]===false||!atlas[kind]||n[j+2]<.46||p[j+2]<=0)continue;
  const [l,b,r,t]=bounds[kind==='hair'?'face':kind];
  if(!(r-l>1e-8&&t-b>1e-8))continue;
  const u=(p[j]-l)/(r-l),v=(t-p[j+1])/(t-b);
  const d=sample(atlas[kind],u,v);
  if(!d||d.every(x=>Math.abs(x)<.014))continue;
  const w=smooth(n[j+2],.46,.87)*smooth(Math.min(u,1-u,v,1-v),.035,.115)*
    (kind==='garment'?.84:kind==='hair'?.57:.56);
  if(w<=.015)continue;
  for(let k=0;k<3;k++)c[j+k]=linear(clamp(srgb(clamp(c[j+k]))+d[k]*w));
  out.sampled++;out[kind]++;
 }
 if(out.sampled)APPLIED.add(binding);
 return out;
}
