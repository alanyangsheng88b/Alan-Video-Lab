/**
 * Browser-local 2.5D identity fitting, not a neural reconstruction.
 * Input spans are fractions of the frontal head width, vertical landmarks
 * are measured down from the crown. A side silhouette can constrain the
 * envelope; socket depths, hidden surfaces and oral anatomy remain priors.
 * All trajectories are re-evaluated in this subject's coordinate system.
 * No template vertices, blend deltas, photographs or image URLs are used.
 */
const {sin, cos, PI, abs, max, min, sqrt, exp, pow} = Math;
const clamp=(x,a,b)=>max(a,min(b,x));
const value=(x,d,a,b)=>clamp(Number.isFinite(x)?x:d,a,b);
const mix=(a,b,t)=>a+(b-a)*t;
const ease=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t)};
const gauss=(x,y=0)=>exp(-x*x-y*y);

export function identityHeadMetrics(input={}) {
  const p=input.profile??input, f=p.face??{}, props=p.proportions??input.proportions??{};
  const style=p.style??input.style, chibi=style==='chibi', real=style==='real';
  const observedRatio=props.headWidth/props.headHeight;
  const width=value(f.widthHeight,Number.isFinite(observedRatio)?observedRatio:chibi?.97:real?.76:.85,.62,1.23);
  const depth=value(f.depth,real?1.13:.94,.7,1.34);
  const eyeX=width*.5*value(f.eyeSpacing??props.eyeSpacing,chibi?.39:.38,.27,.51);
  const eyeWidth=width*value(f.eyeWidth,chibi?.2:real?.2:.21,.10,min(.293,2*eyeX/width-.042,.79-2*eyeX/width));
  const eyeHeight=clamp(eyeWidth*value(f.eyeOpen,chibi?.83:real?.37:.62,.22,1.23),.037,.219);
  const eyeY=.5-value(f.eyeY,chibi?.592:real?.498:.55,.42,.68);
  const eyeTilt=value(f.eyeTilt,.035,-.25,.25);
  const browY=eyeY+eyeHeight*.5+value(f.browDistance,chibi?.042:.045,.024,.079);
  const mouthY=value(f.lowerLip,chibi?.202:.229,.116,min(.333,.5+eyeY-eyeHeight*.50-.069))-.5;
  const mouthWidth=width*value(f.lipWidth??f.mouthWidth,chibi?.212:.33,.116,.48);
  const noseY=clamp(.5-value(f.noseY,.5-mix(mouthY,eyeY,.405),.51,.815),mouthY+.041,eyeY-.036);
  return {
    radiusX:width/2,radiusZ:width*depth/2,eyeX,eyeY,eyeWidth,eyeHeight,eyeTilt,browY,
    browArch:value(f.browArch,.48,0,1),
    mouthY,mouthWidth,noseY,
    noseWidth:width*value(f.noseWidth,chibi?.115:.192,.075,.295),
    noseDepth:width*value(f.noseDepth,chibi?.034:real?.108:.063,.014,.15),
    templeWidth:value(f.templeWidth,.966,.78,1),
    jawWidth:value(f.jawWidth,chibi?.807:real?.684:.74,.50,.94),
    chibi,real
  };
}


