/**
 * Local frontal, weak-perspective fit. A CPU z-buffer projects the real skinned
 * meshes and relative face morphs, not bounding primitives, preset previews
 * or metadata. Only the first raster fits a camera. Source pixels, masks and
 * dense landmarks stay transient; reports contain aggregate measurements.
 */
import {buildIdentityAvatar} from './identity-rig.mjs';
import {identityReferenceExpression} from './identity-head.mjs';
import {disposeAvatar} from './image-avatar-provider.mjs';

const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
const round=n=>Math.round(n*1e5)/1e5;
const center=b=>b.x+b.w/2, middle=b=>b.y+b.h/2;
const mean=a=>a.reduce((x,y)=>x+y,0)/a.length;
const median=a=>a.length?a.sort((x,y)=>x-y)[a.length>>1]:null;
const finite=Number.isFinite;
const validBox=b=>b&&[b.x,b.y,b.w,b.h].every(finite)&&b.w>0&&b.h>0;
const isLocked=(locks,...keys)=>keys.some(k=>locks?.has?.(k)||locks?.includes?.(k)||locks?.[k]===true);
const BODY=1,FACE=2,HAIR=3,EYE_A=4,EYE_B=5,MOUTH=6,PANTS=7,TOP=8,ACCESSORY=9,SLEEVE=10,BAG=11;
const isHeadId=id=>id>=FACE&&id<=MOUTH;

function label(node){
 const name=node.name;
 if(/^Identity_(Iris|Sclera|Rim|Light|Spark)/.test(name))return name.includes('Left')?EYE_B:EYE_A;
 if(/^Identity_(UpperLip|LowerLip|OralLining|Tongue|Teeth)/.test(name))return MOUTH;
 if(/^Identity_(Skin|Ear|Lid|Brow)/.test(name))return FACE;
 if(/^Identity_(Left|Right)Sleeve/.test(name))return SLEEVE;
 return ({hair:HAIR,pants:PANTS,shirt:TOP,hat:ACCESSORY,bag:BAG,leftShoe:ACCESSORY,rightShoe:ACCESSORY})[node.userData.slot]??BODY;
}


// Compatibility with observed garment *categories* is a veto, not a
// metric. Both metadata and an actually visible mesh are required.
// "long-pants" is evidence of coverage, not a denim/fabric classifier.
const variants={
 top:new Set(['shirt','tee','hoodie','longSleeve','jacket']),
 bottom:new Set(['jeans','shorts','skirt','trousers','long-pants']),
 bag:new Set(['crossbody','none'])
};
const slotName={top:'shirt',bottom:'pants',bag:'bag'};
const slotLabels={top:'上衣',bottom:'下装',bag:'斜挎包'};
const scopeText='不计衣服款式、配件细节、材质、背面、侧视图或身份识别率。';
const dimensionLabels={
 silhouette:'正面轮廓',face:'正面五官',hair:'正面刘海边缘',
 clothing:'衣物可见宽度',accessories:'配件形状及位置',material:'颜色、图案与材质',multiview:'侧面、背面与姿态复现'
};
const blankDimension=(key,basis='未实测。')=>({status:'unmeasured',label:dimensionLabels[key],basis});
const blankDimensions=()=>Object.fromEntries(Object.keys(dimensionLabels).map(k=>[k,blankDimension(k)]));
const evidenceRows=(source,a)=>source?.sourceGarments??a.profile.clothingEvidence??{};
function observedType(slot,v){
 if(slot==='top'&&v==='t-shirt')v='tee';
 if(slot==='bottom'&&v==='longPants')v='long-pants';
 return variants[slot].has(v)?v:null;
}
function visibleMesh(node,root){
 for(let p=node;p;p=p.parent){
  if(!p.visible)return false;
  if(p===root)return true;
 }
 return false;
}
function auditGarmentSlots(model,a,o,override){
 const clothes=model.inspectAppearance?.()?.clothing??{...a.profile.clothing,...override};
 const evidence=evidenceRows(o,a);
 return Object.fromEntries(Object.keys(slotName).map(slot=>{
  const v=evidence[slot];
  const expected=v?.status==='observed'?observedType(slot,v.category):null;
  const observation=expected?'observed':v?.status==='uncertain'||v?.status==='observed'?'uncertain':'unavailable';
  const nodes=model.parts?.[slotName[slot]];
  const mesh=!Array.isArray(nodes)?'unknown':nodes.length===0?'missing':
   nodes.some(node=>visibleMesh(node,model.root))?'visible':'hidden';
  const value=slot==='bag'?clothes.bag===true?'crossbody':clothes.bag===false||mesh==='missing'?'none':null:clothes[slot];
  const generated=observedType(slot,value);
  const typeCompatible=slot==='bottom'&&expected==='long-pants'?['jeans','trousers'].includes(generated):
   slot==='top'&&expected==='shirt'?generated==='shirt'||generated==='tee':expected===generated;
  const outcome=!expected?'not-compared':expected==='none'?
   generated==='none'&&mesh==='missing'?'compatible':'conflict':
   typeCompatible&&mesh==='visible'?'compatible':'conflict';
  return [slot,{observation,expected,generated,mesh,outcome}];
 }));
}
function hasConflict(audit){return Object.values(audit).some(v=>v.outcome==='conflict')}
function auditFrontBag(slot,raster){
 if(slot.expected!=='crossbody'||slot.outcome!=='compatible')return;
 let n=0;
 for(const id of raster.ids)if(id===BAG)n++;
 slot.frontPixels=round(n/raster.ss**2);
 // This is presence in the same fixed frontal render, not a match of
 // position, appearance or straps to the photo.
 if(slot.frontPixels<2){slot.outcome='conflict';slot.projection='obscured-or-outside'}
 else slot.projection='present';
}
function sameGarmentSlots(before,after){
 return Object.keys(before).every(k=>{
  const a=before[k],b=after[k];
  return a.generated===b.generated&&a.mesh===b.mesh&&a.outcome===b.outcome;
 });
}

