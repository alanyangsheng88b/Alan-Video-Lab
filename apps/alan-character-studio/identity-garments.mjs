// Bounded local garment evidence. Color classes are local comparisons, not
// semantic AI labels. Shoulder, sleeve, cuff and neck lanes must agree before
// constructing a specific garment. No source pixels or face/pose points held.
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const quant=(a,p=.5)=>a.length?a.sort((l,r)=>l-r)[Math.floor((a.length-1)*p)]:null;
const range=(n,f)=>Array.from({length:n},(_,i)=>f(i));
const luma=c=>.2126*c[0]+.7152*c[1]+.0722*c[2];
const dist=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]));
const chroma=(a,b)=>Math.hypot((a[0]-a[1])-(b[0]-b[1]),(a[2]-a[1])-(b[2]-b[1]));
const rgb=h=>/^#[0-9a-f]{6}$/i.test(h??'')?[1,3,5].map(k=>parseInt(h.slice(k,k+2),16)):null;
const hex=c=>c?'#'+c.map(x=>Math.round(x).toString(16).padStart(2,'0')).join(''):null;
const rounded=n=>Math.round(n*1000)/1000;
const enough=(items,min=4)=>items.filter(Boolean).length>=min;
const label=(category,reason,confidence,status='observed')=>({status,category,reason,confidence});
export function unknownClothingEvidence(reason='framing-hides-garments',status='unavailable'){
 const unknown=()=>label('unknown',reason,0,status);
 return {top:unknown(),bottom:unknown(),bag:unknown(),palette:{}};
}
const useColor=(c,baseline)=>c&&baseline&&chroma(c,baseline)<36&&Math.abs(luma(c)-luma(baseline))<51;
function mode(colors,baseline){
 const list=colors.filter(Boolean);
 if(!list.length)return null;
 // Short palette at a bounded number of pixels, tolerant of a modest fold
 // shadow. No adaptive balance borrowed from face or background pixels.
 let best=null,score=-1;
 for(const c of list){
  const n=list.filter(x=>dist(x,c)<32);
  const s=n.length+(baseline&&useColor(c,baseline)?.7:0);
  if(s>score){best=n;score=s;}
 }
 return best&&[0,1,2].map(k=>quant(best.map(c=>c[k])));
}