// Write net offsets in glTF relative-morph convention. Each patch allocates
// only the affected channels; each target is local to this generated shape.
function surfaceFactory(T,group){
  return function surface(name,material,U,V,sample,flip=false){
    const g=new T.BufferGeometry(), count=(U+1)*(V+1);
    const xyz=new Float32Array(3*count), colors=new Float32Array(3*count);
    const uv=new Float32Array(2*count), index=[], channels=new Map();
    let i=0;
    function delta(key,x,y,z){
      if(max(abs(x),abs(y),abs(z))<1e-6)return;
      let arr=channels.get(key);
      if(!arr){arr=new Float32Array(xyz.length);channels.set(key,arr)}
      arr[i*3]=x;arr[i*3+1]=y;arr[i*3+2]=z;
    }
    for(let j=0;j<=V;j++)for(let k=0;k<=U;k++,i++){
      const u=k/U,v=j/V;
      const [x,y,z,c]=sample(u,v,delta);
      xyz[3*i]=x;xyz[3*i+1]=y;xyz[3*i+2]=z;
      colors[3*i]=clamp(c.r,0,1);colors[3*i+1]=clamp(c.g,0,1);colors[3*i+2]=clamp(c.b,0,1);
      uv[i*2]=u;uv[i*2+1]=v;
      if(k<U&&j<V){
        const a=i,b=i+1,c=i+U+1,d=c+1;
        if(flip)index.push(a,c,b,b,c,d);else index.push(a,b,c,b,d,c);
      }
    }
    g.setAttribute('position',new T.BufferAttribute(xyz,3));
    g.setAttribute('color',new T.BufferAttribute(colors,3));
    g.setAttribute('uv',new T.BufferAttribute(uv,2));
    // Chart corners converge at the crown, brows and lip commissures.
    // Exclude collapsed faces and avoid zero normals on unused UV seams.
    const faces=[],P=g.attributes.position;
    const A=new T.Vector3(),B=new T.Vector3(),C=new T.Vector3();
    for(let j=0;j<index.length;j+=3){
      const a=index[j],b=index[j+1],c=index[j+2];
      A.fromBufferAttribute(P,a);B.fromBufferAttribute(P,b);C.fromBufferAttribute(P,c);
      if(B.sub(A).cross(C.sub(A)).lengthSq()>1e-22)faces.push(a,b,c);
    }
    g.setIndex(faces);g.computeVertexNormals();
    const N=g.attributes.normal;
    for(let j=0;j<N.count;j++){
      if(A.fromBufferAttribute(N,j).lengthSq()>.5)continue;
      const near=[j+1,j-1,j+U+1,j-U-1].find(k=>k>=0&&k<N.count&&B.fromBufferAttribute(N,k).lengthSq()>.5);
      if(near===undefined)B.set(0,0,1);
      N.setXYZ(j,B.x,B.y,B.z);
    }
    if(channels.size){
      g.morphTargetsRelative=true;
      g.morphAttributes.position=[...channels].map(([key,array])=>{
        const a=new T.BufferAttribute(array,3);a.name=key;return a;
      });
    }
    const mesh=new T.Mesh(g,material);
    mesh.name='Identity_'+name;
    mesh.userData={slot:'head',uSegments:U,vSegments:V};
    group.add(mesh);
    return mesh;
  };
}

// Frontal widths at temples and gonion are independent constraints. At the
// bottom, shift the jaw forward from the cranial centre instead of tapering
// to a sphere. Only the frontal arc is sculpted by landmarks.
function headForm(m){
  const {radiusX:X,radiusZ:Z,templeWidth,jawWidth,eyeX,eyeY,eyeWidth,eyeHeight,
    noseWidth:nw,noseDepth:nd,noseY,mouthY,mouthWidth:mw,browY,chibi}=m;
  function section(y){
    const core=pow(max(0,1-4*y*y),.48), jaw=ease(-.11,-.35,y);
    const span=1+(templeWidth/.9806-1)*gauss((y-.1)/.116)+(jawWidth/.7425-1)*jaw;
    return [X*core*span, Z*core*(1-.17*jaw), Z*.39*ease(-.17,-.505,y)];
  }
  function sculpt(x,y){
    const ax=abs(x), dx=ax-eyeX;
    const nose=nd*(chibi?.68:1)*(.75*gauss(x/(.31*nw),(y-noseY)/(.31*nw+.005))
      +.31*gauss((ax-.32*nw)/(.176*nw),(y-noseY+.008)/(.17*nw))
      +.45*gauss(x/(nw*.21),(y-mix(eyeY,noseY,.57))/(.74*(eyeY-noseY))));
    const socket=-.008*gauss(dx/(.53*eyeWidth),(y-eyeY)/(.61*eyeHeight));
    const brow=.011*gauss(dx/(eyeWidth*.67),(y-browY)/.063);
    const cheek=(chibi?.025:.017)*gauss((ax-1.07*eyeX)/(.37*X),(y-mouthY*.65)/.089);
    const muzzle=.021*gauss(x/(.84*mw),(y-mouthY)/.085);
    const chin=.028*gauss(x/(X*.4),(y-mix(mouthY,-.5,.66))/.065);
    return (nose+socket+brow+cheek+muzzle+chin)*ease(-.495,-.416,y);
  }
  function zAt(x,y){
    const [rx,rz,offset]=section(y);
    const c=sqrt(max(0,1-(x/max(.0001,rx))**2));
    return offset+rz*c+sculpt(x,y)*ease(.16,.61,c);
  }
  // A common moving skin field is shared by the lips and lower face.
  function jawWeight(y){return ease(mouthY+.072,mouthY-.115,y)}
  const opening=min(.105,max(.075,(mouthY+.5)*.51));
  function jawShift(y){return -opening*.68*jawWeight(y)}
  return {section,sculpt,zAt,jawShift,jawWeight,opening};
}

