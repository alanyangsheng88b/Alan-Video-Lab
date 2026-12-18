/**
 * Local V2.1 visual measurements. No recognition, identity matching or remote
 * inference. Pixel buffers, points and segmentation exist only inside fit().
 * Normalization: y=0 crown .. 1 chin, x distances in frontal face widths.
 */
import {analyzeImage,analyzeImageFile} from './image-avatar-analysis.mjs';
import {buildSourceAppearance} from './gaussian-appearance.mjs';
import {buildIdentityObservation} from './identity-observation.mjs';
import {measureIdentityGarments,unknownClothingEvidence} from './identity-garments.mjs';

const clamp=(v,lo=0,hi=1)=>Math.min(hi,Math.max(lo,v));
const quant=(list,f=.5,fallback=0)=>list.length?list.sort((a,b)=>a-b)[Math.floor((list.length-1)*f)]:fallback;
const round=v=>Math.round(v*1e4)/1e4;
const rounded=o=>Object.fromEntries(Object.entries(o).map(([k,v])=>[k,typeof v==='number'?round(v):v]));
const rgb=hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));
const hex=c=>'#'+c.map(v=>Math.round(v).toString(16).padStart(2,'0')).join('');
const lum=c=>.24*c[0]+.66*c[1]+.1*c[2];
const diff=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]);
const range=(n,fn)=>Array.from({length:n},(_,k)=>fn(k));
const separation=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);

function frame(input){
  const {image:{width:w,height:h,data},mask,box}=input;
  const pixel=(x,y)=>{
    x=Math.round(x);y=Math.round(y);
    const i=x+y*w;
    if(x<0||x>=w||y<0||y>=h||!mask[i])return null;
    return [data[4*i],data[4*i+1],data[4*i+2]];
  };
  function extent(y,predicate){
    let l=w,r=-1;
    for(let x=box.x;x<box.x+box.width;x++){
      const c=pixel(x,y);
      if(c&&(!predicate||predicate(c,x))){l=Math.min(l,x);r=x}
    }
    return r>=l?{x:(l+r)/2,width:r-l+1,l,r}:null;
  }
  return {...input,pixel,extent,w,h};
}

function headBounds(ctx){
  const {box,frontal,headPixels,faceCX,headTop,headSpan,framing,neck,extent,pixel,palette,style}=ctx;
  const skin=rgb(palette.skin);
  // Scale colour tolerance with local brightness; segment by relative
  // difference to sampled skin, not an ethnic or fixed skin-colour range.
  const skinMatch=c=>{
    const delta=c.map((n,k)=>n-skin[k]);
    const chroma=Math.hypot(delta[0]-delta[1],delta[1]-delta[2]);
    return (chroma<26&&Math.abs(lum(c)-lum(skin))<clamp(lum(skin)*.47,28,83))||diff(c,skin)<26;
  };
  const top=frontal?Math.max(box.y,headTop):box.y;
  const initial=Math.max(4,headPixels);
  const rows=range(13,j=>extent(top+initial*(.26+j*.028))).filter(Boolean);
  let height=initial,cx=frontal?faceCX:quant(rows.map(r=>r.x),.5,faceCX);
  const outer=quant(rows.map(r=>r.width),.6,headSpan);
  if(!frontal){
    // Look for a sustained narrowing of the skin region below the cheeks.
    // This also finds a chin when a hood or long hair hides the neck.
    let y0=-1;
    for(let j=0;j<72;j++){
      const y=top+initial*(.58+j*.01);
      const line=extent(y,(c,x)=>Math.abs(x-cx)<outer*.51&&skinMatch(c));
      if((line?.width??0)>outer*.38)y0=y;
      else if(y0>=0&&y-y0>initial*.068)break;
    }
    if(y0>top+.68*initial)height=y0-top+initial*.036;
    else if(neck>0&&neck*box.height>initial*.72&&neck*box.height<initial*1.21)height=neck*box.height;
  }
  height=clamp(height,4,box.height);
  const band=t=>extent(top+t*height,(c,x)=>Math.abs(x-cx)<outer*.56&&skinMatch(c));
  const cheeks=range(20,j=>band(.39+j*.019)).filter(r=>r&&r.width>.48*outer);
  const measured=!frontal&&cheeks.length>=5;
  if(measured)cx=quant(cheeks.map(r=>r.x));
  const width=Math.max(4,frontal?headSpan:measured?quant(cheeks.map(r=>r.width),.8):outer*.90);
  const sampleWidth=(t,fallback)=>{
    const values=range(7,j=>band(t+(j-3)*.009)?.width/width).filter(v=>v>.43&&v<1.15);
    return quant(values,.5,fallback);
  };
  let hairline=0;
  if(measured){
    const starts=[];
    for(let j=-7;j<=7;j++){
      const x=cx+width*j*.041;
      for(let k=0;k<28;k++){
        const c=pixel(x,top+height*(.025+k*.019));
        if(c&&skinMatch(c)){starts.push(.025+k*.019);break}
      }
    }
    hairline=quant(starts,.6);
  }
  return {top,cx,width,height,outer,skin,skinMatch,measured,hairline,
    templeWidth:clamp(sampleWidth(.40,.95),.77,1.04),
    jawWidth:clamp(sampleWidth(.84,style==='chibi'?.82:.74),.56,.99)};
}

