// Browser-only inverse styling. Every surface below is generated in this
// character's bind frame; no GLB vertices, texture snapshots or G4 cage.
// Hairline, garment families and swatches are estimates. Backs, lining,
// laces and cuts are design completions, not measured surfaces.
import {lockPhase} from './generation-settings.mjs';
import { identityHeadMetrics } from './identity-head.mjs';
const {sin,cos,PI,pow,abs,max,min,sqrt}=Math, TAU=2*PI;
const clamp=(v,a=0,b=1)=>min(b,max(a,v));
const finite=(v,d,a=0,b=1)=>Number.isFinite(v)?clamp(v,a,b):d;
const mix=(a,b,t)=>a+(b-a)*t;
const ease=t=>t*t*(3-2*t);
const smooth=(a,b,u)=>ease(clamp((u-a)/(b-a)));
const superpow=(x,e)=>Math.sign(x)*pow(abs(x),e);
const hex=(v,d)=>typeof v==='string'&&/^#[a-f0-9]{6}$/i.test(v)?v:d;
const level=q=>({low:0,medium:1,high:2,ultra:3}[String(q).toLowerCase()]??1);
function unpack(input) {
  const p=input.profile??input;
  return {...p,palette:input.palette??p.palette??{},features:input.features??p.features??{}};
}

// Batch independent lofts of one editable part, avoiding a draw call per
// strand, seam or fold. Radial direction × longitudinal direction is outward.
class Shell {
  constructor(T,res) {
    this.T=T;this.res=res;
    this.p=[];this.c=[];this.index=[];this.colors=new Map();
  }
  color(code){
    if(!this.colors.has(code)) this.colors.set(code,new this.T.Color(code));
    return this.colors.get(code);
  }
  vertex(pos,color,shade=1) {
    this.p.push(...pos);
    const {r,g,b}=this.color(color);
    this.c.push(clamp(r*shade),clamp(g*shade),clamp(b*shade));
  }
  loft(count,radial,point,color,shade=()=>1,cap=true){
    const start=this.p.length/3;
    for(let i=0;i<=count;i++){
      const t=i/count;
      for(let j=0;j<radial;j++){
        const a=TAU*j/radial;
        this.vertex(point(t,a,i,j),typeof color==='function'?color(t,a,i,j):color,shade(t,a,i,j));
        if(i===0) continue;
        const k=start+(i-1)*radial+j, n=start+(i-1)*radial+(j+1)%radial;
        this.index.push(k,n,k+radial,n,n+radial,k+radial);
      }
    }
    if(!cap)return;
    for(const end of [0,count]){
      const base=start+end*radial,center=this.p.length/3,xyz=[0,0,0],c=[0,0,0];
      for(let j=0;j<radial;j++){
        const l=base+j, n=base+(j+1)%radial;
        if(end)this.index.push(center,l,n);else this.index.push(center,n,l);
        for(let k=0;k<3;k++){
          xyz[k]+=this.p[l*3+k]/radial;
          c[k]+=this.c[l*3+k]/radial;
        }
      }
      this.p.push(...xyz);this.c.push(...c);
    }
  }
  // Swept elliptical ribbon or piping following a measured arc. Reproject
  // the reference direction each ring to avoid accumulating orientation drift.
  trim(points,radius,color,normal=[0,0,1],thickness=radius,segments,radial){
    const {Vector3,CatmullRomCurve3}=this.T;
    const path=new CatmullRomCurve3(points.map(p=>new Vector3(...p)));
    const ref=new Vector3(...normal),u=new Vector3(),v=new Vector3();
    let center;
    this.loft(segments??(points.length-1)*(2+this.res),radial??(4+this.res*2),(t,a,i,j)=>{
      if(!j){
        center=path.getPoint(t);
        const tangent=path.getTangent(t);
        u.crossVectors(tangent,ref);
        if(u.lengthSq()<1e-8)u.crossVectors(tangent,new Vector3(0,1,0));
        u.normalize();v.crossVectors(u,tangent);
      }
      return center.clone().addScaledVector(u,radius*sin(a)).addScaledVector(v,thickness*cos(a)).toArray();
    },color);
  }
  finish(parent,name,slot,rig=null,selector=null,roughness=.78) {
    const T=this.T,g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(this.p,3));
    g.setAttribute('color',new T.Float32BufferAttribute(this.c,3));
    g.setIndex(this.index);g.computeVertexNormals();
    const mat=new T.MeshStandardMaterial({vertexColors:true,roughness,side:T.DoubleSide});
    mat.name=name;
    let mesh;
    if(rig){
      const weights=[],indices=[];
      const ids=new Map([...rig.bones].map(([k,b])=>[k,rig.skeleton.bones.indexOf(b)]));
      for(let n=0;n<this.p.length;n+=3){
        const [a,b,t=0]=selector(this.p[n],this.p[n+1],this.p[n+2]);
        const ida=ids.get(a),idb=ids.get(b??a);
        if(!(ida>=0&&idb>=0))throw Error('Missing apparel joint: '+a+' / '+b);
        indices.push(ida,idb,0,0);weights.push(1-t,t,0,0);
      }
      g.setAttribute('skinIndex',new T.Uint16BufferAttribute(indices,4));
      g.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4));
      mesh=new T.SkinnedMesh(g,mat);
      mesh.bind(rig.skeleton,new T.Matrix4());
      // Culling bounds at rest cannot represent a raised sleeve or a lunge.
      mesh.frustumCulled=false;
    }else mesh=new T.Mesh(g,mat);
    mesh.userData={slot,source:'profile-loft',interior:'inferred',rear:'inferred'};
    mesh.name=name;
    mesh.castShadow=mesh.receiveShadow=true;
    parent.add(mesh);
    return mesh;
  }
}