function makeSkin(ctx){
  const {surface,n,m,shape,paint,skin}=ctx;
  const {radiusX:X,radiusZ:Z,eyeX,eyeY,noseY,noseWidth:nw,mouthY,mouthWidth:mw}=m;
  const {section,sculpt,jawWeight,jawShift}=shape;
  const blush=skin.clone().multiply(paint.rose);
  surface('Skin',paint.matte,n*4,n*3,(u,v,delta)=>{
    let yaw=PI*(u*2-1);yaw-=.54*sin(yaw);
    let lat=PI*(v-.5);lat-=.159*sin(2*lat);
    const y=sin(lat)*.5,[rx,rz,offset]=section(y);
    const x=sin(yaw)*rx, c=cos(yaw),front=ease(.16,.61,c), ax=abs(x);
    const z=offset+c*rz+sculpt(x,y)*front;
    const tone=skin.clone();
    const mandible=mix(ease(-.64,.56,c),1,ease(-.406,-.495,y));
    if(c>-.64 || mandible>0){
      const side=x>0?'Left':'Right',s=Math.sign(x),half=ease(0,.038,ax);
      const j=jawWeight(y)*mandible;
      delta('jawOpen',0,jawShift(y)*mandible,-.027*j);
      delta('jawForward',0,-.005*j,.043*j);
      delta('jawLeft',.048*j,0,-.003*j);
      delta('jawRight',-.048*j,0,-.003*j);
      const cheek=gauss((ax-1.13*eyeX)/(.35*X),(y-mouthY*.68)/.103)*front*half;
      const under=gauss((ax-eyeX)/(.35*X),(y-eyeY+.097)/.064)*front*half;
      const smile=gauss((ax-mw*.53)/(.34*X),(y-mouthY-.026)/.08)*front*half;
      const nose=gauss((ax-.32*nw)/(.31*nw),(y-noseY)/.055)*front*half;
      const dimple=gauss((ax-.62*mw)/.03,(y-mouthY-.02)/.035)*front*half;
      delta('cheekPuff',s*cheek*.026,.004*cheek,.042*cheek);
      delta('cheekSquint'+side,s*under*.005,.019*under,.011*under);
      delta('mouthSmile'+side,s*smile*.021,smile*.03,.007*cheek);
      delta('mouthFrown'+side,0,-.021*smile,-.006*smile);
      delta('mouthDimple'+side,0,.005*dimple,-.015*dimple);
      delta('noseSneer'+side,s*.006*nose,.021*nose,.01*nose);
      const nares=gauss((ax-.248*nw)/(.085*nw),(y-noseY+.088*nw)/(.06*nw))*front;
      tone.lerp(blush,.28*cheek+.21*nose).multiplyScalar(1-.43*nares);
    }
    return [x,y,z,tone];
  });
  for(const s of [-1,1]){
    const side=s>0?'Left':'Right';
    // Ear shell: rolled helix, recessed concha, rounded lobe.
    surface('Ear'+side,paint.matte,n+4,n,(u,v)=>{
      const a=2*PI*u,r=sin(v*PI),l=cos(v*PI),top=sin(a);
      const y=eyeY-.03+top*r*.097;
      const helix=gauss((v-.31)/.065),concha=gauss((v-.182)/.049);
      const relief=.046*l+.016*helix+.012*concha-.013*gauss(v/.17);
      const width=(.076+.014*top)*r*cos(a);
      const x=X*.948+.72*width+.7*relief+(y-eyeY)*.119;
      const z=.054-.70*width+.72*relief-.008*top*r;
      const t=skin.clone().lerp(blush,.48*(1-v)).multiplyScalar(.88+.12*v);
      return [s*x,y,z,t];
    },s>0);
  }
}


