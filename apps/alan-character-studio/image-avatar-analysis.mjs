// Local still-image fitting. Only bounded measurements and colour estimates
// are serializable; the pixel buffer, silhouette and detected face never
// become part of a project, telemetry, a model or a network request.
import { createVision } from '../../packages/alan-character-capture/vision.mjs';

const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
const round=v=>Math.round(v*10000)/10000;
const median=values=>values.sort((a,b)=>a-b)[values.length>>1];
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const hex=rgb=>'#'+rgb.map(c=>Math.round(c).toString(16).padStart(2,'0')).join('');
const luminance=([r,g,b])=>.2126*r+.7152*g+.0722*b;
const valid=(v,choices)=>choices.includes(v)?v:'auto';
const visible=p=>p&&p.x>=0&&p.y>=0&&p.x<=1&&p.y<=1&&(p.visibility??1)>=.55;
const styleBasis={
  real:{headHeight:.14,headWidth:.107,legLength:.49,shoulderWidth:.25,hipWidth:.19},
  cartoon:{headHeight:.215,headWidth:.185,legLength:.437,shoulderWidth:.258,hipWidth:.208},
  chibi:{headHeight:.339,headWidth:.312,legLength:.345,shoulderWidth:.274,hipWidth:.226}
};
const emptyMessage='未找到可用的人物轮廓。请换用清晰的单人图，优先正面、背景简洁的图片。';

// On flat artwork, a flood fill of border-connected similar colours avoids
// punching holes through light eyes, shoes and patterned clothing.
function edgeMask({data,width:w,height:h}){
  const n=w*h, corners=[];
  let transparent=0;
  for(let i=0;i<n;i++)if(data[4*i+3]<64)transparent++;
  if(transparent>.045*n)return {mask:Uint8Array.from({length:n},(_,i)=>+(data[4*i+3]>=96)),method:'alpha'};
  for(let i=0;i<n;i++)if(i<w||i>=w*(h-1)||i%w===0||i%w===w-1)corners.push(4*i);
  const [r,g,b]=[0,1,2].map(k=>median(corners.map(i=>data[i+k])));
  const delta=i=>Math.max(Math.abs(data[i]-r),Math.abs(data[i+1]-g),Math.abs(data[i+2]-b));
  const tolerance=clamp(median(corners.map(delta))*2.3+17,19,48);
  const queue=new Uint32Array(n), mask=new Uint8Array(n).fill(1);
  let end=0;
  function enqueue(i) {
    if(mask[i]&&(data[i*4+3]<96||delta(4*i)<=tolerance)){
      mask[i]=0;
      queue[end++]=i;
    }
  }
  for(const i of corners)enqueue(i/4);
  for(let k=0;k<end;k++){
    const i=queue[k];
    if(i%w>0)enqueue(i-1);
    if(i%w<w-1)enqueue(i+1);
    if(i>=w)enqueue(i-w);
    if(i<n-w)enqueue(i+w);
  }
  return {mask,method:end<n*.045?'crop':'border'};
}

function component(mask,w,h){
  const labels=new Int32Array(mask.length), q=new Int32Array(mask.length);
  let id=0, best=null, next=0;
  function add(i){if(mask[i]&&!labels[i]){labels[i]=id;q[next++]=i}}
  for(let i=0;i<mask.length;i++){
    if(!mask[i]||labels[i])continue;
    id++; next=0; add(i);
    let x0=w,y0=h,x1=0,y1=0;
    for(let k=0;k<next;k++){
      const j=q[k], x=j%w, y=Math.floor(j/w);
      x0=Math.min(x,x0);x1=Math.max(x,x1);y0=Math.min(y,y0);y1=Math.max(y,y1);
      if(x>0)add(j-1);
      if(x<w-1)add(j+1);
      if(j>=w)add(j-w);
      if(j<mask.length-w)add(j+w);
    }
    const score=next*(1-.65*Math.abs((x1+x0)/w-1));
    if(!best||best.score<score)best={x:x0,y:y0,width:x1-x0+1,height:y1-y0+1,count:next,id,score};
  }
  if(!best||best.count<Math.max(16,.002*w*h)||best.height<8||best.width<5)throw Error(emptyMessage);
  for(let i=0;i<mask.length;i++)mask[i]=+(labels[i]===best.id);
  return best;
}