export function measureIdentityGarments(ctx,b,layout){
 const {box,framing,method,palette,pixel,extent}=ctx;
 const {cx,top,hip,width,previous,bag,legacyBare,legacyHem,frontal}=layout;
 const fallback={...previous,top:'shirt',bottom:'trousers',bag:false,sleeveLength:.4};
 if(framing!=='full'||method==='crop'||!b||!Number.isFinite(cx)||hip-top<.075*box.height||width<15||
  (method==='border'&&box.count/(ctx.w*ctx.h)>.79))return {clothing:fallback,clothingEvidence:unknownClothingEvidence()};
 if(!frontal)return {clothing:fallback,clothingEvidence:unknownClothingEvidence('front-not-confirmed','uncertain')};
 const torso=hip-top,bottom=box.y+box.height-1,down=bottom-hip;
 const y=t=>top+torso*t,at=(u,t)=>pixel(cx+width*u,y(t));
 const skin=c=>c&&b.skinMatch(c);
 const solid=c=>c&&!skin(c)&&luma(c)>12;
 const oldTop=rgb(palette.shirt),oldPants=rgb(palette.pants);
 const row=t=>extent(y(t));
 const coreSamples=range(6,j=>range(13,k=>at((k-6)*.026,.31+j*.075))).flat().filter(solid)
  .filter(c=>!bag||chroma(c,rgb(bag.color))>24||dist(c,rgb(bag.color))>90);
 const torsoColor=mode(coreSamples,oldTop);
 // Confidence describes amount/consistency of visible material, not a
 // calibrated prediction. A dull cast does not disguise unsupported labels.
 const viewOK=coreSamples.length>=20&&!!torsoColor;
 const garmentEstimate=viewOK?torsoColor:oldTop;
 if(!viewOK)return {clothing:fallback,clothingEvidence:unknownClothingEvidence('insufficient-visible-fabric','uncertain')};
 const sleeve=(sign)=>{
  const bands=range(24,i=>{
   const t=.17+.046*i,r=row(t);
   if(!r)return null;
   const side=sign<0?cx-r.l:r.r-cx,inner=side*.76,outer=side*.955;
   if(side<width*.32||side>width*.74)return null;
   const values=range(5,j=>pixel(cx+sign*(inner+(outer-inner)*j*.25),y(t))).filter(Boolean);
   if(values.length<3)return null;
   return {t,values,c:mode(values.filter(solid)),skin:values.filter(skin).length/values.length};
  }).filter(Boolean);
  const material=bands.filter(v=>v.t<.76&&v.c&&v.skin<.35);
  const exposed=bands.findIndex((v,i)=>v.skin>=.60&&(bands[i+1]?.skin??0)>=.62&&
   bands.slice(0,i).filter(q=>q.c&&q.skin<.4).length>=2&&v.t>=.19);
  if(exposed>=0){
   const t=bands[exposed].t,c=bands.filter(v=>v.t<t-.035&&v.t>.16&&v.c&&v.skin<.38);
   const hem=bands.filter(v=>v.t<t+.026&&v.t>=t-.11&&v.c&&v.skin<.63);
   const colour=mode(c.flatMap(v=>v.values.filter(solid)),garmentEstimate);
   const cuff=mode(hem.flatMap(v=>v.values.filter(solid)),colour);
   return {length:clamp((t-.14)/.96,.17,1),color:colour,cuff,observed:true,through:t};
  }
  const long=bands.filter(v=>v.t>.65&&v.t<.99&&v.c&&v.skin<.27).length>=4;
  return {length:long?.88:undefined,color:mode(material.flatMap(v=>v.values.filter(solid))),observed:false,through:long?.85:0};
 };
 const left=sleeve(1),right=sleeve(-1);
 const cuffs=[left,right];
 const visibleLong=cuffs.every(s=>(s.length??0)>.62);
 const visibleShort=cuffs.every(s=>s.observed&&(s.length??1)<.56);
 const uncertainPair=Math.abs((left.length??.5)-(right.length??.5))>.31;
 const distinctSleeves=left.color&&right.color&&dist(left.color,right.color)>34;
 const hoodParts=range(23,k=>{
  const t=-.29+.027*k;
  return {t,left:range(7,j=>at(.087+j*.028,t)),right:range(7,j=>at(-.087-j*.028,t)),
   center:range(5,j=>at((j-2)*.038,t))};
 });
 const trim=c=>solid(c)&&dist(c,garmentEstimate)>33&&!useColor(c,garmentEstimate);
 // Search for a shared small band around the neck rather than picking the
 // most common saturated pixel, which may belong to one large sleeve.
 const chromaSeeds=[];
 for(const c of hoodParts.flatMap(q=>[...q.left,...q.right]).filter(trim)){
  if(!chromaSeeds.some(v=>dist(v,c)<22))chromaSeeds.push(c);
 }
 let hoodColor=null,hoodRing=false,splitHood=false,best=-1;
 for(const seed of chromaSeeds){
  const matching=c=>solid(c)&&dist(c,seed)<51&&!useColor(c,garmentEstimate);
  const leftRows=hoodParts.filter(b=>enough(b.left.map(c=>matching(c)),3));
  const rightRows=hoodParts.filter(b=>enough(b.right.map(c=>matching(c)),3));
  const joined=hoodParts.filter(b=>enough(b.left.map(c=>matching(c)),3)&&enough(b.right.map(c=>matching(c)),3));
  if(joined.length<2)continue;
  const t0=joined[0].t,t1=joined.at(-1).t;
  const neckCenter=hoodParts.some(b=>b.t>=t0-.13&&b.t<=t1&&b.center.filter(skin).length>=2);
  const neckBelow=hoodParts.filter(b=>b.t>=t0+.052&&b.t<=t1+.15&&enough(b.center.map(c=>matching(c)),2));
  const score=joined.length*2+Math.min(leftRows.length,rightRows.length)+neckBelow.length*1.2+(neckCenter?3:0);
  if(score<=best)continue;
  best=score;
  hoodColor=mode(joined.flatMap(q=>[...q.left,...q.right]).filter(matching),seed);
  hoodRing=leftRows.length>=3&&rightRows.length>=3&&neckCenter&&neckBelow.length>=2;
  splitHood=joined.length>=3&&neckCenter&&neckBelow.length>=1;
 }
 const cord=sign=>{
  for(const start of [.17,.21,.25,.28]){
   let variants=0, hits=0;
   for(let j=0;j<20;j++){
    const t=.15+j*.020,u=sign*(start-.03*t);
    const central=[-.015,0,.015].some(d=>{
     const c=at(u+d,t);
     return c&&luma(c)>164&&dist(c,garmentEstimate)>71;
    });
    if(central)hits++;
    for(const d of [-.049,.049]){
     const c=at(u+d,t);
     if(c&&luma(c)>164&&dist(c,garmentEstimate)>71)variants++;
    }
   }
   if(hits>=9&&variants<hits*1.15)return true;
  }
  return false;
 };
 const ties=(hoodRing||splitHood)&&cord(-1)&&cord(1);
 let topEvidence=label('unknown','cuff-or-neck-unclear',.39,'uncertain'),topKind=visibleLong?'longSleeve':'shirt';
 if(visibleLong&&!uncertainPair&&(hoodRing&&(distinctSleeves||ties)||splitHood&&ties)){
  topEvidence=label('hoodie',ties?'cuffs-collar-and-two-cords':'long-cuffs-and-folded-contrast-collar',ties?.88:.77);
  topKind='hoodie';
 }else if(visibleShort&&!uncertainPair){
  topEvidence=label('shirt','paired-cuff-to-skin',.86);
  topKind='shirt';
 }else if(visibleLong&&cuffs.every(v=>v.observed)&&!uncertainPair&&!hoodRing&&!splitHood){
  topEvidence=label('longSleeve','paired-long-cuffs-no-hood-proof',.77);
  topKind='longSleeve';
 }
 // Pants/color bands: corroborate two vertical legs or a visibly shorter
 // garment; do not infer fabric type from blue alone.
 const shin=range(9,i=>range(9,j=>pixel(cx+width*((j-4)/4)*.35,hip+down*(.43+i*.043)))).flat().filter(Boolean);
 const skinRatio=shin.length?shin.filter(skin).length/shin.length:0;
 const lowColor=mode(shin.filter(solid),oldPants)??oldPants;
 const lower=lowColor&&dist(lowColor,garmentEstimate)>23;
 const legRows=range(10,j=>{
  const t=.35+j*.045,yy=hip+down*t;
  const r=extent(yy,(c,x)=>x>cx-width*.48&&x<cx+width*.48&&solid(c)&&
    lowColor&&useColor(c,lowColor)&&!useColor(c,garmentEstimate));
  const mid=pixel(cx,yy);
  return r&&r.width>.24*width&&(!mid||skin(mid)||!useColor(mid,lowColor));
 }).filter(Boolean).length;
 const trouser=shin.length>=27&&skinRatio<.17&&legRows>=3&&(lower||legRows>=6);
 const sockLine=range(11,i=>extent(hip+down*(-.07+i*.037),(c,x)=>Math.abs(cx-x)<width*.45&&solid(c)));
 const hasShortHem=sockLine.filter(r=>r&&r.width>width*.31).length>=3;
 const bare=shin.length>=18&&skinRatio>.34&&hasShortHem||
   legacyBare&&skinRatio>.25&&(hasShortHem||(legacyHem?.width??0)>.24*width);
 let bottomKind=previous.bottom, bottomEvidence=label('unknown','lower-body-fabric-unclear',.31,'uncertain');
 if(bare){
  bottomKind=previous.bottom==='skirt'?'skirt':'shorts';
  bottomEvidence=label(bottomKind,'exposed-shins-with-visible-hem',.78);
 }else if(trouser){
  bottomKind=previous.bottom==='jeans'?'jeans':'trousers';
  bottomEvidence=label('long-pants','vertically-connected-two-leg-fabric',.78);
 }else bottomKind='trousers';
 const chestShape=distinctSleeves&&topEvidence.status==='observed'?range(5,j=>{
  const t=.2+j*.15;
  const widths=[];
  for(const offset of [-.036,0,.036]){
   const v=t+offset,R=row(v);
   if(!R||Math.abs(R.x-cx)>R.width*.15)continue;
   const a=extent(y(v),(c,x)=>Math.abs(x-cx)<width*.49&&useColor(c,garmentEstimate));
   const flank=[1,-1].map(sign=>pixel(cx+sign*Math.min(width*.455,R.width*.403),y(v)));
   if(!a||a.width<.26*width||a.width>.84*width||Math.abs(a.x-cx)>width*.17||
    flank.some(c=>!c||useColor(c,garmentEstimate)))continue;
   widths.push(a.width);
  }
  const w=quant(widths);
  return widths.length>=2?{width:w,y:y(t),t}:null;
 }):[];
 const breadths=chestShape.filter(Boolean);
 const base=quant(breadths.map(r=>r.width));
 const torsoWidthProfile=breadths.length>=3?chestShape.map(r=>r?rounded(clamp(r.width/base,.82,1.23)):null):null;
 const shirtObservation=breadths.length>=3?breadths.sort((a,b)=>Math.abs(.49-a.t)-Math.abs(.49-b.t))[0]:null;
 const garmentColors=Object.fromEntries(Object.entries({
  torso:torsoColor,
  sleeveLeft:topEvidence.status==='observed'||left.observed?left.color:null,
  sleeveRight:topEvidence.status==='observed'||right.observed?right.color:null,
  hood:topKind==='hoodie'?hoodColor:null,
  cuffLeft:left.observed?left.cuff:null,cuffRight:right.observed?right.cuff:null,
  waistband:mode(range(15,i=>at((i-7)*.022,.94)).filter(c=>solid(c)&&useColor(c,garmentEstimate))),
 }).filter(([,v])=>v).map(([k,v])=>[k,hex(v)]));
 const risks=uncertainPair?['sleeve-asymmetry-or-occlusion']:[];
 return {
  clothing:{
   ...previous,top:topKind,bottom:bottomKind,
   // A guessed category already uses the safe category defaults; only expose
   // physically measured sleeves where an actual fabric-to-skin boundary exists.
   sleeveLength:visibleShort?clamp(quant(cuffs.map(s=>s.length)),.17,.54):
    visibleLong?clamp(quant(cuffs.map(s=>s.length)),.68,1):.4,
   ...(cuffs.some(s=>s.observed)?{sleeveBySide:Object.fromEntries([
     ['left',left],['right',right]].filter(([,v])=>v.observed).map(([side,v])=>[side,rounded(v.length)]))}:{}),
   ...(torsoWidthProfile?{torsoWidthProfile}:{}),
   garmentColors,colorBlocks:[garmentColors.sleeveLeft??hex(garmentEstimate),
    garmentColors.sleeveRight??hex(garmentEstimate),garmentColors.hood??hex(garmentEstimate)],
  },
  clothingEvidence:{
   top:topEvidence,
   bottom:bottomEvidence,
   bag:bag?label('crossbody','diagonal-strap-and-pouch',.81):label('unknown','no-reliable-crossbody-pattern',.18,'uncertain'),
   palette:{...garmentColors,...(trouser&&lowColor?{pants:hex(lowColor)}:{}),...(bag?{bag:bag.color}:{})},
   ...(risks.length?{risks}:{})
  },
  shirtObservation
 };
}