// The iris and sclera never scale for a blink. Two cheek-coloured orbital
// surfaces sweep over the cornea. At full closure, both inner rows share
// the same arched seam, including in profile. The lashes follow that seam.
function makeEye(ctx,s){
  const {T,surface,m,n,shape,paint,skin,iris,hair}=ctx;
  const {zAt}=shape;
  const {eyeX,eyeY,eyeTilt,browY,browArch,chibi,real}=m;
  const side=s>0?'Left':'Right', cx=s*eyeX, a=m.eyeWidth/2,b=m.eyeHeight/2;
  const lean=s*Math.tan(eyeTilt)*a;
  const cap=real?.007:chibi?.005:.006;
  const lidWidth=clamp(.42*b,.018,.038);
  const ink=chibi?ease(.75,1.17,b/a):0;
  const half=q=>pow(max(0,1-q*q),chibi?.56-.11*ink:.73);
  const centerY=q=>eyeY+lean*q+.06*b*(1-q*q);
  const lash=hair.clone().lerp(new T.Color('#251522'),.64).multiplyScalar(.57);
  const lidShade=skin.clone().multiply(paint.rose);
  const offWhite=new T.Color('#fffaf4');
  // The globe is a fitted visible corneal/scleral shell, not a claim about
  // the unobserved rear of the eyeball. Its slope follows the local cheek.
  function globe(q,w){
    const z=zAt(cx+a*q,centerY(q)+b*w);
    return z+.0068+cap*max(0,1-q*q-.50*w*w);
  }
  surface('Sclera'+side,paint.gloss,n,n/2,(u,v)=>{
    const q=2*u-1,h=half(q),w=(v*2-1)*h*1.195;
    const color=offWhite.clone().multiplyScalar(.96-.3*ease(.28,1,w)-.23*ease(.58,1,abs(q)));
    return [cx+a*q,centerY(q)+b*w,globe(q,w),color];
  });
  const ir=min(a*(chibi?.887:real?.54:.75),b*(real?1.09:1.073));
  const ry=mix(ir,b*1.019,ink),rx=mix(ir,a*.949,ink);
  const maxX=max(.026*a,min(.32*a,(a-rx)*.74));
  const maxY=.22*b;
  const pupil=new T.Color('#100e1b').lerp(iris,.7*ink);
  const limbal=iris.clone().multiplyScalar(.21);
  const irisLight=iris.clone().lerp(new T.Color('#ee9b53'),.153-.112*ink);
  function cornea(x,y,lift,delta){
    const q=x/a,w=(y-lean*q)/b;
    const z=globe(q,w)+lift;
    function aim(key,dx,dy){
      const q2=(x+dx)/a,w2=(y+dy-lean*q2)/b;
      delta(key+side,dx,dy,globe(q2,w2)-globe(q,w));
    }
    aim('eyeLookIn',-s*maxX,0);aim('eyeLookOut',s*maxX,0);
    aim('eyeLookUp',0,maxY);aim('eyeLookDown',0,-maxY);
    return [cx+x,eyeY+.06*b+y,z];
  }
  // Smooth cartesian-to-disc parameterization keeps a distinct pupil and
  // limbal ring at small sizes, without a stretched shared avatar texture.
  const disk=(u,v)=>{const x=2*u-1,y=2*v-1;return [x*sqrt(1-y*y*.5),y*sqrt(1-x*x*.5)]};
  surface('Iris'+side,paint.gloss,n+4,n+4,(u,v,delta)=>{
    const [x,y]=disk(u,v),d=Math.hypot(x,y);
    const angle=Math.atan2(y,x), fiber=.061*sin(17*angle)+.043*sin(39*angle+7*d);
    const color=iris.clone().lerp(irisLight,.8*ease(0,-1,y))
      .multiplyScalar(1.04+fiber-.47*max(y,0))
      .lerp(limbal,ease(.78,.978,d)).lerp(pupil,ease(chibi?.71:.62,chibi?.56:.474,d));
    return [...cornea(x*rx,y*ry,.0024+.0014*(1-d*d),delta),color];
  });
  for(const [name,x0,y0,r] of [['Light',-.294,.34,.175],['Spark',.4,-.26,.078]]){
    surface(name+side,paint.light,6,6,(u,v,delta)=>{
      const [x,y]=disk(u,v);
      return [...cornea(x0*rx+x*r*ir*(1+.19*ink),y0*ry+y*r*ir*(1+.19*ink),.0049,delta),paint.white];
    });
  }
  for(const k of [1,-1]){
    const upper=k===1;
    function lid(u,v,delta,line){
      const q=2*u-1,h=half(q),x=cx+q*a;
      const rest=k*h*(upper?1.04:.96),close=-.235*h;
      const outer=k*(h*1.29+lidWidth/b*(.3+.67*h));
      const d=line?0:clamp(v*1.38,0,1), fade=line?0:ease(.72,1,v);
      const seam=(upper?(chibi?.011:.007):.002)*(.16+.84*h);
      const y0=centerY(q);
      function at(w){
        const swept=mix(w,k*h*1.217,d);
        const y=y0+b*mix(swept,outer,fade)+(line?k*(v-.36)*seam:0);
        const z=globe(q,swept)+.0072+(line?.0015:0);
        const skinZ=zAt(x,y0+outer*b)-.002;
        return [y,mix(z,skinZ,fade)+.001*sin(v*PI)*(line?.32:1)];
      }
      const [y,z]=at(rest);
      function move(key,w){
        const [dy,dz]=at(w);
        delta(key+side,0,dy-y,dz-z);
      }
      move('eyeBlink',close);
      move('eyeWide',rest+(upper?.128:-.151)*h);
      move('eyeSquint',rest+(upper?-.56:.60)*h);
      // Vertical ocular following: levator on up-gaze, lid descent on down-gaze.
      move('eyeLookUp',rest+(upper?.092:.024)*h);
      move('eyeLookDown',rest-(upper?.23:.063)*h);
      move('cheekSquint',rest+(upper?-.036:.185)*h);
      const c=line?(upper?lash:lidShade.clone().multiplyScalar(.57)):skin.clone().lerp(lidShade,(1-v)*.19);
      return [x,y,z,c];
    }
    const suffix=(upper?'Upper':'Lower')+side;
    const lidMesh=surface('Lid'+suffix,paint.matte,n,10,(u,v,d)=>lid(u,v,d,false),!upper);
    // Across the orbital fold, blend shading normals into the surrounding
    // cheek. The fold remains a moving, occluding surface (no alpha mask).
    const {position:P,normal:N,uv}=lidMesh.geometry.attributes;
    const tangent=new T.Vector3(),normal=new T.Vector3();
    const e=.004;
    for(let i=0;i<P.count;i++){
      const x=P.getX(i),y=P.getY(i);
      tangent.set(zAt(x-e,y)-zAt(x+e,y),zAt(x,y-e)-zAt(x,y+e),2*e).normalize();
      normal.fromBufferAttribute(N,i).lerp(tangent,.57+.43*ease(.1,.83,uv.getY(i))).normalize();
      N.setXYZ(i,normal.x,normal.y,normal.z);
    }
    surface('Rim'+suffix,paint.matte,n,2,(u,v,d)=>lid(u,v,d,true),!upper);
  }
  surface('Brow'+side,paint.matte,n,6,(u,v,delta)=>{
    const t=2*u-1,q=t*s,w=2*v-1;
    const x=cx+a*t*1.12;
    const arch=(.006+.023*browArch)*(1-(q-.15)**2);
    const thickness=clamp(a*.117,.006,.014)*pow(max(0,1-q*q),.48)*(1-.41*q);
    const y=browY+arch+q*lean*s-.008*q+thickness*w;
    const z=zAt(x,y)+.002+thickness*(1-.60*w*w);
    function lift(key,dx,dy){delta(key,dx,dy,zAt(x+dx,y+dy)-zAt(x,y))}
    lift('browInnerUp',-s*.007*(1-q)*.5,.052*ease(.83,-1,q));
    lift('browDown'+side,-s*.009,-.046*ease(.81,-1,q));
    lift('browOuterUp'+side,s*.004,.061*ease(-1,.9,q));
    const c=hair.clone().lerp(lash,.3).multiplyScalar(1+.21*w);
    return [x,y,z,c];
  });
}