function dimensionsOf(before,after,{body,blocked,slotAudit}){
 const dims=blankDimensions();
 const rows=keys=>Object.fromEntries(keys.filter(k=>finite(before[k])&&finite(after[k])).map(k=>[k,{before:before[k],after:after[k]}]));
 function add(key,basis,metrics){
  dims[key]={status:'measured',label:dimensionLabels[key],basis,metrics};
 }
 add('silhouette',body?'固定正面机位，头部与可见人物投影。上／下身是固定高度分区；手臂位置是近似。':'固定正面机位，仅比较头部轮廓。',rows(body?['headIoU','silhouetteIoU','upperOutlineIoU','lowerOutlineIoU']:['headIoU']));
 const face=rows(['eyeErrorPx','mouthErrorPx']),hair=rows(['hairlineErrorPx']);
 if(Object.keys(face).length)add('face','比较可见双眼／嘴部范围，不测不可见五官、身份或表情自然度。',face);
 if(Object.keys(hair).length)add('hair','仅比较正面可见发际线位置，不测发束、发质与后脑外形。',hair);
 const clothing=rows(['shirtErrorPx','pantsErrorPx']);
 if(blocked){
  const affected=['top','bottom'].filter(k=>slotAudit[k].outcome==='conflict');
  dims.clothing={status:affected.length?'conflict':'limited',label:dimensionLabels.clothing,basis:affected.length?
   affected.map(k=>slotLabels[k]).join('、')+'与可见线索冲突；已排除衣物，不用宽度抵消款式差异。':
   '配件存在冲突；已排除整个身体和衣物，不将缺失配件计为可比较的轮廓。'};
 }else if(Object.keys(clothing).length){
  add('clothing','仅比较有依据的一处上衣／裤腿宽度，不代表款式、领口、口袋、图案或剪裁吻合。',clothing);
 }else{
  const checked=['top','bottom'].some(k=>slotAudit[k].outcome==='compatible');
  dims.clothing={...blankDimension('clothing',checked?
   '可见类别有相容的生成部件，但实际衣物结构、版型与材质未实测。':
   '没有足够的可见衣物证据；不可由轮廓分推断衣服已对齐。'),status:checked?'limited':'unmeasured'};
 }
 if(slotAudit.bag.outcome==='conflict')
  dims.accessories={status:'conflict',label:dimensionLabels.accessories,basis:'斜挎包可见证据与生成部件不一致，位置、带子与外观未测量。'};
 else if(slotAudit.bag.outcome==='compatible')
  dims.accessories={status:'limited',label:dimensionLabels.accessories,basis:'核对生成配置和正面是否看得到部件；未测斜挎包位置、带子或形状。'};
 else dims.accessories=blankDimension('accessories','没有足够证据判断配件是否相同。');
 dims.material=blankDimension('material','评分只测几何，不比较颜色、印花、投影光照或材质。');
 dims.multiview=blankDimension('multiview','不是相机标定或姿势复刻；其他视角与不可见区域没有验证。');
 return dims;
}