// Observed arc from frontal hair/skin transitions. Coordinates are fractions
// of the visible head, not measured hidden 3D hair. Unknown sample locations
// keep the old tapered silhouette; interpolation never invents a side/back.
export function sampleForeheadCurve(values,x){
  if(!Array.isArray(values)||values.length!==7||abs(x)>.324)return null;
  const observed=v=>Number.isFinite(v)&&v>=.12&&v<=.56;
  if(values.filter(observed).length<4||!observed(values[3])||!values.slice(0,3).some(observed)||!values.slice(4).some(observed))return null;
  const u=clamp(3+10*x,0,6),a=Math.floor(u),b=Math.ceil(u),k=u-a;
  if(a===b)return observed(values[a])?values[a]:null;
  if(observed(values[a])&&observed(values[b]))return mix(values[a],values[b],k);
  // A masked cell contributes no guessed target; feather that sample later.
  if(k<.35&&observed(values[a]))return values[a];
  if(k>.65&&observed(values[b]))return values[b];
  return null;
}

// +Y up, +Z front, chin -.5, skull crown .5. Only the head's parent
// carries scale and pose. The part, temple falloff and nape are continuous
// functions of the hair measurements, not a short/long asset selection.
export function makeIdentityHair(T,input,{quality='medium',metrics,seed=0}={}){
  const p=unpack(input),h=p.hair??{},res=level(quality);
  const group=new T.Group();group.name='IdentityHair';
  const phase=lockPhase(seed);
  const length=finite(h.length,.24),fringe=finite(h.fringe,.4),volume=finite(h.volume,.46);
  const curl=finite(h.curl,.18),part=finite(h.part,.43),sidePart=(part-.5)*1.54;
  const ink=hex(p.palette.hair,'#30272a');
  const {radiusX:rx,radiusZ:rz,browY:brow,eyeY:eye,eyeHeight}=metrics??identityHeadMetrics(input);
  const eyeTop=eye+.5*eyeHeight;
  const scallop=a=>.012*sin(7*a+part*4)+.006*sin(11*a);
  function observedTip(a){
    if(cos(a)<.68)return null;
    const x=.458*sin(a);
    const y=sampleForeheadCurve(h.foreheadProfile,x);
    if(y===null)return null;
    const strength=smooth(.305,.324,abs(x))*.44;
    const fringeDelta=fringe-finite(h.observedFringe,fringe);
    return {weight:1-strength,y:max(eyeTop+.019,.5-y-.151*fringeDelta)};
  }
  const edges=a=>{
    const front=cos(a),temple=1-smooth(.24,.67,front),nape=1-smooth(-.44,.03,front);
    const bang=max(brow+.067,.25-fringe*.106)+.052*Math.exp(-((sin(a)-sidePart)**2)/.047);
    const tip=observedTip(a);
    const inferred=mix(bang,-.018-.085*length,temple)-nape*(.153+.1*length)+scallop(a);
    return clamp(tip?mix(inferred,tip.y+.018,tip.weight*.87):inferred,-.39,.41);
  };
  const fall=smooth(.208,.557,length);
  // Invert the image-side length descriptor to a vertical stop expressed
  // in head heights. Below the ears a bob flares out rather than hugging
  // the chin or continuing as dangling hair filaments.
  const nape=a=>{
    const edge=edges(a),target=clamp(.25-1.56*length,-1.3,-.202);
    const shape=target-.048*cos(a)+.017*sin(7*a+part)+.012*cos(4*a);
    return mix(edge,min(shape,edge),smooth(.53,.065,cos(a))*smooth(.19,.435,length));
  };
  // Armature-independent, elliptical cranium, then a freely hanging curtain
  // past the temples; a lightly flared rim gives volume at bob length.
  function envelope(a,y,air=0){
    const lower=smooth(-.04,-.56,y)*fall;
    const phi=clamp(y,-.49,.49999);
    const lobe=pow(max(1e-6,1-4*phi*phi),.47);
    const r=mix(lobe,max(lobe,1.031+.012*sin(5*y)),lower);
    const puff=.025+.096*volume+.012*sin(a*6+3*phi)*volume;
    const drape=.202*fall*smooth(-.069,-.489,y);
    const radial=r*(1+puff)+drape+air;
    return [rx*radial*sin(a), y+.058*volume*smooth(.03,.49,y),rz*radial*cos(a)-.012];
  }
  const under=new Shell(T,res);
  under.loft([8,12,16,23][res],[26,42,60,88][res],(t,a)=>{
    const edge=nape(a);
    const y=.5*Math.sin(mix(Math.asin(2*max(-.495,edge)),1.568,t))+(min(0,edge+.495))*(1-t)**2;
    return envelope(a,y,-.011*pow(1-t,5));
  },ink,(t,a)=>.66+t*.35+.03*cos(a*16),false);
  under.finish(group,'IdentityHair_Base','hair',null,null,.62);
  const locks=new Shell(T,res);
  // Tapered, flattened locks follow the scalp rather than converging on the
  // center of the head. Angular flow breaks bilateral symmetry at the part.
  function lock(a,k,layer,n){
    const f=cos(a),front=smooth(.1,.76,f);
    const wave=sin(2.731*k+layer*4.76+part+phase),interleave=cos(7.21*k+curl*3-phase);
    const spread=TAU/n*(.793+.194*wave);
    const sweep=clamp((sin(a)-sidePart)*2,-1,1);
    const drop=(.052+.037*wave+.022*interleave)*(.65+fringe)*(.407+.66*front);
    const tip=observedTip(a);
    const old=nape(a)-drop;
    // Two sculpted layers retain a little irregularity, while their visible
    // fringe endpoints follow the subject's asymmetric line rather than
    // the same angular teeth on every head.
    const edge=tip?mix(old,tip.y+.010*wave,tip.weight*.89):old;
    const guard=max(eyeTop+.019,brow-.026);
    const stop=mix(edge,max(guard,edge),smooth(.48,.79,f));
    const end=layer===1?mix(stop,.45,.46+.095*wave):stop;
    const start=layer===1?.495:.405+.051*wave;
    const samples=[7,11,15,20][res],radial=[5,8,10,14][res];
    locks.loft(samples,radial,(t,b)=>{
      const taper=(.043+.96*pow(max(0,sin(PI*pow(t,.83))),.7))*(1-.36*t)+.23*fall*(1-front)*smooth(.67,.98,t);
      const wander=.041*wave*t+curl*(.071*sin(7*t+wave)*t+.085*sin(10*t+interleave)*fall*t);
      const arc=(.182+.253*fringe)*sweep*front;
      const angle=a+wander+arc*(t-.59)+.064*sin(k+3*t)*(t-.4)+.047*sin(5*t+k);
      const theta=angle+spread*sin(b)*taper;
      const q=1-cos(PI*.5*t);
      const y=mix(start,end,q*.58+t*.42)+.021*fall*sin(b)*smooth(.67,.98,t);
      const crown=(.017+volume*(layer===1?.061:.042))*sin(PI*t);
      const depth=(.033+.054*volume)*(layer===1?1.29:1)*taper*(cos(b)+.042*cos(5*b+wave));
      const poof=(.012+.109*volume)*sin(PI*t)+.038*curl*wave*t+.042*fall*smooth(.45,.98,t);
      const tip=(.024*front+.01)*smooth(.51,1,t);
      const v=envelope(theta,y,depth+poof+tip+(layer===1?.025:0));
      v[1]+=crown+depth*.165*smooth(.2,.5,y)+.017*volume*wave+
        .012*sin(3*theta+part*5)*smooth(.26,.48,y);
      v[2]+=.04*fringe*front*front*sin(PI*t*.77);
      return v;
    },ink,(t,b)=>.92+.105*wave+.24*max(0,cos(b))+.127*sin(PI*t)+.078*cos(3*b+wave),true);
  }
  for(let layer=0;layer<2;layer++){
    const n=[18,22,26,31][res]+Math.round(curl*6+volume*4)-layer*3;
    for(let k=0;k<n;k++){
      const a=TAU*(k+.34*layer+.091*sin(k*73.04+part+phase))/n;
      lock(a,k,layer,n);
    }
  }
  locks.finish(group,'IdentityHair_Locks','hair',null,null,.51);
  return group;
}