// A common labial curve drives both vermilion rims, the oral lining and
// teeth. Shape trajectories are expressed at this head's commissures and
// projected back onto its sculpted surface rather than transferred by index.
function makeMouth(ctx){
  const {surface,n,shape,m,paint,T,skin}=ctx;
  const {mouthWidth:width,mouthY,real,chibi}=m;
  const {zAt,opening,jawWeight}=shape;
  const lip=ctx.lip??skin.clone().lerp(new T.Color('#a53636'),real?.48:chibi?.29:.37);
  const cavity=new T.Color(chibi?'#371d2a':'#441427'), tooth=new T.Color('#fff2dc');
  const tongue=new T.Color('#df5b65');
  const radius=width*.5;
  const halfGap=real?.0036:chibi?.0063:.0049;
  const thickness=clamp(radius*.091,real?.012:.006,real?.021:.013);
  function point(q,p,delta,tag,surf=0){
    // q spans from actor's right to left. p=0 touches upper edge; 1 lower.
    const x=radius*q, ax=abs(q), span=pow(max(0,1-q*q),.68);
    const cupid=.0017*gauss((ax-.25)/.16);
    const y=mouthY+.004*q*q+cupid+(1-p*2)*halfGap*span;
    const ridge=sin(PI*surf)*thickness;
    const k=tag==='upper'?1:tag==='lower'?-1:0;
    const h=k*surf*thickness*span*(k>0?.95+cupid*110:1.15);
    const yy=y+h;
    const base=zAt(x,yy);
    const tip=tag==='tongue', teeth=tag==='teeth';
    const lipLift=k?(ridge*.61+.007*(1-surf)-.012*surf)*span:0;
    const layer=teeth?-.0025:tip?-.003:0;
    const z=base+.012+lipLift+layer;
    const f=1-surf*.48;
    const jaw=p*span+.23*(1-span);
    const corner=pow(ax,1.64), openGain=.75+.25*width/.25;
    const jawDy=-opening*(jaw-.05*span)*openGain;
    const jw=jawWeight(yy);
    // Transform lower-face points with the moving mandible; the teeth
    // become visible as the interlabial aperture opens.
    const projected=(dx,dy)=>zAt(x+dx,clamp(yy+dy,-.483,.38))-base;
    function move(key,dx,dy,dz){
      delta(key,dx,dy,projected(dx,dy)+dz);
    }
    delta('jawOpen',0,jawDy,projected(0,jawDy+opening*.68*jw)-.027*jw+(tip||teeth?.019:0));
    delta('jawForward',0,-.005*jw,.043*jw);
    delta('jawLeft',.048*jw,0,-.003*jw);
    delta('jawRight',-.048*jw,0,-.003*jw);
    move('mouthFunnel',-.353*x,span*(.015-.041*p)*f,.03*span*f);
    move('mouthPucker',-.415*x,span*(.004-.006*p)*f,.044*span*f);
    move('mouthClose',0,span*((p*2-1)*halfGap*.93-h*.28),-.002*span);
    move('mouthLeft',.043*f,0,.002*span);
    move('mouthRight',-.043*f,0,.002*span);
    move('mouthRollLower',0,p*span*(.006-h*.51),-.012*p*span);
    move('mouthRollUpper',0,(1-p)*span*(-.004-h*.51),-.011*(1-p)*span);
    move('mouthShrugLower',0,span*(.014+.005*p),.01*p*span);
    move('mouthShrugUpper',0,span*(.019-.007*p),.014*(1-p)*span);
    for(const s of [-1,1]){
      const side=s>0?'Left':'Right', w=ease(-.24,.24,q*s),own=q*s>0?1:0;
      const stretch=own*ax;
      const rise=(chibi?.054:.041)*corner+.003*span*(.58-p);
      const expose=(tip||teeth)?.001*span:0;
      move('mouthSmile'+side,s*stretch*radius*.215,w*rise,w*(expose+.009*span+.003*corner));
      move('mouthFrown'+side,s*stretch*.009,-.041*corner*w,-.003*corner*w);
      move('mouthDimple'+side,s*stretch*.011,.008*corner*w,-.009*corner*w);
      move('mouthStretch'+side,s*stretch*.038,span*w*(.002-.008*p),-.002*stretch);
      move('mouthPress'+side,-s*stretch*.008,w*span*((p*2-1)*.0025-.36*h),-.005*span*w);
      move('mouthLowerDown'+side,s*stretch*.003,-.032*w*p*span,w*p*(.006+expose));
      move('mouthUpperUp'+side,s*stretch*.004,.028*w*(1-p)*span,w*(1-p)*(.006+expose));
      move('noseSneer'+side,0,.012*w*(1-p)*span,.004*w*(1-p)*span);
    }
    if(tip)move('tongueOut',0,-.039*(p-.38)*span,.066*span*(.43+.57*p));
    return [x,yy,z];
  }
  surface('OralLining',paint.oral,n,6,(u,v,d)=>{
    const q=2*u-1;
    return [...point(q,1-v,d,'inside'),cavity.clone().multiplyScalar(1.24-.48*v-.24*abs(q))];
  });
  surface('Teeth',paint.oral,n,4,(u,v,d)=>{
    const q=(2*u-1)*.801;
    const p=.047+(1-v)*(.21-.096*q*q+.012*cos(20*q));
    return [...point(q,p,d,'teeth'),tooth.clone().multiplyScalar(.96-.25*q*q-.18*v)];
  });
  surface('Tongue',paint.oral,n,6,(u,v,d)=>{
    const q=(2*u-1)*.687;
    const p=.99-v*.32*sqrt(max(0,1-(q/.687)**2));
    return [...point(q,p,d,'tongue'),tongue.clone().multiplyScalar(.76+.28*v-.08*gauss(q/.086))];
  });
  for(const upper of [true,false]){
    surface(upper?'UpperLip':'LowerLip',paint.oral,n,6,(u,v,d)=>{
      const c=lip.clone().multiplyScalar(upper?.79:.98).lerp(skin,ease(.46,1,v));
      return [...point(2*u-1,upper?0:1,d,upper?'upper':'lower',v),c];
    },!upper);
  }
}