// Paired isolated contrast components often survive on illustrations rejected
// by a human face detector. Reject disconnected noise and one-sided marks.
// Crop exclusions keep background, outer hair and eyebrows out of the pair.
function inkFeatures(ctx,b,contrast=.7){
  const {pixel,read}=ctx,{cx,width:W,height:H,top,skin}=b;
  if(!b.measured||W<23||H<26)return {};
  const nx=Math.min(256,Math.round(.89*W)),ny=Math.min(224,Math.round(.52*H));
  const X=i=>cx+W*(i/nx-.5)*.89,Y=j=>top+H*(.415+j/ny*.52);
  const occupied=new Uint8Array(nx*ny),queue=new Uint32Array(nx*ny);
  for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){
    const c=pixel(X(i),Y(j));
    if(c&&lum(c)<lum(skin)*contrast&&diff(c,skin)>46)occupied[i+j*nx]=1;
  }
  const marks=[];
  for(let i=0;i<occupied.length;i++){
    if(!occupied[i])continue;
    let n=0,l=nx,r=0,t=ny,d=0;
    function enqueue(k){if(occupied[k]){queue[n++]=k;occupied[k]=0}}
    enqueue(i);
    for(let k=0;k<n;k++){
      const p=queue[k],x=p%nx,y=Math.floor(p/nx);
      l=Math.min(x,l);r=Math.max(x,r);t=Math.min(y,t);d=Math.max(y,d);
      if(x>0)enqueue(p-1);
      if(x<nx-1)enqueue(p+1);
      if(y>0)enqueue(p-nx);
      if(y<ny-1)enqueue(p+nx);
    }
    if(n<3||l<1||r>=nx-1||t<1||d>=ny-1)continue;
    const w=X(r+1)-X(l),h=Y(d+1)-Y(t),x=X((l+r)/2),y=Y((t+d)/2);
    if(w<.045*W||w>.5*W||h>.285*H)continue;
    const sample=(a,z)=>{
      const slice=[];
      for(let k=0;k<n;k++){
        const u=(queue[k]%nx-l)/(r+1-l);
        if(u>=a&&u<=z)slice.push(Math.floor(queue[k]/nx));
      }
      return Y(quant(slice,.5,(t+d)/2));
    };
    const arch=sample(.37,.63)-(sample(0,.22)+sample(.78,1))*.5;
    marks.push({x,y,w,h,n,arch,dx:(x-cx)/W,dy:(y-top)/H});
  }
  const candidates=marks.filter(m=>Math.abs(m.dx)>.09&&Math.abs(m.dx)<.375&&
    m.w<.315*W&&m.h>m.w*.17&&m.dy<.755);
  let pair=null,best=0;
  for(const a of candidates)for(const z of candidates){
    if(a.dx>=0||z.dx<=0||Math.abs(a.dx+z.dx)>.091||Math.abs(a.dy-z.dy)>.086)continue;
    const similarity=Math.min(a.n,z.n)/Math.max(a.n,z.n);
    const score=similarity*Math.min(a.n,z.n);
    if(similarity>.33&&score>best){best=score;pair=[a,z]}
  }
  // A weak dark outline sometimes connects an eye to a lock of hair.
  // Re-threshold to separate those components before falling back to priors.
  if(!pair)return contrast>.54?inkFeatures(ctx,b,contrast-.09):{};
  const [a,z]=pair,eyeY=(a.dy+z.dy)/2;
  const iris=read(a.x,a.y,a.w*.36,a.h*.36,c=>lum(c)<lum(skin)*.72);
  const box=m=>({x:m.x-m.w*.5,y:m.y-m.h*.5,w:m.w,h:m.h});
  const features={eyeBoxes:[box(a),box(z)],eyeSpacing:z.dx-a.dx,eyeWidth:(a.w+z.w)/(2*W),
    eyeOpen:(a.h+z.h)/(a.w+z.w),eyeY,irisColor:iris&&hex(iris)};
  const mouth=marks.filter(m=>Math.abs(m.dx)<.091&&m.dy>eyeY+.07&&m.dy>.678&&m.w>.10*W)
    .sort((a,b)=>b.w-a.w)[0];
  if(mouth)Object.assign(features,{mouthBox:box(mouth),lipWidth:mouth.w/W,lowerLip:1-mouth.dy,
    mouthOpen:clamp((mouth.h-Math.abs(mouth.arch)-.085*mouth.w)/H,0,.18),
    smile:clamp(7.5*(mouth.arch/mouth.w-.045))});
  const brow=marks.find(m=>Math.abs(m.dx-a.dx)<.073&&m.dy<eyeY-.048&&m.w>m.h*1.4);
  if(brow){
    features.browArch=clamp(.28-3*brow.arch/brow.w);
    features.browDistance=clamp((a.y-a.h*.5-brow.y)/H,.017,.10);
  }
  return features;
}