function segmentAt(points,t) {
  const index=points.findIndex(row=>row[0]>=t);
  if(index===0)return points[0].slice(1);
  if(index===-1)return points.at(-1).slice(1);
  const a=points[index-1], b=points[index], u=(t-a[0])/(b[0]-a[0]);
  return a.slice(1).map((v,i)=>mix(v,b[i+1],u));
}
function torsoWeight(P) {
  const joints=['Hips','Spine','Spine1','Spine2'],stations=joints.map(name=>P(name).y);
  return (x,y)=>{
    if(y<=stations[0])return [joints[0]];
    for(let i=1;i<stations.length;i++)if(y<=stations[i]){
      return [joints[i-1],joints[i],smooth(stations[i-1],stations[i],y)];
    }
    return [joints.at(-1)];
  };
}

const validScale=v=>Number.isFinite(v)&&v>=.82&&v<=1.23;
// Fit only the portion of the front outline the measurements actually
// cover. A missing row decays gently to the previous tailoring prior.
export function torsoWidthAt(profile,y){
  if(!Array.isArray(profile)||profile.length!==5||profile.filter(validScale).length<3||y<0||y>1)return 1;
  const knots=[0,.2,.35,.5,.65,.8,1];
  const scales=[1,...profile.map(x=>validScale(x)?x:1),1];
  const j=knots.findIndex(t=>t>=y);
  if(j<=0)return 1;
  return mix(scales[j-1],scales[j],smooth(knots[j-1],knots[j],y));
}
const sleeveLengthFor=(c,top,side)=>{
  const measured=c.sleeveBySide?.[side.toLowerCase()];
  if(Number.isFinite(measured)&&measured>=.17&&measured<=1)return {value:measured,fromReference:true};
  const short=top==='shirt'||top==='tee';
  // Never copy a visible opposite sleeve onto an occluded arm. Category
  // design prior stays separate from measured cuff position in the mesh.
  const prior=c.sleeveBySide?undefined:c.sleeveLength;
  return {value:short?finite(prior,.36,.22,.53):finite(prior,.951,.77,1),fromReference:false};
};
const tintOf=(c,kind,fallback)=>hex(c.garmentColors?.[kind],fallback);