/** Soft expression cue from observed front smile and gap; not emotion recognition. */
export function identityReferenceExpression(input={}){
  const p=input.profile??input,s=value(p.face?.smile,0,0,1);
  const opening=value(p.face?.mouthOpen,0,0,.18),jaw=value((opening-.009)*6.5,0,0,.58);
  return {mouthSmileLeft:s,mouthSmileRight:s,cheekSquintLeft:s*.44,cheekSquintRight:s*.44,
    eyeSquintLeft:s*.09,eyeSquintRight:s*.09,jawOpen:jaw};
}

export function makeIdentityHead(THREE,input={}, {quality='medium'}={}){
  const T=THREE,group=new T.Group();
  const profile=input.profile??input,face=profile.face??{};
  const palette=profile.palette??input.palette??{};
  const m=identityHeadMetrics(input),shape=headForm(m);
  const color=(hex,fallback)=>new T.Color(typeof hex==='string'&&/^#[a-f0-9]{6}$/i.test(hex)?hex:fallback);
  function create(name,roughness){
    const mat=new T.MeshStandardMaterial({vertexColors:true,roughness,metalness:0,side:T.DoubleSide});
    mat.name='Identity_'+name;return mat;
  }
  const matte=create('Skin',.69),gloss=create('Eye',.245),oral=create('Mouth',.53);
  const light=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide});
  light.name='Identity_Catchlight';
  const paint={matte,gloss,oral,light,white:new T.Color(0xffffff),rose:new T.Color('#ffad9c')};
  const n=({low:12,medium:20,high:28,ultra:40})[quality]??20;
  const ctx={T,m,shape,n,paint,surface:surfaceFactory(T,group),
    hair:color(palette.hair,'#2f2124'),iris:color(face.irisColor??palette.eyes,'#604233'),
    skin:color(palette.skin,'#f4be97'),lip:face.lipColor?color(face.lipColor,'#bd6b61'):null};
  group.name='IdentityHead';
  makeSkin(ctx);makeEye(ctx,-1);makeEye(ctx,1);makeMouth(ctx);
  const active=new Set();
  const brow=create('Brow',.73),irisMat=create('Iris',.256);
  for(const node of group.children){
    if(/^Identity_(Skin|Ear|Lid)/.test(node.name))node.userData.slot='skin';
    if(/^Identity_(Brow|Rim)/.test(node.name))node.material=brow;
    if(/^Identity_Iris/.test(node.name)){node.userData.slot='eyes';node.material=irisMat}
    for(const k of Object.keys(node.morphTargetDictionary??{}))active.add(k);
  }
  group.userData={shape:'measured-contours/1',channels:[...active].sort(),g4Deltas:false,
    depth:profile.evidence?.depth==='side-silhouette'?'side-envelope':'inferred',
    internals:'procedural',referenceSmile:value(face.smile,0,0,1)};
  return group;
}