function faceFit(ctx,b,evidence,ink){
  const {style,frontal,f,bs,expressive,palette}=ctx,{width:W,height:H,top}=b;
  const q=style==='chibi',art=style!=='real';

  const span=(i,j)=>frontal&&f(i)&&f(j)?separation(f(i),f(j))/W:null;
  const left=span(33,133),right=span(362,263);
  const measuredEyes=left>.06&&right>.06&&Math.min(left,right)/Math.max(left,right)>.58;
  const distance=measuredEyes&&(span(468,473)||((span(33,263)+span(133,362))/2));
  const eyeWidth=measuredEyes?(left+right)/2:ink.eyeWidth;
  const eyeOpen=measuredEyes&&span(159,145)&&span(386,374)?
    (span(159,145)+span(386,374))/(left+right):ink.eyeOpen;
  const eyeY=measuredEyes?((f(33).y+f(133).y+f(362).y+f(263).y)*.25-top)/H:ink.eyeY;
  const eyeTilt=measuredEyes?Math.atan2(f(133).y+f(362).y-f(33).y-f(263).y,(left+right)*W):0;
  const lipWidth=frontal&&!expressive?span(61,291):ink.lipWidth;
  const lowerLip=frontal&&f(13)?1-(f(13).y-top)/H:ink.lowerLip;
  const browArch=frontal&&f(70)&&f(105)&&f(107)?
    .28+3*((f(70).y+f(107).y)*.5-f(105).y)/Math.max(1,separation(f(70),f(107))):ink.browArch;
  const smile=frontal?((bs.mouthSmileLeft??0)+(bs.mouthSmileRight??0))*.5:ink.smile;
  const noseWidth=span(98,327),noseY=frontal&&f(1)?clamp((f(1).y-top)/H,.46,.84):undefined;
  const mouthOpen=frontal&&f(13)&&f(14)?clamp(Math.abs(f(14).y-f(13).y)/H,0,.18):ink.mouthOpen;
  const browDistance=frontal&&f(105)&&f(159)?clamp((f(159).y-f(105).y)/H,.017,.10):ink.browDistance;
  evidence.face=frontal?'landmarks':b.measured?'skin-boundary':'silhouette';
  evidence.eyes=measuredEyes?'landmarks':ink.eyeWidth?'contrast':'prior';
  evidence.mouth=frontal&&f(13)?'landmarks':ink.lipWidth?'contrast':'prior';
  evidence.depth='prior';
  evidence.nose=noseWidth?'landmarks':'prior';
  return {widthHeight:clamp(W/H,.65,1.12),templeWidth:clamp(span(127,356)||b.templeWidth,.77,1.04),
    jawWidth:clamp((!expressive&&span(172,397))||b.jawWidth,.56,.99),
    eyeSpacing:clamp(distance||ink.eyeSpacing||ctx.props.eyeSpacing,.265,.54),
    eyeWidth:clamp(eyeWidth||(q?.207:art?.186:.182),.078,.30),eyeOpen:clamp(eyeOpen??(q?.89:art?.64:.36),.15,1.18),
    eyeY:clamp(eyeY??(q?.6:.54),.405,.695),eyeTilt:clamp(eyeTilt,-.24,.24),browArch:clamp(browArch??.47),
    noseWidth:clamp(noseWidth||(q?.102:art?.145:.208),.065,.28),noseDepth:q?.054:art?.082:.123,
    ...(noseY==null?{}:{noseY}),...(browDistance==null?{}:{browDistance}),...(mouthOpen==null?{}:{mouthOpen}),
    lipWidth:clamp(lipWidth||(q?.21:art?.26:.323),.11,.455),lowerLip:clamp(lowerLip??.188,.114,.31),
    depth:q?.96:art?1.04:1.16,irisColor:ink.irisColor||palette.eyes,smile:clamp(smile??0)};
}

function hairFit(ctx,b){
  const {width:W,height:H,top,cx,skin,outer,skinMatch}=b;
  const hair=rgb(ctx.palette.hair);
  const match=c=>c&&diff(c,hair)<Math.max(29,Math.min(58,diff(skin,hair)*.42))&&!skinMatch(c);
  const depths=[],tops=[];
  for(let j=-12;j<=12;j++){
    let start,depth=0;
    for(let k=0;k<=54;k++){
      const c=ctx.pixel(cx+W*j*.032,top+H*k*.01);
      if(c&&start==null)start=k;
      if(match(c))depth=k;
      if(k>9&&c&&skinMatch(c))break;
    }
    depths.push(depth*.01);tops.push((start??0)*.01);
  }
  let side=0;
  for(let k=32;k<=173;k+=3){
    const candidates=range(9,j=>.39+.037*j);
    // A lone dark pixel can be the outline of a sleeve, not a hair strand.
    const span=sign=>candidates.filter(x=>match(ctx.pixel(cx+sign*W*x,top+H*k*.01))).length;
    if(Math.max(span(1),span(-1))>=2)side=k*.01;
    else if(k*.01>side+.18)break;
  }
  const center=depths.slice(4,-4);
  const variation=quant(center.slice(),.86)-quant(center.slice(),.14);
  const peak=Math.min(...center);
  const part=variation>.04?(4+center.indexOf(peak))/24:.5;
  const roughness=quant(tops,.89)-quant(tops,.12);
  return {length:clamp(.09+(side-.39)*.64,.06,1),fringe:clamp((quant(center,.83)-.15)*2.1+variation*1.7),
    volume:clamp(.21+(outer/W-1)*1.34+roughness*.68),curl:clamp(variation*1.9+roughness*.78),part};
}