function makeFoldedHood(ctx,color,trim){
  const {T,res,R,group,rig,torso,c,s,clav,depth}=ctx;
  // A separate folded garment part, not a collar texture. The loft rolls
  // back down into a recessed lined opening instead of capping the bowl.
  const shape=new Shell(T,res);
  const scaleY=finite(c.hoodHeightScale,1,.83,1.20);
  const scaleZ=finite(c.hoodDepthScale,1,.84,1.21);
  const frame=t=>segmentAt([
    [0,.085,.076,-.646,-.592], [.11,.341,.190,-.581,-.646],
    [.28,.579,.298,-.333,-.631], [.46,.744,.357,-.070,-.588],
    [.63,.755,.325,.184,-.513], [.72,.664,.277,.308,-.460],
    [.78,.618,.245,.301,-.458], [.84,.579,.216,.246,-.465],
    [.94,.466,.171,.038,-.546], [1,.150,.070,-.349,-.598]
  ],t);
  function point(t,a,lip=0){
    const [w,z,y,centre]=frame(t);
    const fold=.036*sin(4*a-.5)+.018*sin(7*a+2*t);
    const q=.076*max(0,-cos(a))-.110*max(0,cos(a));
    return [s*sin(a)*(w+lip)*(1+fold),
      clav+s*(y*scaleY+q*smooth(.17,.64,t)+.043*sin(3*a)*sin(PI*t)),
      s*depth*(centre+(z+lip)*cos(a))*scaleZ];
  }
  shape.loft(16+res*6,R*2,(t,a)=>point(t,a),t=>t<.792?color:trim,(t,a)=>
    t<.792?.86+.13*cos(a)*cos(a)+.085*t:.65+.12*(1-smooth(.84,1,t)),false);
  const piping=Array.from({length:25},(_,i)=>point(.743,TAU*i/24,.010));
  shape.trim(piping,s*.022,trim,[0,1,0],s*.018,25+res*6);
  // Two stitch reliefs belong to the hood panel, not the present body pose.
  for(const a of [-1.22,1.22]){
    const points=Array.from({length:9},(_,i)=>point(.16+i*.071,a,.009));
    shape.trim(points,s*.0095,trim,[-sin(a),0,cos(a)],s*.006,12+res*4);
  }
  const o=shape.finish(group,'Identity_Hood','shirt',rig,torso,.82);
  o.userData.garmentRegion='hood';
  o.userData.shape='folded hood / rolled rim / recessed lining';
  o.userData.visibleReference='front shoulder collar; rear construction inferred';
}
// Construct the torso, hems and fold ridges in the same space. Accessory
// paths query this underlying surface too, instead of floating in one plane.
function upper(ctx,create=true) {
  const {T,res,R,group,rig,top,P,torso,pal,c,s,h,hip,clav,depth}=ctx;
  const hoodie=top==='hoodie', jacket=top==='jacket', bulky=hoodie||jacket;
  const shirt=tintOf(c,'torso',hex(pal.shirt,'#46a8a9')),blocks=c.colorBlocks??[];
  const hood=tintOf(c,'hood',hex(blocks[2],shirt)),trim=hex(blocks[3],hood);
  const waistDye=tintOf(c,'waistband',bulky?trim:shirt);
  const hem=hip-.126*s, collar=clav+.249*s, height=collar-hem;
  const width=finite(c.hemWidth,.5),shirtWidth=finite(c.shirtWidthScale,1,.87,1.21);
  const lowX=max(h*1.226,s*(.92+.12*width)), lowZ=max(h*.634*max(depth,.98),s*.54*depth);
  const shell=new Shell(T,res);
  function station(t){
    const [x,z]=segmentAt([
      [0,lowX*.964,lowZ],[.047,lowX,lowZ*1.026],[.12,lowX*1.046,lowZ*1.104],
      [.36,max(lowX*.91,s*.897),max(s*.542*depth,lowZ*.935)],
      [.66,s*.995,s*.59*depth],[.837,s*1.097,s*.60*depth],
      [.914,s*1.071,s*.578*depth],[.96,s*.933,s*.498*depth],
      [1,s*.38,s*.345*depth]
    ],t);
    // The lower shirt width can follow a source silhouette, but collar and
    // shoulder remain attached to the fitted rig. For narrow garments keep
    // a conservative allowance around the skinned torso instead of slicing it.
    const fit=mix(shirtWidth,1,smooth(.68,.94,t))*torsoWidthAt(c.torsoWidthProfile,1-t);
    const clearance=.84*s*smooth(0,.36,t)*(1-smooth(.91,1,t));
    return [(fit===1?x:max(clearance,x*fit))*(bulky?1.059:1),z*(bulky?1.11:1)];
  }
  function front(x,y,offset=0){
    const t=clamp((y-hem)/height),[rx,rz]=station(t);
    return rz*sqrt(max(.017,1-(x/rx)**2))+offset*s-.006*(1-t);
  }
  if(!create)return {hem,collar,height,front};
  function chest(t,a){
    const [sx,sz]=station(t),wave=.021*cos(7*a+1.46*sin(7*t))+.012*sin(13*a+t*4);
    const folds=wave*(.71+.3*sin(11*t))+.019*sin(29*t+sin(5*a)*1.7)*(bulky?1:.46);
    const neckDrop=.049*height*max(0,cos(a))*smooth(.86,1,t);
    return [sin(a)*sx*(1+folds),hem+height*t-neckDrop+.012*s*sin(5*a)*(1-t),cos(a)*sz*(1+folds)-.006*(1-t)];
  }
  shell.loft(12+res*6,R*2,chest,shirt,(t,a)=>(t<.074?.81:1)*(.94+.027*cos(7*a+3*t)+.04*t));
  // Ribs on the turned-up waist.
  shell.loft(3,R*2,(t,a)=>{
    const v=chest(.06*t,a);v[0]*=1.019;v[2]*=1.023;return v;
  },waistDye,(t,a)=>.84+.042*cos(a*R));
  const neck=[];
  for(let i=0;i<=22;i++) {
    const a=TAU*i/22;
    neck.push([s*.418*sin(a),collar+.026*s-max(0,cos(a))*.073*height,s*.372*depth*cos(a)]);
  }
  shell.trim(neck,.051*s,hood,[0,1,0],.048*s,22+res*8);
  if(hoodie){
    // Drawstrings and shoulder seam remain with the front torso when
    // the separately skinned hood rim moves in a pose.
    for(const sign of [-1,1]){
      const tie=[[-.76,.056,-.53],[-.66,.235,-.32],[-.51,.258,.074],[-.39,.178,.348],[-.26,.066,.485],[-.036,-.066,.651]];
      shell.trim(tie.map(([x,y,z])=>[-x*s*sign,clav+s*y,z*s*depth]),s*.083,hood,[1,0,0],.069*s);
      const cord=[[.238,.856],[.217,.787],[.258,.728],[.24,sign===1?.56:.602]].map(([a,b])=>{
        const x=a*sign*s,y=hem+b*height;
        return [x,y,front(x,y,.068)];
      });
      shell.trim(cord,.017*s,'#fff2db');
      const [x,y,z]=cord.at(-1);
      shell.trim([[x,y+.048*s,z],[x,y-.011*s,z]],.021*s,'#eec592');
    }
    const pocket=(q,v,offset)=>{
      const width=mix(.62,.367,v);
      const x=s*width*q, y=hem+height*(.097+.287*v);
      return [x,y,front(x,y,offset+.026*(1-q*q))];
    };
    // Thin double skin including returned back; topology tapers at the welts.
    shell.loft(5+res*3,R,(t,a)=>pocket(sin(a),t,.044+.018*cos(a)),shirt,()=>.934);
    for(const sign of [-1,1]){
      shell.trim([0,.35,.65,1].map(t=>pocket(sign,t,.063)),s*.019,trim);
    }
  }else if(jacket){
    for(const sign of [-1,1]){
      const zip=[.03,.25,.48,.7,.84,.91].map(k=>{
        const x=s*sign*(.026+.187*smooth(.78,.93,k)),y=hem+height*k;
        return [x,y,front(x,y,.062)];
      });
      shell.trim(zip,.027*s,trim);
      shell.trim([[sign*.19*s,collar+.015*s,.454*s*depth],[sign*.323*s,collar-.056*s,.503*s*depth],
        [sign*.241*s,clav-.278*s,.665*s*depth]],.117*s,trim,[0,0,1],.038*s);
    }
  }
  const body=shell.finish(group,'Identity_'+top,'shirt',rig,torso);
  body.userData.garmentRegion='torso';
  body.userData.widthProfile=Array.isArray(c.torsoWidthProfile)&&c.torsoWidthProfile.length===5?c.torsoWidthProfile.map(x=>validScale(x)?x:null):null;
  for(const [sign,side] of [[1,'Left'],[-1,'Right']]){
    const arm=P(side+'Arm'),elbow=P(side+'ForeArm'),wrist=P(side+'Hand');
    const fill=tintOf(c,'sleeve'+side,hex(blocks[sign===1?0:1],shirt)),sleeve=new Shell(T,res);
    const cuff=tintOf(c,'cuff'+side,bulky?trim:fill);
    const measured=sleeveLengthFor(c,top,side),len=measured.value;
    const cap=-.385*s,reach=abs(wrist.x-arm.x)*len;
    const seam=abs((elbow.x-arm.x)/(wrist.x-arm.x));
    const sleevePoint=(u,a,rib=0)=>{
      const along=mix(cap,reach,u),v=clamp(along/abs(wrist.x-arm.x));
      const p=v<seam?arm.clone().lerp(elbow,v/seam):elbow.clone().lerp(wrist,(v-seam)/(1-seam));
      const gathered=bulky?.048:.012;
      const [radius]=segmentAt([[0,.134],[.094,.198+gathered],[.18,.229+gathered],[.29,.237+gathered],[.6,.193+gathered],
        [.86,.211+gathered],[.935,.17+gathered*.41],[1,.16+gathered*.265]],u);
      const short=reach/abs(wrist.x-arm.x)<.57;
      const wrinkle=.012*sin(6*a+u*4)+.015*sin(u*33+1.26*sin(a*3))*(bulky?1:.47);
      const r=s*(radius+(short?.087*u:0)+wrinkle+rib);
      return [arm.x+sign*along,p.y-sign*r*sin(a)-s*.013*(1-v),p.z+r*cos(a)];
    };
    sleeve.loft(11+res*7,R,(u,a)=>sleevePoint(u,a),
      u=>bulky&&blocks[4]&&u>.58&&u<.825?hex(blocks[4],fill):fill,(u,a)=>.94+.046*cos(4*a+u*4),false);
    // Rolled open cuff, no disk sealing the sleeve over the wearer's hand.
    sleeve.loft(7,R,(t,a)=>{
      const [u,rib]=segmentAt([[0,.919,.005],[.59,.989,.013],[.76,1,.009],
        [.90,1,-.006],[1,.982,-.009]],t);
      return sleevePoint(u,a,rib);
    },cuff,(t,a)=>.85+.064*cos(R*a*.5)-.19*smooth(.74,1,t),false);
    const armMesh=sleeve.finish(group,'Identity_'+side+'Sleeve','shirt',rig,(x)=>{
      const v=(x-arm.x)/(wrist.x-arm.x);
      if(v<0)return ['Spine2',side+'Arm',smooth(cap/abs(wrist.x-arm.x),0,v)];
      return [side+'Arm',side+'ForeArm',clamp((v-.31)/.42)];
    });
    armMesh.userData.garmentRegion=side.toLowerCase()+'-sleeve';
    armMesh.userData.lengthFromShoulder=len;
    armMesh.userData.lengthEvidence=measured.fromReference?'frontal-cuff':'category-prior';
  }
  if(hoodie)makeFoldedHood(ctx,hood,trim);
  return {hem,collar,height,front};
}