function usable(a,o){
 if(!a?.profile?.face||!o?.trusted||o.alignment!=='frontal')return false;
 const {width:w,height:h,bounds:b,features:f,mask}=o;
 if(!Number.isInteger(w)||!Number.isInteger(h)||w<16||h<16||w*h>512*512||
    mask?.length!==w*h||!b||!f?.head)return false;
 for(const r of [b,f.head]){
  if(![r.x,r.y,r.width,r.height].every(finite)||r.height<12||r.width<8||
     r.x<-.5||r.y<-.5||r.x+r.width>w+1||r.y+r.height>h+1)return false;
 }
 let foreground=0;
 for(let i=0;i<mask.length;i++)if(mask[i])foreground++;
 return foreground>=Math.max(50,b.width*b.height*.08)&&foreground<mask.length*.97;
}

// A change in strand count can also cross an auto-LOD budget boundary.
// Compare posed geometry, not just parameter names, before accepting a
// candidate with locked sections. No protected vertices enter the report.
function protectedIds(locks){
 const ids=new Set();
 if(isLocked(locks,'face','head','skin','eyes'))for(const v of [FACE,EYE_A,EYE_B,MOUTH])ids.add(v);
 if(isLocked(locks,'hair','head'))ids.add(HAIR);
 if(isLocked(locks,'body','proportions','skeleton'))ids.add(BODY);
 if(isLocked(locks,'outfit','wardrobe','clothing','pants','apparel','shirt','bag','shoes'))
  for(const v of [TOP,PANTS,ACCESSORY,SLEEVE,BAG])ids.add(v);
 return ids;
}
function sameGeometry(before,current){
 const equal=(a,b)=>a===b||a?.length===b?.length&&a?.every((x,j)=>x===b[j]);
 return before.length===current.length&&before.every((a,i)=>{
  const b=current[i];
  return a.id===b.id&&equal(a.xyz,b.xyz)&&equal(a.index,b.index);
 });
}
// Always use a new fit candidate. No pose or material mutations of the live
// scene, no change in animation time and no allocation of a WebGL context.
function pose(model,analysis,angle){
 model.setExpression?.(identityReferenceExpression(analysis));
 for(const [id,sign] of [['LeftArm',-1],['RightArm',1]]){
  const b=model.bones?.get(id);
  if(b)b.rotation.z=sign*angle;
 }
 model.root.updateMatrixWorld(true);
}
function worldGeometry(T,root){
 const p=new T.Vector3(),meshes=[];
 let y0=Infinity,y1=-Infinity,chin=Infinity;
 root.traverseVisible(node=>{
  if(!node.isMesh)return;
  const g=node.geometry,n=g.attributes.position.count,xyz=new Float32Array(n*3),id=label(node);
  for(let i=0;i<n;i++){
   node.getVertexPosition(i,p).applyMatrix4(node.matrixWorld);
   p.toArray(xyz,i*3);
   y0=Math.min(y0,p.y);y1=Math.max(y1,p.y);
   if(id===FACE)chin=Math.min(chin,p.y);
  }
  meshes.push({xyz,id,index:g.index?.array});
 });
 if(!finite(y0)||!finite(y1)||y1-y0<.01)throw Error('无法投影角色：网格或骨骼坐标无效。');
 return {meshes,y0,y1,chin};
}
function fitCamera(g,o,full,bodyPose,angle){
 const h=o.features.head,b=full?o.bounds:h;
 const scale=b.height/(g.y1-(full?g.y0:g.chin));
 if(!finite(scale)||scale<=0)throw Error('角色缺少可比较的头部几何。');
 return {projection:'orthographic',width:o.width,height:o.height,pixelsPerUnit:scale,
  cx:h.x+h.width/2,cy:b.y+g.y1*scale,pose:bodyPose,armAngle:angle};
}