function silhouette(img,seg){
  const {width:w,height:h,data}=img;
  // A supplied cut-out is better evidence than a person detector trained
  // mostly on people and prone to losing an illustrated character's legs.
  let transparent=0;
  for(let i=3;i<data.length;i+=4)if(data[i]<64)transparent++;
  if(transparent<=w*h*.045&&seg&&seg.data?.length===seg.width*seg.height&&seg.width>0&&seg.height>0){
    const mask=new Uint8Array(w*h);
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      const i=x+y*w, p=seg.data[Math.floor(x*seg.width/w)+Math.floor(y*seg.height/h)*seg.width];
      mask[i]=+(p>=126&&data[4*i+3]>=90);
    }
    try{return {mask,method:'mediapipe',box:component(mask,w,h)}}catch{/* Head-only or missed foreground; fallback below. */}
  }
  const {mask,method}=edgeMask(img);
  return {mask,method,box:component(mask,w,h)};
}

// Locate a local narrowing between the head and the shoulders. This is
// only a silhouette estimate, not a detected joint or a face classifier.
function profile(mask,w,box){
  const {x,y,width,height:H}=box;
  const rows=[];
  for(let j=0;j<H;j++){
    let first=w,last=0,count=0;
    for(let i=x;i<x+width;i++)if(mask[(j+y)*w+i]){
      first=Math.min(first,i);last=i;count++;
    }
    rows.push({mid:(first+last)/2,width:last-first+1,count});
  }
  function sample(key,from,to){
    const selected=rows.slice(clamp(Math.floor(H*from),0,H-1),clamp(Math.ceil(H*to),1,H));
    return median(selected.map(r=>r[key]))||0;
  }
  let score=.24,neck=0;
  for(let i=Math.ceil(H*.09);i<H*.58;i++){
    const t=i/H;
    const before=sample('width',t*.35,t*.75);
    const after=sample('width',t+.04,t+.13);
    const min=sample('width',t-.01,t+.01);
    const s=(1-min/Math.max(1,Math.min(before,after)))*(1-.55*t);
    if(s>score&&before/H>.065&&after>min*1.2){score=s;neck=t}
  }
  let split=0;
  for(let j=Math.floor(H*.86);j<H;j++){
    const mid=Math.floor(rows[j].mid);
    if(rows[j].width>width*.21&&!mask[mid+(y+j)*w])split++;
  }
  return {sample,neck,feet:split>=H*.045};

}

function colorSampler({data,width:w,height:h},mask) {
  // Find a densely populated colour bin, then average only its contributors.
  // Unlike a mean over the entire band, dark outlines won't turn skin grey.
  return (cx,cy,rx,ry,filter=()=>true)=>{
    const bins=new Map();
    let winner=null;
    for(let y=Math.max(0,Math.floor(cy-ry));y<Math.min(h,Math.ceil(cy+ry));y++){
      for(let x=Math.max(0,Math.floor(cx-rx));x<Math.min(w,Math.ceil(cx+rx));x++){
        const i=w*y+x;
        if(!mask[i])continue;
        const r=data[4*i],g=data[4*i+1],b=data[4*i+2];
        if(!filter([r,g,b]))continue;
        const key=((r>>4)<<8)|((g>>4)<<4)|(b>>4);
        let bin=bins.get(key);
        if(!bin){bin=[0,0,0,0];bins.set(key,bin)}
        bin[0]+=r;bin[1]+=g;bin[2]+=b;bin[3]++;
        if(!winner||winner[3]<bin[3])winner=bin;
      }
    }
    return winner?.slice(0,3).map(v=>v/winner[3]);
  };
}