function lower(ctx){
  const {T,res,R,group,rig,P,pal,bottom,c,h,hip,depth}=ctx;
  const denim=bottom==='jeans', shorts=bottom==='shorts', skirt=bottom==='skirt';
  const dye=hex(pal.pants,'#486590'),waist=new Shell(T,res),slack=finite(c.hemWidth,.54);
  const knee=P('LeftLeg').y,low=skirt?mix(knee,hip,.036):hip-min(.31*h,(hip-knee)*.45);
  const trimRing=Math.ceil(R/8)*8;
  const pantWidth=finite(c.pantWidthScale,1,.82,1.27),waistWidth=mix(1,pantWidth,.42);
  const seatAngle=a=>[h*1.193*superpow(sin(a),.87)*waistWidth,h*.611*superpow(cos(a),.905)*max(depth,.98)-.006];
  const high=hip+h*.325;
  const hipPoint=(t,a)=>{
    if(!skirt){
      const [x,z]=seatAngle(a),r=1-.12*smooth(.24,1,t);
      return [x*r,mix(low,high,t),z*r];
    }
    const [x,z]=[1.09+.54*(1-t),.62+.286*(1-t)];
    const r=1+(skirt?.051*(1-t):.018)*cos(12*a+.34*t);
    return [h*x*r*sin(a)*mix(pantWidth,waistWidth,t),mix(low,high,t),h*z*r*cos(a)*max(depth,.946)-.006];
  };
  waist.loft(9+res*3,skirt?R*2:trimRing*1.5,hipPoint,dye,(t,a)=>.98-.084*t+.034*cos(12*a),skirt);
  waist.loft(3,R*2,(v,a)=>{
    const p=hipPoint(.863+v*.137,a);
    p[0]*=1.022;p[2]*=1.04;return p;
  },dye,()=>.73);
  if(skirt){waist.finish(group,'Identity_Skirt','pants',rig,()=>['Hips']);return;}
  for(const [sgn,side] of [[1,'Left'],[-1,'Right']]){
    const upper=P(side+'UpLeg'),joint=P(side+'Leg'),foot=P(side+'Foot');
    const cloth=waist;
    const start=shorts?mix(joint.y,upper.y,.115):foot.y-.048*h;
    const end=low;
    const center=y=>y>joint.y?joint.clone().lerp(upper,(y-joint.y)/(upper.y-joint.y)):
      foot.clone().lerp(joint,(y-foot.y)/(joint.y-foot.y));
    const legPoint=(t,a,lip=0)=>{
      const y=mix(start,end,t),q=center(y);
      const [radius]=segmentAt([[0,.405+slack*.082],[.054,.438+slack*.09],[.11,.49+slack*.096],
        [.35,.468+slack*.065],[.57,.481+slack*.047],[.84,.557],[1,.542]],t);
      const crease=.014*sin(6*a+1.43*t)+(.022*sin((end-start)*t*15/h+2*sin(2*a))+.014*sin((end-start)*t*22/h-3*cos(a)))*(1-t)**1.7;
      const r=h*(radius+(shorts?.051:denim?.031:.012)+lip+crease);
      // Split a single waist loop into two mirrored 270-degree thigh arcs.
      // The remaining quarter of each ring runs along a shared crotch
      // saddle. Exact seam welding below gives both legs the same normals
      // and skin weights where they meet.
      const angle=(a*sgn+PI/4+TAU)%TAU,outer=angle<=1.5*PI+1e-7;
      const arc=outer?min(PI,angle/1.5):PI;
      const [dx,dz]=seatAngle(arc),inner=clamp((angle-PI*1.5)/(.5*PI));
      const sx=outer?sgn*dx:0,sz=outer?dz:mix(seatAngle(PI)[1],seatAngle(0)[1],inner);
      const u=smooth(max(.38,1-.61*h/max(end-start,.01)),1,t);
      // Keep thickness and knee position; width acts on the cross-section,
      // not the centres. A narrow cut preserves room for the underlying leg.
      const skinR=mix(.43,.48,smooth(.42,1,t));
      const rw=pantWidth===1?r:max(h*(skinR+.013),r*pantWidth);
      return [mix(q.x+rw*sin(a),sx,u),y-(outer?0:.088*h*sin(inner*PI)*u),mix(q.z+r*.994*cos(a),sz,u)];
    };
    cloth.loft(15+res*7,trimRing,(t,a)=>legPoint(t,a),dye,(t,a)=>.941+.047*cos(a)+.023*sin(6*a+t*7),false);
    cloth.loft(4,R,(u,a)=>legPoint(u*.055,a,.022),dye,()=>denim?1.325:.87);
    if(denim||res>0){
      const seam=Array.from({length:12},(_,i)=>legPoint(.052+i*.867/11,sgn*1.422,.007));
      cloth.trim(seam,h*.012,denim?'#cdac73':dye,[1,0,0],h*.006,13+res*5);
      const welt=Array.from({length:7},(_,i)=>legPoint(.9-.205*i/6,sgn*(.09+.95*i/6),.014));
      cloth.trim(welt,h*.019,dye);
      if(denim){
        const rear=[[.72,.22],[.702,-.24],[.764,-.58],[.912,-.61],[.922,.39],[.77,.404],[.72,.22]];
        cloth.trim(rear.map(([t,r])=>legPoint(t,PI+r*sgn,.012)),h*.009,'#c79561');
      }
    }
  }
  const ids=new Map(),remap=[];
  const positions=[],colors=[];
  for(let j=0;j<waist.p.length;j+=3){
    const xyz=waist.p.slice(j,j+3),key=xyz.map(x=>Math.round(x*1e7)).join(',');
    if(!ids.has(key)){
      ids.set(key,positions.length/3);positions.push(...xyz);colors.push(...waist.c.slice(j,j+3));
    }
    remap.push(ids.get(key));
  }
  waist.p=positions;waist.c=colors;waist.index=waist.index.map(id=>remap[id]);
  const footY=P('LeftFoot').y;
  waist.finish(group,'Identity_'+bottom,'pants',rig,(x,y)=>{
    const side=x>=0?'Left':'Right';
    if(y>hip-.182*h){
      // Let each pocket follow its own thigh rather than anchoring the
      // whole inseam to a rigid pelvis while the leg swings forward.
      const thigh=smooth(.005*h,.411*h,abs(x))*(1-smooth(hip-.182*h,hip+.078*h,y));
      return ['Hips',side+'UpLeg',thigh];
    }
    const u=clamp((y-footY)/(hip-footY));
    return [side+'Leg',side+'UpLeg',clamp((u-.35)/.31)];
  });
}