// Two subpixels per axis minimum for the small frontal reference. Every
// triangle uses barycentric depth so occluded eyes and clothes don't score.
function raster(g,camera){
 const {width,height,cx,cy,pixelsPerUnit:k}=camera;
 const ss=width*height<=40000?3:2, w=width*ss,h=height*ss;
 const z=new Float32Array(w*h).fill(-Infinity),ids=new Uint8Array(w*h);
 let triangles=0;
 for(const {xyz:v,index,id} of g.meshes){
  for(let j=0;j<v.length;j+=3){v[j]=(cx+v[j]*k)*ss;v[j+1]=(cy-v[j+1]*k)*ss}
  const count=index?.length??v.length/3;
  for(let i=0;i<count;i+=3){
   triangles++;
   const a=index?index[i]*3:i*3,b=index?index[i+1]*3:a+3,c=index?index[i+2]*3:a+6;
   const ax=v[a],ay=v[a+1],az=v[a+2],bx=v[b],by=v[b+1],cx=v[c],cy=v[c+1];
   const x0=Math.max(0,Math.ceil(Math.min(ax,bx,cx)-.5)),x1=Math.min(w-1,Math.floor(Math.max(ax,bx,cx)-.5));
   const y0=Math.max(0,Math.ceil(Math.min(ay,by,cy)-.5)),y1=Math.min(h-1,Math.floor(Math.max(ay,by,cy)-.5));
   if(x0>x1||y0>y1)continue;
   const u=bx-ax,vv=by-ay,s=cx-ax,t=cy-ay,det=u*t-vv*s;
   if(Math.abs(det)<1e-8)continue;
   for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
    const dx=x+.5-ax,dy=y+.5-ay,l=(dx*t-dy*s)/det,m=(dy*u-dx*vv)/det;
    if(l<0||m<0||l+m>1)continue;
    const j=y*w+x,depth=az+l*(v[b+2]-az)+m*(v[c+2]-az);
    if(depth>z[j]){ids[j]=id;z[j]=depth}
   }
  }
 }
 return {triangles,ids,w,h,ss};
}

function partRect(r,id){
 let l=Infinity,t=Infinity,right=-1,b=-1;
 for(let i=0;i<r.ids.length;i++)if(r.ids[i]===id){
  const x=i%r.w,y=Math.floor(i/r.w);
  l=Math.min(l,x);right=Math.max(right,x);t=Math.min(t,y);b=Math.max(b,y);
 }
 if(right<0)return null;
 return {x:l/r.ss,y:t/r.ss,w:(right-l+1)/r.ss,h:(b-t+1)/r.ss};
}
function rowSpan(row,y,w,pred){
 let l=0,r=w-1;
 while(l<w&&!pred(row[y*w+l]))l++;
 while(r>=0&&!pred(row[y*w+r]))r--;
 return Math.max(0,r-l+1);
}
function band(r,o,y0,y1,source=false,pred=Boolean){
 const values=[];
 for(let y=Math.max(0,Math.round(y0));y<Math.min(o.height,y1);y++){
  const v=source?rowSpan(o.mask,y,o.width,Boolean):rowSpan(r.ids,y*r.ss+(r.ss>>1),r.w,pred)/r.ss;
  if(v>0)values.push(v);
 }
 return median(values);
}
function rectError(a,b){
 return Math.hypot(center(a)-center(b),middle(a)-middle(b),.5*(a.w-b.w),.5*(a.h-b.h));
}