// Seven small bands across the forehead. A skin transition counts only
// after a sustained observed hair run and before the eyes. Clipped strands,
// accessories and side views are left null rather than mirrored or invented.
function foreheadCurve(ctx,b,face,eyesEvidence){
  if(!['landmarks','landmarks+contrast','contrast'].includes(eyesEvidence)||
     ctx.method==='crop'||b.width<28||b.height<32||(!ctx.frontal&&!b.measured))return null;
  const hair=rgb(ctx.palette.hair),skin=b.skin;
  if(diff(hair,skin)<45)return null;
  const upper=clamp(face.eyeY-face.eyeOpen*face.eyeWidth*b.width/b.height*.42-.043,.19,.56);
  const hairlike=c=>c&&!b.skinMatch(c)&&diff(c,hair)<clamp(diff(hair,skin)*.49,31,64);
  const hairlineAt=x=>{
    let dark=0,skin=0,first=0,split=1;
    for(let t=.06;t<=upper;t+=.008){
      const c=ctx.pixel(x,b.top+b.height*t);
      if(hairlike(c)){dark++;skin=0;split=0;continue}
      if(c&&b.skinMatch(c)&&dark>=4&&split<=3){
        if(!skin)first=t;
        skin++;if(skin===5)return first;
      }else {skin=0;split++;if(split>3)dark=0}
    }
    return null;
  };
  const values=range(7,k=>{
    const center=(k-3)*.10;
    const ss=[-.013,0,.013].map(o=>hairlineAt(b.cx+b.width*(center+o))).filter(Number.isFinite);
    return ss.length>=2?round(quant(ss.slice())):null;
  });
  return values.filter(Number.isFinite).length>=4&&Number.isFinite(values[3])&&
    values.slice(0,3).some(Number.isFinite)&&values.slice(4).some(Number.isFinite)?values:null;
}

// A diagonal stripe alone is not a bag: require a wider end patch on the
// opposite side and low same-colour coverage on the adjacent torso.
function crossbody(at,skinMatch,shirt,pants){
  let best=null;
  for(const side of [-1,1])for(const e of [.22,.32,.4])for(const y of [.79,.91,1.01]){
    const c=at(side*e,y);
    if(!c||skinMatch(c)||diff(c,shirt)<71||diff(c,pants)<61)continue;
    const match=v=>!!v&&diff(c,v)<67;
    const end=range(7,i=>range(5,j=>match(at(side*(e+(i-3)*.031),y+(j-2)*.048))?1:0).reduce((a,b)=>a+b,0))
      .reduce((a,b)=>a+b,0);
    if(end<13)continue;
    for(const start of [.1,.17,.25,.32])for(const offset of [.06,.145]){
      let hits=0,off=0;
      for(let k=0;k<15;k++){
        const t=k/14;
        const x=side*(-start+(e+start)*t),v=offset+(y-offset)*t;
        if([-.019,0,.019].some(d=>match(at(x+d,v))))hits++;
        if(match(at(x+.103,v)))off++;
        if(match(at(x-.103,v)))off++;
      }
      const score=hits*2-off+end*.23+(Math.max(...c)-Math.min(...c))*.034;
      if(hits>=10&&off<=13&&(!best||score>best.score))best={side,color:hex(c),score,e,y,start,offset};
    }
  }
  return best;
}

function clothes(ctx,b,evidence,observation){
  const {palette,box,extent,read,pixel,bodyCX:cx,framing}=ctx;
  const shirt=rgb(palette.shirt),pants=rgb(palette.pants),skin=b.skinMatch;
  const inferred={top:'shirt',bottom:'trousers',bag:false,bagSide:'left',bagColor:'#ac6e48',
    colorBlocks:[palette.shirt,palette.shirt,palette.shirt],sleeveLength:.4,hemWidth:.54,
    shoeColors:[palette.shoes,palette.shoes,'#e6e2da']};
  evidence.clothing='prior';evidence.bag='unobserved';
  if(framing!=='full'||ctx.method==='crop'||box.height<60)
    return {clothing:inferred,clothingEvidence:unknownClothingEvidence()};
  const y0=b.top+b.height;
  const Y=t=>box.y+t*box.height;
  const toEnd=box.y+box.height-y0;
  const torsoRows=range(9,j=>extent(y0+toEnd*(.114+j*.023))).filter(Boolean);
  const width=quant(torsoRows.map(r=>r.width),.52,box.width);
  const valid=(c,k)=>c&&!skin(c)&&diff(c,k)<61;
  let hip=Y(1-ctx.props.legLength);
  if(diff(shirt,pants)>24){
    for(let i=29;i<=66;i++){
      const y=y0+toEnd*i*.01;
      const inBand=range(9,j=>pixel(cx+width*(j-4)*.042,y));
      const isBottom=c=>valid(c,pants)&&diff(c,pants)<diff(c,shirt);
      if(inBand.filter(isBottom).length>=6&&isBottom(pixel(cx-width*.11,y+.024*toEnd))){
        hip=y;break;
      }
    }
  }
  const torso=hip-y0;
  if(torso<box.height*.086||width<12)return {clothing:inferred,clothingEvidence:unknownClothingEvidence('torso-not-isolated','uncertain')};
  const at=(x,t)=>pixel(cx+width*x,y0+torso*t);
  const sleeveBands=range(16,i=>{
    const y=y0+torso*(.2+i*.054);
    const band=extent(y);
    if(!band||band.width<width*.86)return null;
    const gap=band.width*.091;
    const colors=[band.r-gap,band.l+gap].map(x=>read(x,y,gap*.6,torso*.025));
    return {colors,exposed:colors.filter(c=>c&&skin(c)).length};
  }).filter(Boolean);
  const first=sleeveBands.findIndex((row,i)=>row.exposed&&sleeveBands[i+1]?.exposed);
  const sleeveLength=first<0?.88:clamp(first*.064+.15,.17,.96);
  const [left,right]=[0,1].map(i=>hex(sleeveBands.find((row,j)=>j>=3&&row.colors[i]&&!skin(row.colors[i]))?.colors[i]||shirt));
  const collar=read(cx,y0+torso*.128,width*.17,torso*.078,c=>!skin(c)&&lum(c)>29);
  const blocks=diff(rgb(left),rgb(right))>68;
  const trim=collar&&diff(collar,shirt)>37;
  const long=sleeveLength>.69;
  // Cuffs, collar and colour panels give only a clothing hypothesis.
  const top=long?(trim&&blocks?'hoodie':trim?'jacket':'longSleeve'):'shirt';
  const shins=[];
  for(let i=0;i<9;i++)for(const side of [-1,1])for(const d of [.093,.17,.23]){
    const c=pixel(cx+side*width*d,hip+(Y(1)-hip)*(.48+i*.034));
    if(c)shins.push(c);
  }
  const bare=shins.length>5&&shins.filter(skin).length>shins.length*.29;
  const hem=extent(hip+(Y(1)-hip)*.31,c=>!skin(c)&&diff(c,pants)<71);
  const skirt=bare&&hem?.width>width*.78&&valid(pixel(cx,hip+(Y(1)-hip)*.34),pants);
  const blue=pants[2]>pants[0]+24&&pants[2]>pants[1]+7;
  const bottom=skirt?'skirt':bare?'shorts':blue?'jeans':'trousers';
  const bag=crossbody(at,skin,shirt,pants);
  if(observation)observation.garment={top:y0,cx,width,height:torso,bag};
  const shoe=rgb(palette.shoes);
  const trimShoe=read(cx,Y(.952),box.width*.5,box.height*.036,c=>diff(c,shoe)>59&&diff(c,pants)>56&&!skin(c));
  const sole=read(cx,Y(.988),box.width*.5,box.height*.01,c=>!skin(c));
  evidence.clothing='colour-bands';
  evidence.bag=bag?'diagonal-and-patch':'unobserved';
  evidence.waist=round((hip-box.y)/box.height);
  const previous={...inferred,top,bottom,bag:!!bag,bagSide:bag?.side===-1?'right':'left',
    bagColor:bag?.color??inferred.bagColor,sleeveLength,hemWidth:clamp((hem?.width??width*.54)/width),
    colorBlocks:[left,right,hex(collar||shirt)],shoeColors:[palette.shoes,hex(trimShoe||shoe),sole?hex(sole):'#e6e2da']};
  return measureIdentityGarments(ctx,b,{cx,top:y0,hip,width,previous,bag,legacyBare:bare,legacyHem:hem,
    frontal:['landmarks','landmarks+contrast','contrast'].includes(evidence.eyes)});
}