function shoes(ctx,slots) {
  const {T,res,R,group,rig,P,pal,c,h}=ctx;
  const dyes=c.shoeColors??[],main=hex(dyes[0],hex(pal.shoes,'#275783')),accent=hex(dyes[1],main),sole=hex(dyes[2],'#f3ecdd');
  for(const [sign,side] of [[1,'Left'],[-1,'Right']]){
    if(slots&&!slots.has(sign===1?'leftShoe':'rightShoe'))continue;
    const F=P(side+'Foot'),toe=P(side+'ToeBase'),shoe=new Shell(T,res);
    const len=max(h*1.815,(toe.z-F.z)*1.88);
    const heel=F.z-h*.475;
    const x=F.x, ankle=F.y,top=ankle+h*.278, base=ankle*.272;
    const unit=(t,a,extra=0)=>{
      const [wx,wz,cz]=segmentAt([[0,.447,.496,.5],[.127,.467,.488,.499],[.34,.437,.459,.491],
        [.514,.405,.407,.426],[.776,.379,.276,.293],[.9,.39,.263,.291],[1,.374,.25,.296]],t);
      const z=heel+len*(cz+wz*superpow(cos(a),.827))+.116*h*max(cos(a),0)*smooth(.322,.70,t);
      return [x+h*(wx+extra)*superpow(sin(a),.895)+sign*.044*(z-F.z),mix(base,top,t),z];
    };
    shoe.loft(6,R*2,(t,a)=>{
      const wx=.467+.024*sin(t*PI);
      const z=heel+len*(.5+(.493+.017*sin(t*PI))*superpow(cos(a),.79));
      return [x+h*wx*superpow(sin(a),.832)+sign*.044*(z-F.z),base*t+.061*ankle*max(0,cos(a))**6,z];
    },t=>t>.12?sole:accent,(t)=>t<.31?.796:1);
    shoe.loft(10+res*3,R*2,(t,a)=>unit(t,a),(t,a)=>t>.838||t>.149&&cos(a)<-.56||t<.31&&cos(a)>.7?accent:main);
    shoe.loft(3,R,(t,a)=>unit(.903+.097*t,a,.013),accent,()=>1.14);
    for(const a of [-1,1]){
      const panel=[[.158,.877],[.28,1.278],[.512,1.75],[.414,2.132]];
      shoe.trim(panel.map(([t,b])=>unit(t,b*a,.024)),h*.053,accent,[1,0,0],h*.017);
    }
    for(let k=0;k<3;k++){
      const t=.496+k*.118;
      const cord=[-.56,-.31,0,.31,.56].map(a=>{
        const [u,v,w]=unit(t,a,.03);
        return [u,v+h*.017,w+h*.026];
      });
      shoe.trim(cord,h*.024,sole,[0,1,0]);
    }
    shoe.finish(group,'Identity_'+side+'Sneaker',sign===1?'leftShoe':'rightShoe',rig,()=>[side+'Foot'],.58);
  }
}