function measure(r,o,body,slots){
 const {features:f}=o,b=f.head,hh=b.height,hw=b.width;
 let intersection=0,union=0,hits=0,total=0,foreground=0;
 let upperHits=0,upperTotal=0,lowerHits=0,lowerTotal=0;
 const headBottom=(b.y+hh)*r.ss,bodySplit=(o.bounds.y+.63*o.bounds.height)*r.ss;
 for(let y=0;y<r.h;y++){
  const isHead=y<headBottom&&y>=(b.y-.15*hh)*r.ss;
  const iy=Math.floor(y/r.ss)*o.width;
  for(let x=0;x<r.w;x++){
   const id=r.ids[y*r.w+x],m=!!id,ref=!!o.mask[iy+Math.floor(x/r.ss)];
   if(m)foreground++;
   if(isHead){
    const head=isHeadId(id);
    if(head||ref)total++;
    if(head&&ref)hits++;
   }
   if(!m&&!ref)continue;
   if(body){
    union++;if(m&&ref)intersection++;
    if(y>=headBottom&&y<bodySplit){upperTotal++;if(m&&ref)upperHits++}
    if(y>=bodySplit){lowerTotal++;if(m&&ref)lowerHits++}
   }
  }
 }
 const headIoU=hits/Math.max(1,total),silhouetteIoU=body?intersection/Math.max(1,union):headIoU;
 const metrics={headIoU:round(headIoU),silhouetteIoU:round(silhouetteIoU),
  foregroundPixels:Math.round(foreground/r.ss**2),triangles:r.triangles};
 if(body){
  metrics.upperOutlineIoU=round(upperHits/Math.max(1,upperTotal));
  metrics.lowerOutlineIoU=round(lowerHits/Math.max(1,lowerTotal));
 }
 const observedEyes=f.eyes?.length===2&&f.eyes.every(validBox)?[...f.eyes].sort((a,b)=>a.x-b.x):null;
 const eyes=[partRect(r,EYE_A),partRect(r,EYE_B)];
 const head=partRect(r,FACE),mouth=partRect(r,MOUTH);
 const contour=(a,z)=>{
  const y0=b.y+hh*a,y1=b.y+hh*z;
  const actual=band(r,o,y0,y1),target=band(r,o,y0,y1,true);
  return target&&actual?target/actual:1;
 };
 const diff={hair:contour(.13,.4),cheek:contour(.48,.73),jaw:contour(.77,.9),
  chin:head?b.y+hh-(head.y+head.h):0};
 if(body){
  // Narrow arms-down jackets and tall bare legs have very different
  // silhouettes. Only fit widths from canonical, unoccluded body bands.
  // Leave pantaloon volume to its own garment control if observed.
  const H=o.bounds.height;
  function relativeSpan(y0,y1){
   const actual=band(r,o,y0,y1),target=band(r,o,y0,y1,true);
   return target&&actual&&target/actual>.55&&target/actual<1.5?target/actual:1;
  }
  const start=b.y+hh;
  diff.shoulders=relativeSpan(start+.085*H,start+.157*H);
  if(!f.pants)diff.hips=relativeSpan(o.bounds.y+.75*H,o.bounds.y+.86*H);
 }
 const scores=[[headIoU,body?.29:.49]];
 if(body)scores.push([silhouetteIoU,.29]);
 // Missing visible features are a maximal error, not a reason to shrink
 // the denominator when a candidate buries an eye behind the fringe.
 function add(key,err,scale,weight){
  metrics[key]=round(err);scores.push([Math.max(0,1-err/scale),weight]);
 }
 if(observedEyes){
  const visible=eyes.every(validBox);
  add('eyeErrorPx',visible?mean(eyes.map((v,i)=>rectError(v,observedEyes[i]))):hw,.22*hw,.24);
  if(visible){
   const [a,b]=eyes,[l,h]=observedEyes;
   diff.eyeSpacing=(center(h)-center(l))-(center(b)-center(a));
   diff.eyeY=mean(observedEyes.map(middle))-mean(eyes.map(middle));
   diff.eyeWidth=(l.w+h.w)/(a.w+b.w);
   diff.eyeOpen=(l.h+h.h)/(a.h+b.h)/diff.eyeWidth;
  }
 }
 if(validBox(f.mouth)){
  add('mouthErrorPx',mouth?rectError(mouth,f.mouth):hh,.18*hh,.095);
  if(mouth){diff.lipWidth=f.mouth.w/mouth.w;diff.lipY=middle(f.mouth)-middle(mouth)}
 }
 if(finite(f.hairline?.y)){
  const edges=[];
  for(let x=Math.max(0,Math.ceil((b.x+hw*.21)*r.ss));x<Math.min(r.w,(b.x+hw*.79)*r.ss);x++){
   for(let y=Math.min(r.h-1,Math.floor((b.y+.62*hh)*r.ss));y>=b.y*r.ss;y--)
    if(r.ids[y*r.w+x]===HAIR){edges.push((y+1)/r.ss);break}
  }
  const line=median(edges);
  add('hairlineErrorPx',line===null?hh:Math.abs(line-f.hairline.y),.35*hh,.085);
  if(line!==null)diff.fringe=f.hairline.y-line;
 }
 if(body&&slots.bottom.outcome==='compatible'&&finite(f.pants?.y)&&f.pants.width>4){
  const w=band(r,o,f.pants.y-2,f.pants.y+3,false,id=>id===PANTS);
  add('pantsErrorPx',Math.abs((w??0)-f.pants.width),f.pants.width,.08);
  if(w)diff.pants=f.pants.width/w;
 }
 if(body&&slots.top.outcome==='compatible'&&finite(f.shirt?.y)&&f.shirt.width>4){
  // Sleeves have separate IDs. Interior gaps occluded by a diagonal strap
  // do not shrink the extent of the visible front torso.
  const width=band(r,o,f.shirt.y-1.5,f.shirt.y+2,false,id=>id===TOP);
  add('shirtErrorPx',Math.abs((width??0)-f.shirt.width),f.shirt.width,.07);
  if(width)diff.shirt=f.shirt.width/width;
 }
 const score=Math.round(10000*scores.reduce((n,[s,w])=>n+s*w,0)/scores.reduce((n,[,w])=>n+w,0))/100;
 return {score,metrics,diff};
}