function shape(ctx,b){
  const {box,extent}=ctx;
  const span=(a,z)=>range(17,j=>extent(a+(z-a)*j/16)?.width).filter(Boolean);
  const head=quant(span(b.top+.24*b.height,b.top+.69*b.height),.64);
  const trunk=span(b.top+b.height+box.height*.055,b.top+b.height+box.height*.17);
  const body=quant(trunk,.44);
  const stableTrunk=trunk.length>10&&quant(trunk.slice(),.78)-quant(trunk.slice(),.22)<.45*body;
  // Test each edge around the expected nose span. A symmetric width change
  // (frontal second image) isn't evidence of depth. Require a localized,
  // skin-colour projection on only one silhouette edge, not hair spikes,
  // an earring, a collar, or a wide but symmetric cheek silhouette.
  function nose(side){
    const dir=side==='r'?1:-1;
    const edge=t=>extent(b.top+b.height*t)?.[side];
    let best={value:0,t:0};
    for(let i=0;i<21;i++){
      const t=.54+.0115*i,p=edge(t),above=edge(t-.115),below=edge(t+.115);
      if([p,above,below].some(x=>x==null))continue;
      const pigment=ctx.pixel(p-dir*Math.max(1,Math.round(.019*head)),b.top+b.height*t);
      if(!pigment||!b.skinMatch(pigment))continue;
      const v=dir*(p-(above+below)*.5)/Math.max(1,head);
      const softness=Math.abs(p-((edge(t-.031)??p)+(edge(t+.031)??p))*.5)/Math.max(1,head);
      if(v>best.value&&softness<.10)best={value:v,t};
    }
    return best;
  }
  const l=nose('l'),r=nose('r'), winner=l.value>r.value?l:r;
  const asym=winner.value-Math.min(l.value,r.value);
  const profile=winner.value>=.022&&asym>=.017;
  return {reliable:ctx.method!=='crop'&&(ctx.method!=='border'||box.count<ctx.w*ctx.h*.84)&&
    head>=18&&b.height>=23&&head/b.height>.38&&head/b.height<1.7,
    headAspect:head/b.height,body:stableTrunk?body/b.height:0,full:ctx.framing==='full',
    projection:profile?winner.value:0,noseY:profile?winner.t:0,profile};
}