function satchel(ctx,cut){
  const {T,res,R,group,rig,c,s,h,clav,torso}=ctx;
  if(!c.bag)return;
  const sign=c.bagSide==='right'?-1:1,color=hex(c.bagColor,'#dd7322');
  const bag=new Shell(T,res),{hem,height,front}=cut;
  const cx=sign*s*.674,cy=hem+height*.125,cz=max(front(cx,cy,.22),.667*s,h*.576);
  const px=.397*s,py=min(.322*s,height*.229),pz=.167*s;
  const point=(u,v,w)=>[cx+px*u-sign*.065*py*v,cy+py*v+sign*.065*px*u,cz+pz*w];
  const strap=[];
  for(let n=0;n<13;n++){
    const k=n/12;
    const x=mix(-sign*.589*s,cx*.83,k),y=mix(clav+.057*s,cy+.79*py,k);
    strap.push([x,y,max(front(x,y,.089),mix(0,cz,smooth(.73,.984,k)))]);
  }
  bag.trim(strap,s*.079,color,[0,0,1],s*.019,25+res*7,8);
  const back=[[cx,cy,cz],[sign*s*1.126,cy,.088*s],[sign*s*.998,cy,-.067*s],[sign*s*.8,cy+.089*height,-s*.56],
    [0,cy+.433*height,-s*.747],[-sign*s*.538,clav-.068*s,-s*.62],[-sign*s*.617,clav+.205*s,-s*.304],
    [-sign*s*.617,clav+.24*s,s*.074],strap[0]];
  bag.trim(back,s*.072,color,[0,1,.36],s*.019,28+res*7);
  // Rounded padded canvas pouch, raised flap, piping, brass clasp and tab.
  const pouch=(u0,v0,w0,dx,dy,dz,dye,shade=1)=>{
    bag.loft(8+res*3,R,(t,a)=>{
      const r=.995-.205*pow(abs(2*t-1),5);
      return point(u0+dx*r*superpow(sin(a),.519),v0+dy*(2*t-1),w0+dz*r*superpow(cos(a),.472));
    },dye,t=>shade*(.921+.116*t));
  };
  pouch(0,0,0,1,1,1,color);
  pouch(0,.492,.919,.976,.485,.218,color,1.081);
  const lip=[[-.91,.151],[-.87,.046],[0,-.051],[.87,.046],[.91,.151]];
  bag.trim(lip.map(([u,v])=>point(u,v,1.075)),s*.015,'#8b421f');
  pouch(0,-.083,1.137,.166,.224,.068,'#704324');
  pouch(0,-.063,1.213,.121,.105,.046,'#ffdf99');
  bag.finish(group,'Identity_CrossbodyBag','bag',rig,torso,.68);
}