function proposal(base,last,obs,locks,gain,body,mode){
 const p=base.profile,face={...p.face},hair={...p.hair},clothing={...p.clothing};
 const proportions={...base.proportions};
 const h=obs.features.head.height,w=obs.features.head.width;
 const d=last.diff,changes=[];
 const faceLocked=isLocked(locks,'face','head','skin','eyes'),hairLocked=isLocked(locks,'hair','head');
 const outfitLocked=isLocked(locks,'outfit','wardrobe','clothing','pants','apparel','shirt','bag','shoes');
 function adjust(obj,name,delta,max,lo,hi,initial){
  const v=obj[name]??initial;
  if(!finite(v)||!finite(delta)||Math.abs(delta*gain)<.0001)return;
  const next=round(clamp(v+clamp(delta*gain,-max,max),lo,hi));
  if(next!==v){obj[name]=next;changes.push(name)}
 }
 const growth=mode==='features'?0:clamp((d.cheek-1)*.65,-.095,.095);
 const canResize=body&&!faceLocked&&!hairLocked&&!outfitLocked&&!isLocked(locks,'body','proportions','skeleton')&&mode!=='features';
 if(canResize){
  adjust(proportions,'shoulderWidth',.52*(d.shoulders-1)*proportions.shoulderWidth,.018,.167,.355);
  adjust(proportions,'hipWidth',.63*(d.hips-1)*proportions.hipWidth,.022,.13,.34);
 }
 if(!faceLocked){
  if(!hairLocked&&mode!=='features'){
   // The hair shell follows face width. Keep that shared coordinate
   // immutable whenever either section is locked.
   adjust(face,'widthHeight',growth*face.widthHeight,.08,.62,1.21);
   adjust(face,'jawWidth',.68*(d.jaw-d.cheek),.075,.5,.94,.74);
  }
  const expansion=(face.widthHeight/(p.face.widthHeight||1)-1)||0;
  if(mode!=='contour'&&!hairLocked&&p.references?.faceDetail?.status!=='applied'){
   // The fringe guard also depends on eyelid height, so don't reproject
   // eyes when hair is locked. A front close-up supersedes small full-body cues.
   adjust(face,'eyeY',d.eyeY/h,.036,.42,.68);
   adjust(face,'eyeSpacing',d.eyeSpacing/w-expansion*face.eyeSpacing,.04,.27,.51);
   adjust(face,'eyeWidth',(d.eyeWidth-1-expansion)*face.eyeWidth,.029,.10,.293);
   adjust(face,'eyeOpen',(d.eyeOpen-1)*face.eyeOpen,.095,.22,1.2);
  }
  if(mode!=='contour'&&p.references?.faceDetail?.status!=='applied'){
   adjust(face,'lipWidth',(d.lipWidth-1-expansion)*(face.lipWidth??.26),.042,.116,.48,.26);
   adjust(face,'lowerLip',-d.lipY/h,.03,.116,.313);
  }
  if(canResize){
   adjust(proportions,'headHeight',.66*d.chin/obs.bounds.height,.018,.148,Math.min(.435,1-(proportions.legLength??.3)-.147));
   if(changes.includes('headHeight'))proportions.torsoLength=round(1-proportions.headHeight-(proportions.legLength??.3));
  }
  if(changes.includes('widthHeight')||changes.includes('headHeight'))proportions.headWidth=round(face.widthHeight*proportions.headHeight);
  if(changes.includes('eyeSpacing'))proportions.eyeSpacing=face.eyeSpacing;
 }
 if(!hairLocked&&mode!=='features'){
  adjust(hair,'volume',3.3*(d.hair-1-(faceLocked?0:growth)),.16,.025,1,.46);
  adjust(hair,'fringe',4.2*d.fringe/h,.18,0,1,.42);
 }
 if(!outfitLocked&&mode!=='features'&&body){
  adjust(clothing,'pantWidthScale',1.12*(d.pants-1),.102,.82,1.27,1);
  adjust(clothing,'shirtWidthScale',.74*(d.shirt-1),.07,.87,1.21,1);
 }
 return {changes,analysis:{...base,proportions,profile:{...p,face,hair,clothing,proportions}}};
}