function fit(input,onAppearance,observe=false){
  const ctx=frame(input),evidence={};
  let b=headBounds(ctx);
  let inkData=ctx.frontal?{}:inkFeatures(ctx,b);
  const face=faceFit(ctx,b,evidence,inkData);
  // Human landmarks can be geometrically consistent and still underestimate
  // anime irises, crown height or smile. Cross-check stable *pairs* in the
  // authored silhouette against the observed eye centres; do not reuse an
  // unrelated ink spot or overwrite a well-observed unexaggerated aperture.
  if(ctx.frontal&&ctx.style!=='real'&&['alpha','border'].includes(ctx.method)){
    const alt=headBounds({...ctx,frontal:false,
      headPixels:ctx.framing==='full'?ctx.props.headHeight*ctx.box.height:ctx.headPixels});
    const ink=inkFeatures(ctx,alt);
    const agree=ink.eyeWidth&&Math.abs(ink.eyeSpacing*alt.width-face.eyeSpacing*b.width)<.14*alt.width&&
      Math.abs(alt.top+ink.eyeY*alt.height-(b.top+face.eyeY*b.height))<.095*alt.height;
    if(agree){
      const measuredOpen=face.eyeOpen,old=b;
      b=alt;inkData=ink;
      face.widthHeight=clamp(b.width/b.height,.65,1.12);
      face.eyeSpacing=clamp((face.eyeSpacing*old.width/b.width+ink.eyeSpacing)*.5,.265,.54);
      face.eyeY=clamp(ink.eyeY,.405,.695);
      if(ink.eyeOpen>measuredOpen*1.25){
        face.eyeWidth=clamp((face.eyeWidth+ink.eyeWidth)*.5,.078,.30);
        face.eyeOpen=clamp(ink.eyeOpen,.15,1.18);
      }
      evidence.eyes='landmarks+contrast';
      face.lowerLip=clamp(ink.lowerLip??((b.top+b.height)-(old.top+old.height*(1-face.lowerLip)))/b.height,.114,.31);
      if(face.noseY!=null)face.noseY=clamp((old.top+old.height*face.noseY-b.top)/b.height,.47,.84);
      if(ink.browDistance!=null)face.browDistance=ink.browDistance;
      else if(face.browDistance!=null)face.browDistance=clamp(face.browDistance*old.height/b.height,.017,.10);
      if(ink.smile!=null){
        face.smile=clamp(.22*face.smile+.78*ink.smile);
        if(ink.mouthOpen!=null)face.mouthOpen=clamp((face.mouthOpen??ink.mouthOpen)*.35+.65*ink.mouthOpen,0,.18);
        evidence.mouth='landmarks+contrast';
      }
    }
  }
  const appearance=typeof onAppearance==='function'?{}:null;
  const hair=hairFit(ctx,b),{clothing,clothingEvidence,shirtObservation}=clothes(ctx,b,evidence,appearance);
  const forehead=foreheadCurve(ctx,b,face,evidence.eyes);
  if(forehead){hair.foreheadProfile=forehead;hair.observedFringe=hair.fringe;evidence.hairline='local-forehead-transitions'}
  const coreShirt=clothingEvidence.palette?.torso;
  if(appearance)onAppearance(buildSourceAppearance(coreShirt?{...input,palette:{...input.palette,shirt:coreShirt}}:input,{...appearance,bounds:b,face,evidence}));
  const sh=shape(ctx,b);
  let observation;
  if(observe){
    const landmarksBox=(ids,minY=1)=>{
      if(ids.some(i=>!ctx.f(i)))return undefined;
      const pp=ids.map(ctx.f),x=Math.min(...pp.map(p=>p.x)),y=Math.min(...pp.map(p=>p.y));
      return {x,y,w:Math.max(...pp.map(p=>p.x))-x,h:Math.max(minY,Math.max(...pp.map(p=>p.y))-y)};
    };
    const eyes=evidence.eyes==='landmarks'?
      [landmarksBox([33,133,145,159]),landmarksBox([263,362,374,386])]:inkData.eyeBoxes;
    const mouth=inkData.mouthBox??(ctx.frontal&&ctx.f(61)&&ctx.f(291)?landmarksBox([61,291,13,14],1.5):undefined);
    observation=buildIdentityObservation(input,{bounds:b,eyeBoxes:eyes,mouthBox:mouth,shape:sh,evidence,clothing,clothingEvidence,shirtObservation,forehead});
  }
  return {face,hair,clothing,clothingEvidence,evidence,shape:sh,headRatio:b.height/input.box.height,observation,
    frontalWidth:b.width,framing:input.framing,expressive:input.expressive||face.smile>.32,artFusion:evidence.eyes==='landmarks+contrast'};
}
export function referenceReasonText({reason}={}){
  return ({
    'not-supplied':'未添加参考图',
    duplicate:'与另一张参考图重复',
    'invalid-image':'图片无法读取，原图仍可生成',
    'no-reliable-side-contour':'未见可靠的侧面轮廓',
    'not-a-clear-frontal-close-up':'未见清晰的正面五官',
    'less-facial-detail-than-front':'五官细节少于原图',
    'inconsistent-frontal-geometry':'五官比例与原图差异过大',
    'local-facial-proportions':'补充了五官比例',
    'local-silhouette-depth':'约束了头部深度'
  })[reason]??'未采用此参考图';
}
const missing=()=>({status:'missing',reason:'not-supplied'});
const rejected=(reason)=>({status:'unusable',reason});
function refineFace(front,detail){
  if(!detail.shape.reliable||detail.frontalWidth<42||detail.headRatio<.46||
     !['landmarks','landmarks+contrast','contrast'].includes(detail.evidence.eyes)||
     detail.framing!=='portrait')return rejected('not-a-clear-frontal-close-up');
  if(detail.frontalWidth<Math.min(150,front.frontalWidth*.87))return rejected('less-facial-detail-than-front');
  // A cross-view geometry sanity check, not a biometric match. An optional
  // second picture is selected by the user; we cannot establish identity.
  const {face:src,evidence}=detail,dst=front.face;
  if(front.evidence.eyes!=='prior'&&(
     Math.abs(src.eyeSpacing-dst.eyeSpacing)>.17||Math.abs(src.widthHeight-dst.widthHeight)>.36||
     Math.abs(src.eyeTilt-dst.eyeTilt)>.25))return rejected('inconsistent-frontal-geometry');
  const w=front.evidence.eyes==='prior'?.83:detail.frontalWidth>=front.frontalWidth*1.19?.76:.53;
  const rangeByFeature={eyeOpen:.145,eyeSpacing:.073,eyeWidth:.058,eyeY:.09};
  const normalized=(k,min,max)=>{
    if(!Number.isFinite(src[k]))return;
    const maxShift=rangeByFeature[k]??Infinity;
    const maxStep=evidence.eyes==='contrast'?maxShift:maxShift*1.4;
    const observed=Number.isFinite(dst[k])?dst[k]+clamp((src[k]-dst[k])*w,-maxStep,maxStep):src[k];
    dst[k]=clamp(observed,min,max);
  };
  for(const [k,lo,hi] of [
   ['eyeWidth',.078,.30],['eyeOpen',.15,1.18],['eyeSpacing',.265,.54],['eyeY',.405,.695],
   ['eyeTilt',-.24,.24],['browDistance',.017,.10],['browArch',0,1],['lowerLip',.114,.31]])
    normalized(k,lo,hi);
  if(evidence.nose==='landmarks'){
    normalized('noseWidth',.065,.28);normalized('noseY',.46,.84);
    front.evidence.nose='front-detail-landmarks';
  }
  if(['landmarks','landmarks+contrast','contrast'].includes(evidence.mouth)){
    if(!detail.expressive)normalized('lipWidth',.11,.455);
    // The front still defines its own pose. A differently smiling detail
    // does not overwrite the front expression if it was already observed.
    if(!Number.isFinite(dst.mouthOpen)&&src.mouthOpen!=null)dst.mouthOpen=src.mouthOpen;
    if(front.evidence.mouth==='prior'){
      dst.smile=src.smile;
      front.evidence.mouth='front-detail-reference';
    }
  }
  if(w>.63&&src.irisColor)dst.irisColor=src.irisColor;
  front.evidence.eyes='front-detail-fusion';
  return {status:'applied',basis:evidence.eyes,reason:'local-facial-proportions'};
}
function fitSide(raw){
  const ctx=frame(raw),b=headBounds({...ctx,frontal:false,
    headPixels:raw.framing==='full'?raw.props.headHeight*raw.box.height:raw.headPixels});
  const orientation=inkFeatures(ctx,b);
  return {...shape(ctx,b),bilateral:!!orientation.eyeWidth};
}
function finish(result,fit,ex={}){
  const {face,hair,clothing,clothingEvidence,evidence,headRatio,shape:front}=fit;
  const warnings=[...result.warnings],inferred=[...result.inferred],body={depthScale:1};
  const {side,detail}=ex;
  const references={side:ex.sideStatus??missing(),faceDetail:ex.detailStatus??missing()};
  if(detail)references.faceDetail=refineFace(fit,detail);
  if(references.faceDetail.status==='applied')warnings.push('已用正面特写补充可见五官比例。未确认照片是否属于同一个人；原图仍控制服装和身体。');
  else if(references.faceDetail.status==='unusable')warnings.push('面部特写不清晰、非正面、重复或比例冲突；已保留原图的五官估计。');
  if(side?.reliable&&front.reliable&&side.profile&&!side.bilateral){
    const r=side.headAspect/front.headAspect;
    if(r>.56&&r<1.71){
      face.depth=clamp(.24*face.depth+.76*r,.7,1.34);
      face.noseDepth=clamp(.41*face.noseDepth+.59*side.projection,.031,.17);
      if(!Number.isFinite(face.noseY))face.noseY=clamp(side.noseY,.49,.82);
      evidence.depth='side-silhouette';
      const torsoRatio=side.body/front.body;
      if(front.full&&side.full&&Number.isFinite(torsoRatio)&&torsoRatio>.38&&torsoRatio<1.27){
        body.depthScale=clamp(.18+.82*torsoRatio/.64,.68,1.42);
        evidence.torsoDepth='side-silhouette';
      }
      references.side={status:'applied',basis:'one-sided-nose-contour',reason:'local-silhouette-depth'};
      warnings.push('侧图用单侧轮廓估算头部厚度和鼻梁前凸。衣料、头发和镜头透视会影响估计，不是精确三维量测。');
    }
  }
  if(evidence.depth==='side-silhouette'){
    const i=inferred.indexOf('背面、被遮挡部位及身体深度');
    if(i>=0)inferred[i]=evidence.torsoDepth==='side-silhouette'?
      '背面、遮挡部位和轮廓内部结构':'背面、遮挡部位及躯干深度';
  }
  if(evidence.eyes!=='prior'){
    const i=inferred.indexOf('瞳距和虹膜颜色');
    if(i>=0)inferred[i]='虹膜材质和不可见的眼球内部';
  }
  if(evidence.depth==='prior'){
    inferred.push('头部深度和鼻梁前凸');
    if(references.side.status!=='missing')warnings.push('侧图重复、非清晰侧面或比例不可用，保留原有深度估计。');
  }
  if(evidence.face!=='landmarks')inferred.push('眼睑、眉形和鼻部立体结构');
  if(evidence.eyes==='contrast')warnings.push('眼睛由成对暗色轮廓估算，不是面部关键点检测。');
  if(evidence.eyes==='landmarks+contrast')warnings.push('卡通眼部由左右色块与关键点共同估算，眼睛大小按可见轮廓复核。');
  if(evidence.clothing!=='prior')warnings.push('服装类别仅依据可见袖口、领口和轮廓，未识别的类别请手动确认。');
  inferred.push('不可见的发束、服装版型、图案背面和附件结构');
  const proportions={...result.proportions};
  if((evidence.face==='skin-boundary'||evidence.eyes==='landmarks+contrast'||evidence.eyes==='front-detail-fusion'&&fit.artFusion)&&front.full){
    const bounds={real:[.112,.188],cartoon:[.156,.295],chibi:[.252,.48]}[result.style];
    proportions.headHeight=clamp(headRatio,...bounds);
    proportions.headWidth=proportions.headHeight*face.widthHeight;
    if(evidence.waist&&!result.observations.posePoints)proportions.legLength=clamp(1-evidence.waist,.235,.57);
    proportions.legLength=Math.min(proportions.legLength,1-proportions.headHeight-.153);
    proportions.torsoLength=1-proportions.headHeight-proportions.legLength;
  }
  if(evidence.eyes!=='prior')proportions.eyeSpacing=face.eyeSpacing;
  const garments=clothingEvidence.palette,pal={...result.palette,eyes:face.irisColor};
  if(garments.torso)pal.shirt=garments.torso;
  if(clothingEvidence.bottom.category==='long-pants'&&garments.pants)pal.pants=garments.pants;
  const shared={style:result.style,proportions:rounded(proportions),palette:pal,warnings,inferred};
  return {...result,...shared,profile:{...shared,face:rounded(face),hair:rounded(hair),body:rounded(body),
    clothing:rounded(clothing),clothingEvidence,evidence,references}};
}