export function analyzeImage(image,options={}){
  const {width:w,height:h,data}=image??{};
  if(!Number.isInteger(w)||!Number.isInteger(h)||Math.min(w,h)<8||w*h>4_194_304||
    data?.length!==4*w*h||data.BYTES_PER_ELEMENT!==1)throw Error('请提供有效的 RGBA 图像，分析图不超过 419 万像素。');
  const vision=options.vision??{};
  const rawPose=vision.pose?.landmarks??[], rawFace=vision.face?.landmarks??[];
  let pose=rawPose,face=rawFace;
  const point=(points,i)=>visible(points[i])?{x:points[i].x*w,y:points[i].y*h}:null;
  const p=i=>point(pose,i), f=i=>point(face,i);
  const pair=(a,b)=>a&&b?distance(a,b):0;
  const {mask,method,box}=silhouette(image,vision.segmentation);
  const {x,y,width:W,height:H}=box;
  const {sample,neck,feet}=profile(mask,w,box);
  const read=colorSampler(image,mask);
  const warnings=[],inferred=['背面、被遮挡部位及身体深度','衣服内侧与关节蒙皮','中性口腔与眼球结构'];
  const markedFeet=feet&&(method==='alpha'||method==='border');
  // Some poses of a T-shaped cartoon put both detected "feet" in its hands.
  // Reject the whole inconsistent chain rather than use its high self-score.
  const lowerExtent=Math.max(-1,...rawPose.filter(visible).map(p=>(p.y*h-y)/H));
  if(markedFeet&&p(27)&&p(28)&&lowerExtent<.76){
    pose=[];
    warnings.push('检测到的骨架没有覆盖完整下肢；舍弃不一致的姿态点，改用剪影比例。');
  }
  if(markedFeet&&f(468)&&f(473)&&Math.abs(f(468).y-f(473).y)>.44*distance(f(468),f(473))){
    face=[];
    warnings.push('五官方向与直立轮廓不一致，未套用不可靠的面部点。');
  }
  const hasFace=!!(f(10)&&f(152)&&f(234)&&f(454));
  const hasTorso=!!(p(11)&&p(12)&&p(23)&&p(24));
  const hasLegs=!!((p(23)&&p(25)&&p(27))||(p(24)&&p(26)&&p(28)));
  const faceWidth=pair(f(234),f(454)),faceHeight=pair(f(10),f(152));
  const faceRatio=hasFace&&markedFeet&&f(152).y-y<faceHeight*1.9?
    (f(152).y-y)/H:faceHeight*1.24/H;
  const clipped=box.y+H>h-2;
  let framing=valid(options.framing,['portrait','partial','full']);
  if(framing==='auto'){
    if(feet&&!clipped&&(method==='alpha'||method==='border'))framing='full';
    else if(hasFace&&faceRatio>.43&&!hasLegs)framing='portrait';
    else if(hasLegs&&hasTorso)framing='full';
    else if(clipped||hasTorso&&!hasLegs||W/H>.88||faceRatio>.31)framing=W/H>.87||neck>.45?'portrait':'partial';
    else framing='full';
  }
  const isFull=framing==='full';
  const shoulderY=p(11)&&p(12)?((p(11).y+p(12).y)*.5-y)/H:0;
  const silhouetteWidth=sample('width',.045,.112)/H;
  const estimatedHead=(faceRatio&&neck&&Math.abs(faceRatio-neck)<.17?.45*faceRatio+.55*neck:faceRatio)||neck||(shoulderY>0?shoulderY*.78:silhouetteWidth*1.17);
  let style=valid(options.style,['real','cartoon','chibi']);
  if(style==='auto'){
    style=isFull&&estimatedHead>.289?'chibi':isFull&&estimatedHead>.188?'cartoon':hasFace||hasTorso?'real':'cartoon';
    if(!isFull)warnings.push('非全身图难以判断头身比，请复核风格。');
  }
  const base=styleBasis[style];
  const bounds={real:[.112,.188],cartoon:[.156,.295],chibi:[.252,.44]}[style];
  const headHeight=isFull?clamp(estimatedHead*.84+base.headHeight*.16,...bounds):base.headHeight;
  const headBand=clamp(isFull?headHeight:faceRatio||neck||(.8*W/H),.105,.98);
  const faceCX=hasFace?(f(234).x+f(454).x)/2:p(0)?.x??sample('mid',.22*headBand,.72*headBand);
  const headTop=hasFace?f(10).y-.21*faceHeight:y;
  const headPixels=hasFace?faceHeight*1.24:headBand*H;
  const headSpan=faceWidth||sample('width',.25*headBand,.66*headBand);
  const headWidth=headHeight*clamp(headSpan/Math.max(1,headPixels),.65,1.07);
  const eyeSpacing=hasFace?pair(f(468),f(473))/Math.max(1,faceWidth):0;
  const features={};
  // Fiducial widths are soft constraints for the G4 cage, not identity
  // coefficients. Skip non-frontal fits and non-neutral mouth observations.
  const frontal=hasFace&&faceWidth>=24&&f(1)&&Math.abs(f(1).x-faceCX)<faceWidth*.156;
  const bs=vision.face?.blendshapes??{};
  const expressive=['mouthSmileLeft','mouthSmileRight','mouthPucker','mouthFunnel','jawOpen','mouthFrownLeft','mouthFrownRight',
    'mouthStretchLeft','mouthStretchRight'].some(key=>(bs[key]??0)>.24);
  if(frontal){
    const width=(left,right,min,max)=>{const value=pair(f(left),f(right))/faceWidth;return value>0?round(clamp(value,min,max)):undefined};
    const nose=width(98,327,.12,.28),jaw=width(172,397,.63,.98),mouth=width(61,291,.236,.45);
    if(nose)features.noseWidth=nose;
    if(jaw&&!(bs.jawOpen>.25))features.jawWidth=jaw;
    if(mouth&&!expressive)features.mouthWidth=mouth;
  }
  if(!features.mouthWidth)inferred.push('中性嘴宽（侧脸、表情或证据不足时不照搬原图）');
  if(!features.noseWidth||!features.jawWidth)inferred.push('部分鼻翼和下颌宽度');
  if(!eyeSpacing)inferred.push('瞳距和虹膜颜色');
  if(!hasFace)warnings.push('未检测到完整面部关键点，五官按轮廓估算，不是本人面部复刻。');
  if(!hasTorso)warnings.push('未检测到可靠的躯干关键点，按可见剪影和风格估算。');
  if(method==='crop'||method==='border'&&box.count>w*h*.81){
    warnings.push('背景复杂，无法可靠分离主体。请裁成单人图或使用透明背景。');
  }
  if(!isFull||!hasLegs)inferred.push('腿长和下肢姿态');
  if(!isFull)inferred.push('骨盆、裤装、鞋子及未拍到的身体比例');
  function chain(start){
    const a=p(start),b=p(start+2),c=p(start+4);
    return a&&b&&c?distance(a,b)+distance(b,c):0;
  }
  const legs=Math.max(chain(23),chain(24));
  const arms=Math.max(chain(11),chain(12));
  const spine=Math.max(pair(p(11),p(23)),pair(p(12),p(24)));
  // Arc lengths, rather than ankle/shoulder vertical offsets, remain useful
  // when a knee is bent. Depth and a covered limb remain underdetermined.
  const bodySpan=legs&&spine?(legs*1.08+spine*1.16)/(1-headHeight):H;
  const hipY=hasTorso?((p(23).y+p(24).y)*.5-y)/H:0;
  const rowHip=sample('width',1-base.legLength-.035,1-base.legLength+.056)/H;
  const legEstimate=legs?legs*1.08/bodySpan:hipY?1-hipY:base.legLength+.25*(base.headHeight-headHeight);
  const legLength=isFull?clamp(legEstimate,.27,Math.min(.57,.76-headHeight)):base.legLength;
  const torsoLength=1-headHeight-legLength;
  const armSpan=sample('width',headBand+.041,headBand+.082)/H;
  const underarm=sample('width',headBand+.128,headBand+.202)/H;
  const tPose=markedFeet&&armSpan>.62&&armSpan>underarm*1.8;
  const shoulderEstimate=hasTorso?pair(p(11),p(12))*1.19/bodySpan:tPose?underarm*1.05:sample('width',headBand+.045,headBand+.135)/H;
  const shoulderWidth=isFull?clamp(.75*shoulderEstimate+.25*base.shoulderWidth,.165,.38):base.shoulderWidth;
  const hipEstimate=hasTorso?pair(p(23),p(24))*1.42/bodySpan:rowHip;
  const hipWidth=isFull?clamp(.68*hipEstimate+.32*base.hipWidth,.13,.34):base.hipWidth;
  const armLength=clamp(isFull&&arms?arms/bodySpan:tPose?(armSpan-shoulderWidth)*.37:(1-headHeight)*.377,.208,.44);
  if(!arms||!isFull)inferred.push('手臂长度与手指');
  const skinY=hasFace?f(152).y-faceHeight*.35:headTop+headPixels*.615;
  const skin=read(faceCX,skinY,headSpan*.25,headPixels*.122,c=>luminance(c)>33&&luminance(c)<248);
  const crown=read(faceCX,headTop+headPixels*.04,headSpan*.32,headPixels*.093)||
    read(faceCX,headTop+headPixels*.16,headSpan*.32,headPixels*.093);
  const temple=read(faceCX-headSpan*.389,headTop+headPixels*.333,headSpan*.093,headPixels*.127);
  const contrast=(a,b)=>a&&b?Math.hypot(...a.map((v,i)=>v-b[i])):0;
  const sideHair=temple&&contrast(temple,skin)>50&&luminance(temple)<luminance(skin)*.74;
  const raisedCrown=hasFace&&markedFeet&&f(10).y-y>faceHeight*.51&&crown&&skin&&
    luminance(crown)<.56*luminance(skin)&&contrast(crown,skin)>96;
  const hasHat=!!(raisedCrown||(sideHair&&contrast(crown,temple)>115&&contrast(crown,skin)>85&&
    headTop-y>headPixels*.035&&headTop-y<headPixels*.45));
  const hair=sideHair&&(!crown||hasHat||luminance(temple)<luminance(crown))?temple:crown;
  const bodyCX=hasTorso?(p(11).x+p(12).x)/2:sample('mid',headBand+.05,headBand+.13);
  const waist=hipY||1-legLength;
  const shoulderTrust=hasTorso&&shoulderY>=headBand-.025&&waist>shoulderY+.1;
  const teeY=shoulderTrust?shoulderY+.41*(waist-shoulderY):isFull?headBand+.395*torsoLength:headBand+.56*(1-headBand);
  const shirt=teeY-headBand>.02||hasTorso?read(bodyCX,y+H*teeY,Math.min(W*.26,H*.069),H*.042):null;
  const pants=isFull?read(shoulderTrust?(p(23).x+p(24).x)/2:sample('mid',waist,waist+.085),
    y+H*((shoulderTrust?waist:1-legLength)+.08),Math.min(W*.345,H*.092),H*.049):null;
  const shoes=isFull?read(x+W*.5,y+H*.972,W*.5,H*.025):null;
  const iris=eyeSpacing?read(f(468).x,f(468).y,faceWidth*.027,faceWidth*.023,c=>luminance(c)<152):null;
  const colors={skin,hair,shirt,pants,shoes,eyes:iris,hat:crown};
  const palette={skin:'#c98e6b',hair:'#352632',shirt:'#347fa4',pants:'#354159',shoes:'#272d37',eyes:'#423435',hat:'#263041'};
  for(const [key,value] of Object.entries(colors))if(value)palette[key]=hex(value);
  inferred.push('衣物类别、帽子与发长（按色块估计）');
  const props={headHeight,headWidth,shoulderWidth,hipWidth,torsoLength,legLength,armLength,eyeSpacing:eyeSpacing?clamp(eyeSpacing*.8+.07,.30,.425):({real:.38,cartoon:.358,chibi:.341})[style]};
  const observations={mask:method,posePoints:pose.filter(visible).length,facePoints:face.filter(visible).length,
    rawPosePoints:rawPose.filter(visible).length,rawFacePoints:rawFace.filter(visible).length,
    sampledColors:Object.keys(colors).filter(key=>colors[key]),visibleArea:round(box.count/(w*h))};
  const confidence=round(clamp(.16+({mediapipe:.26,alpha:.24,border:.13,crop:0})[method]+
    (hasFace?.16:0)+(hasTorso?.17:0)+(hasLegs?.12:0)+(neck?.05:0),.1,.92));
  // V2.1 reads the same decoded frame synchronously. Pass only the filtered
  // point accessor, never rejected face landmarks or an extra stored bitmap.
  options.onIdentityInput?.({image,mask,box,headTop,headPixels,headSpan,faceCX,bodyCX,
    frontal:!!frontal,p,f,bs,expressive,neck,read,method,style,framing,palette,props});
  options.onMask?.({width:w,height:h,data:mask});
  return {style,framing,palette,proportions:Object.fromEntries(Object.entries(props).map(([k,v])=>[k,round(v)])),
    features:{...features,hasHat,hairLength:sideHair?.34:.19},warnings,inferred,observations,confidence,
    subject:{x:round(x/w),y:round(y/h),width:round(W/w),height:round(H/h)}};
}