// Deliberately conservative: never trade a visibly worse contour or an
// obscured eye for a better average, even after several accepted iterations.
function rejection(candidate,best,initial){
 if(candidate.lockMismatch)return 'locked-geometry';
 if(!sameGarmentSlots(initial.slotAudit,candidate.slotAudit))return 'generated-apparel-changed';
 if(candidate.score<=best.score)return 'no-better-geometry';
 const c=candidate.metrics;
 for(const r of [best.metrics,initial.metrics]){
  if(c.headIoU<r.headIoU-.007||c.silhouetteIoU<r.silhouetteIoU-.004)return 'outline-regression';
  for(const key of ['upperOutlineIoU','lowerOutlineIoU'])
   if(finite(r[key])&&(!finite(c[key])||c[key]<r[key]-.014))return key+'-regression';
  for(const key of ['eyeErrorPx','mouthErrorPx','hairlineErrorPx','pantsErrorPx','shirtErrorPx'])
   if(finite(r[key])&&(!finite(c[key])||c[key]>r[key]+.72))return key+'-regression';
 }
 return null;
}

/** Returns best parameters only. build(), if provided, must return a fresh
 * owned {root,bones,setExpression}; all candidates are disposed in finally.
 * Independent of the UI, networking, local storage and platform inference. */