// Compare possible duplicate references in fixed-size chunks without
// retaining a hash, a second full image or persistent source bytes.
async function sameBytes(a,b,signal){
  if(a===b)return true;
  if(a.size!==b.size)return false;
  const step=64*1024;
  for(let off=0;off<a.size;off+=step){
    signal?.throwIfAborted();
    const [x,y]=await Promise.all([a,b].map(async f=>new Uint8Array(await f.slice(off,off+step).arrayBuffer())));
    if(x.some((n,i)=>n!==y[i]))return false;
  }
  return true;
}

export function analyzeIdentity(image,options={}){
  let front;
  const result=analyzeImage(image,{...options,onIdentityInput:input=>{front=fit(input,options.onAppearance,typeof options.onObservation==='function')}});
  const context={}, files=[['side',options.sideImage],['detail',options.faceDetailImage]];
  for(const [role,other] of files){
    if(!other)continue;
    if(other===image||other.data===image.data){context[role+'Status']=rejected('duplicate');continue}
    const side=role==='side';
    context[role+'Status']=rejected(side?'no-reliable-side-contour':'not-a-clear-frontal-close-up');
    try{
      analyzeImage(other,{style:result.style,framing:side?options.sideFraming:'portrait',
        vision:side?options.sideVision:options.faceDetailVision,onIdentityInput:input=>{
          context[role]=side?fitSide(input):fit(input);
        }});
    }catch{context[role+'Status']=rejected('invalid-image')}
  }
  const analysis=finish(result,front,context);
  if(typeof options.onObservation==='function')options.onObservation(front.observation??null);
  return analysis;
}