export function makeIdentityApparel(T,input,{quality='medium',bones,skeleton,slots}={}) {
  if(!bones?.get||!skeleton?.bones)throw TypeError('独立服装需要有效的绑定骨架。');
  // Inverse bind matrices, not the current animation frame, define the
  // garment. Regenerating a sleeve while waving must not bake the wave.
  const inverse=skeleton.boneInverses;
  const P=id=>{
    const b=bones.get(id),i=skeleton.bones.indexOf(b);
    if(i<0||!inverse[i])throw Error('服装绑定缺少骨骼：'+id);
    return new T.Vector3().setFromMatrixPosition(inverse[i].clone().invert());
  };
  const s=abs(P('LeftArm').x-P('RightArm').x)/2;
  const h=abs(P('LeftUpLeg').x-P('RightUpLeg').x)/1.18;
  if(!(s>0&&h>0))throw Error('肩宽或胯宽无效，无法生成服装。');
  const p=unpack(input),res=level(quality),group=new T.Group(),c=p.clothing??{};
  const top=['shirt','tee','hoodie','longSleeve','jacket'].includes(c.top)?c.top:'shirt';
  const bottom=['jeans','shorts','skirt','trousers'].includes(c.bottom)?c.bottom:'trousers';
  group.name='IdentityApparel';
  group.userData={top,bottom,method:'measured profile + inferred tailoring',simulated:false};
  const ctx={T,res,R:[12,18,26,34][res],group,rig:{bones,skeleton},P,torso:torsoWeight(P),pal:p.palette,
    s,h,hip:P('LeftUpLeg').y,clav:P('LeftArm').y,depth:finite(p.body?.depthScale,1,.68,1.42),c,top,bottom};
  const want=k=>!slots||slots.has(k);
  const cut=want('shirt')||want('bag')?upper(ctx,want('shirt')):null;
  if(want('pants'))lower(ctx);
  if(want('leftShoe')||want('rightShoe'))shoes(ctx,slots);
  if(want('bag'))satchel(ctx,cut);
  return group;
}