export async function refineIdentity(THREE,analysis,options={}){
 const {observation:o,quality='medium',settings,outfitOverrides,signal,onProgress,locks,build}=options;
 const total=clamp(Number.isFinite(options.iterations)?Math.floor(options.iterations):3,0,8);
 signal?.throwIfAborted();
 const report={supported:false,before:null,after:null,bestRound:0,rounds:[],metrics:{},confidence:'unusable',
  dimensions:blankDimensions(),warnings:[],blockedByClothing:false,candidateSource:'local-cpu-parametric-rerender',coverage:'unavailable',
  reason:'请用轮廓清楚、五官可见的正面照片。无法可靠测量，本次未评分。',scope:'仅比较正面可见几何，不代表身份识别率。'};
 if(!usable(analysis,o))return {analysis,report};
 const visibility=options.visibility??{};
 if(visibility.hair===false){
  report.reason='当前隐藏了头发，无法与原图完整比较。请先显示头发。';
  return {analysis,report};
 }
 const regionLocks=protectedIds(locks);
 const full=(o.framing??analysis.framing)==='full';
 const hiddenClothing=Object.entries(visibility).some(([k,v])=>v===false&&['pants','shirt','shoes','leftShoe','rightShoe','bag'].includes(k));
 const bodyReliable=full&&!hiddenClothing&&o.pose?.confidence>=.5&&['t-pose','lowered-arms'].includes(o.pose.category);
 let body=bodyReliable,blocked=false,poseType='head-only',angle=0,slotAudit,camera,referenceGeometry;
 async function evaluate(a,round){
  signal?.throwIfAborted();
  // Let the browser display a completed stage or deliver an abort, not a
  // fabricated timer-based percentage.
  await new Promise(resolve=>setTimeout(resolve,0));
  signal?.throwIfAborted();
  const model=build?await build(a):buildIdentityAvatar(THREE,a,{quality,outfitOverrides,
   settings:settings?{...settings,textureSize:0}:undefined});
  try{
   signal?.throwIfAborted();
   for(const [key,v] of Object.entries(visibility))
    if(v===false&&model.parts?.[key]?.length)model.setPartVisible(key,false);
   const slots=auditGarmentSlots(model,a,o,outfitOverrides);
   if(round===0){
    slotAudit=slots;blocked=hasConflict(slots);body=bodyReliable&&!blocked;
    poseType=body?o.pose.category:'head-only';
    angle=poseType==='lowered-arms'?1.37:0;
   }
   pose(model,a,angle);
   let g=worldGeometry(THREE,model.root);
   camera??=fitCamera(g,o,full,poseType,angle);
   let r;
   if(slots.bag.expected==='crossbody'&&slots.bag.outcome==='compatible'){
    // The first projection mutates only temporary geometry. Snapshot
    // protected vertices before it, unless we have to re-pose below.
    const projected={...g,meshes:g.meshes.map(m=>({...m,xyz:m.xyz.slice()}))};
    r=raster(projected,camera);
    auditFrontBag(slots.bag,r);
    if(round===0&&!blocked&&hasConflict(slots)){
     blocked=true;body=false;poseType='head-only';angle=0;
     camera={...camera,pose:poseType,armAngle:angle};
     pose(model,a,angle);
     g=worldGeometry(THREE,model.root);
     r=undefined;
    }
   }
   let lockMismatch=false;
   if(regionLocks.size){
    const section=g.meshes.filter(m=>regionLocks.has(m.id));
    if(round===0)referenceGeometry=section.map(m=>({...m,xyz:m.xyz.slice()}));
    else lockMismatch=!sameGeometry(referenceGeometry,section);
   }
   return {...measure(r??raster(g,camera),o,body,slotAudit),lockMismatch,slotAudit:slots};
  }finally{disposeAvatar(model.root)}
 }
 let current=analysis,best=await evaluate(analysis,0);
 const initial=best;
 report.supported=true;report.reason='';
 report.blockedByClothing=blocked;
 report.slotAudit=slotAudit;
 report.coverage=body?'front-figure':'front-head';
 report.poseEvidence={source:o.pose?.category==='t-pose'?'t-pose':o.pose?.category==='lowered-arms'?'lowered-arms':'unknown',
  used:poseType,approximated:poseType!=='head-only'};
 report.scope=(body?'正面轮廓与部分可见几何，手臂姿势近似。':blocked?'衣物或配件有冲突，只比较正面头部几何。':'仅正面头部轮廓与可见五官，未评估身体。')+scopeText;
 if(blocked)report.warnings.push('下列部件与原图可见证据冲突：'+Object.entries(slotAudit).filter(([,v])=>v.outcome==='conflict').map(([k])=>slotLabels[k]).join('、')+'。本轮不会调整身体、服装或配件，请先核对部件。');
 if(body&&Object.values(slotAudit).some(v=>v.outcome==='not-compared'))report.warnings.push('部分衣物或配件证据不足。分数上升不表示衣服匹配。');
 if(!body&&!blocked&&full)report.warnings.push('身体姿势不明或有部件被隐藏，未比较身体。');
 report.confidence=body&&finite(best.metrics.eyeErrorPx)?'moderate':'limited';
 report.before=report.after=best.score;
 report.camera=camera;report.metrics.before=best.metrics;
 const progress=round=>{
  onProgress?.({round,total,best:best.score,stage:round?'已比较候选几何':'已测量当前模型'});
  signal?.throwIfAborted();
 };
 progress(0);
 let rejected=0;
 for(let round=1;round<=total;round++){
  const mode=rejected===0?'all':rejected%2?'features':'contour';
  const gain=.84/Math.pow(1.28,round-1);
  let next=proposal(current,best,o,locks,gain,body,mode);
  if(!next.changes.length&&mode!=='all')next=proposal(current,best,o,locks,gain,body,'all');
  if(!next.changes.length)break;
  const candidate=await evaluate(next.analysis,round);
  const rejectedBecause=rejection(candidate,best,initial);
  const accepted=rejectedBecause===null;
  report.rounds.push({round,score:candidate.score,accepted,changes:next.changes,metrics:candidate.metrics,lockMismatch:candidate.lockMismatch,rejectedBecause});
  if(accepted){
   best=candidate;current=next.analysis;report.bestRound=round;report.after=best.score;rejected=0;
  }else rejected++;
  progress(round);
 }
 report.metrics.after=best.metrics;
 report.dimensions=dimensionsOf(initial.metrics,best.metrics,{body,blocked,slotAudit});
 if(!report.bestRound)report.reason=report.rounds.length?'未找到更好的稳定候选，保留原版。':'已锁定相关部件或没有可靠修正量，保留原版。';
 return {analysis:current,report};
}