export async function analyzeIdentityFile(file,options={}){
  let front;
  const result=await analyzeImageFile(file,{...options,onIdentityInput:input=>{front=fit(input,options.onAppearance,typeof options.onObservation==='function')}});
  const {sideFile,faceDetailFile,signal,onProgress}=options;
  const context={};
  for(const [role,other] of [['side',sideFile],['detail',faceDetailFile]]){
    signal?.throwIfAborted();
    if(!other)continue;
    const side=role==='side';
    try{
      if(await sameBytes(file,other,signal)){
        context[role+'Status']=rejected('duplicate');
        continue;
      }
      if(!side&&sideFile&&await sameBytes(sideFile,other,signal)){
        context[role+'Status']=rejected('duplicate');
        continue;
      }
      onProgress?.(side?'正在检查可用的侧面深度线索':'正在复核正面特写的五官');
      context[role+'Status']=rejected(side?'no-reliable-side-contour':'not-a-clear-frontal-close-up');
      await analyzeImageFile(other,{signal,style:result.style,framing:side?options.sideFraming:'portrait',
        vision:side?false:options.vision,onIdentityInput:input=>{
          context[role]=side?fitSide(input):fit(input);
        }});
      // Alpha or a clean border is cheap and sufficient for a side image.
      // Try local person segmentation only if the first pass could not get a silhouette.
      if(side&&options.vision!==false&&!context[role]?.reliable){
        await analyzeImageFile(other,{signal,style:result.style,framing:options.sideFraming,
          onIdentityInput:input=>{context[role]=fitSide(input)}});
      }
    }catch(error){
      if(error?.name==='AbortError'||signal?.aborted)throw error;
      context[role+'Status']=rejected('invalid-image');
    }
  }
  signal?.throwIfAborted();
  const analysis=finish(result,front,context);
  if(typeof options.onObservation==='function')options.onObservation(front.observation??null);
  return analysis;
}