async function fileType(file){
  if(!file?.size||file.size>20*1024*1024)throw Error('请选择小于 20 MiB 的 JPG、PNG 或 WebP 图片。');
  const bytes=new Uint8Array(await file.slice(0,32).arrayBuffer());
  if(bytes[0]===255&&bytes[1]===216&&bytes[2]===255)return 'jpeg';
  if([137,80,78,71,13,10,26,10].every((v,i)=>bytes[i]===v))return 'png';
  if(String.fromCharCode(...bytes.slice(0,4))==='RIFF'&&String.fromCharCode(...bytes.slice(8,12))==='WEBP')return 'webp';
  throw Error('只支持真实 JPG、PNG 或 WebP 文件。');
}

/** Process one local File. onProgress(string), onMask({width,height,data})
 * are ephemeral callbacks only. No bitmap or data URL is returned. */
export async function analyzeImageFile(file,options={}){
  const {signal,onProgress}=options;
  signal?.throwIfAborted();
  const format=await fileType(file);
  signal?.throwIfAborted();
  onProgress?.('在设备上解码图片');
  let image,canvas,engine;
  try{
    try{image=await createImageBitmap(file,{imageOrientation:'from-image'})}
    catch{throw Error('图片无法解码。请改用标准 JPG、PNG 或 WebP。')}
    signal?.throwIfAborted();
    const {width,height}=image;
    if(Math.min(width,height)<16||width*height>50_000_000)throw Error('请使用短边至少 16 像素、不超过 5000 万像素的图片。');
    const scale=Math.min(1,768/Math.max(width,height));
    canvas=document.createElement('canvas');
    canvas.width=Math.max(1,Math.round(width*scale));
    canvas.height=Math.max(1,Math.round(height*scale));
    const ctx=canvas.getContext('2d',{willReadFrequently:true});
    if(!ctx)throw Error('无法启动本地图片处理，请关闭其他大型页面后重试。');
    ctx.drawImage(image,0,0,canvas.width,canvas.height);
    image.close(); image=null;
    const pixels=ctx.getImageData(0,0,canvas.width,canvas.height);
    let vision=null,failed=false;
    if(options.vision!==false){
      try{
        // A supplied cut-out already defines the foreground. Never request
        // float segmentation output in this case: the pinned WASM task can
        // abort while copying its F32 frame, before landmarks are returned.
        let clear=0;
        for(let i=3;i<pixels.data.length;i+=4)if(pixels.data[i]<64)clear++;
        const segmentation=clear<=pixels.width*pixels.height*.045;
        engine=await createVision({parts:['body','face'],segmentation,threshold:.45,signal,
          onProgress:e=>onProgress?.(e.message)});
        onProgress?.('本地识别人体、面部和前景');
        vision=await engine.detect(canvas,0);
        // A full-body frame often makes face detection too small. Retry the
        // SAME still around the pose nose; do not reuse cropped pose/mask.
        const points=vision.pose?.landmarks, nose=points?.[0];
        if(!vision.face&&visible(nose)&&visible(points[11])&&visible(points[12])){
          const w=canvas.width,h=canvas.height;
          const span=Math.hypot((points[11].x-points[12].x)*w,(points[11].y-points[12].y)*h);
          const side=Math.min(w,h,Math.ceil(Math.max(72,span*1.26)));
          if(side<Math.max(w,h)*.68){
            const x=clamp(Math.round(nose.x*w-side/2),0,w-side);
            const y=clamp(Math.round(nose.y*h-side*.55),0,h-side);
            onProgress?.('按头部区域复核小尺寸面部');
            let crop;
            try{
              crop=await createImageBitmap(canvas,x,y,side,side);
              const close=await engine.detect(crop,1,{faceOnly:true});
              if(close.face){
                for(const pt of close.face.landmarks){
                  pt.x=(x+pt.x*side)/w;pt.y=(y+pt.y*side)/h;pt.z*=side/w;
                }
                vision.face=close.face;
              }
            }catch(error){
              if(signal?.aborted||error?.name==='AbortError')throw error;
            }finally{crop?.close()}
          }
        }
      }catch(error){
        if(error?.name==='AbortError'||signal?.aborted)throw error;
        failed=true;
      }finally{engine?.close()}
    }
    signal?.throwIfAborted();
    onProgress?.('拟合中性比例与分区配色');
    const result=analyzeImage(pixels,{...options,vision});
    result.observations.source={width,height,format};
    result.observations.engine=vision?'mediapipe-cpu':failed?'unavailable':'disabled';
    if(failed)result.warnings.unshift('本地识别引擎不可用，已降级为轮廓与色块估算。');
    return result;
  }finally{
    image?.close();
    if(canvas)canvas.width=canvas.height=1;
  }
}
