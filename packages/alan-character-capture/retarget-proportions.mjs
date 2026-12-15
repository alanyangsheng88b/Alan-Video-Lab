// The target is the *existing* G4 SDK actor in metres. No source-space XYZ,
// detected bone length, mesh scale or wardrobe offset is written to the rig.
// Subject dimensions are estimated ratios, not a calibrated camera / scan.
import {Quaternion, Euler, Vector3} from 'three';
const clamp=(n,a=0,b=1)=>Math.min(b,Math.max(a,n));
const median=a=>a.length?a.sort((x,y)=>x-y)[Math.floor((a.length-1)/2)]:null;
const blend=(a,b,k)=>a+(b-a)*k;
const fade=(a,b,v)=>{const u=clamp((v-a)/(b-a));return u*u*(3-2*u)};
const Y=new Vector3(0,1,0);
const q=([x,y,z])=>new Quaternion().setFromEuler(new Euler(x,y,z,'XYZ'));
const body=[11,12,23,24];
const leg=(i)=>[23+i,25+i,27+i], arm=i=>[11+i,13+i,15+i];
const center=(a,b)=>a.clone().lerp(b,.5);
const chainLength=(a,b,c)=>a.distanceTo(b)+b.distanceTo(c);
const fixed=x=>x==null?null:Math.round(x*10000)/10000;
function sample(row,indices){
  // row.chain chooses a common coordinate system for this entire set.
  const pts=row.chain(...body,...indices);
  if(pts.some(p=>!p))return null;
  const [ls,rs,lh,rh,...other]=pts;
  const origin=center(lh,rh),top=center(ls,rs),h=top.distanceTo(origin);
  if(h<.035)return null;
  const shoulders=ls.distanceTo(rs)/h,pelvis=lh.distanceTo(rh)/h;
  if(shoulders<.25||shoulders>1.8||pelvis<.14||pelvis>1.35)return null;
  return {origin,top,h,other,shoulders,pelvis};
}

export function calibrate(rows){
  // Never learn body proportions from patched joints. Using normalized
  // ratios per chain avoids fitting one person's bone lengths to zoom drift.
  const shoulder=[],hip=[],legs=[],arms=[];
  for(const row of rows){
    if(!row.observed(...body))continue;
    const m=sample(row,[]);
    if(!m)continue;
    shoulder.push(m.shoulders);hip.push(m.pelvis);
    for(const side of [0,1])for(const [chain,values] of [[leg(side),legs],[arm(side),arms]]){
      if(!row.observed(...chain))continue;
      const p=sample(row,chain);
      if(!p)continue;
      const n=chainLength(...p.other)/p.h;
      if(n>=.42&&n<=3.4)values.push(n);
    }
  }
  return {samples:hip.length,legToTorso:fixed(median(legs)),armToTorso:fixed(median(arms)),
    shouldersToTorso:fixed(median(shoulder)),hipsToTorso:fixed(median(hip))};
}

// Shoulder centre lever, from the approved G4 bind: 31.25 mm from hips to
// Spine, then 50.78, 66.41 and 54.69 mm. Rotating only Spine2 transmits
// barely one quarter of the lean. Distribute cumulative bend, less lumbar
// twisting than thoracic, then difference the rotations in the bind frames.
export function torsoFK(hip,angles,bindOffset){
  const [pitch,yaw,roll]=angles,bones={};
  const top=hip.clone().addScaledVector(Y,.03125);
  let parent=new Quaternion();
  for(const [joint,bend,twist,length] of [
    ['Spine',.95,.18,.05078],['Spine1',1.25,.50,.06641],['Spine2',1.33,1,.05469]
  ]){
    const world=q([pitch*bend,yaw*twist,roll*bend]);
    const local=parent.clone().invert().multiply(world);
    bones[joint]=bindOffset(joint,new Euler().setFromQuaternion(local,'XYZ').toArray().slice(0,3));
    top.addScaledVector(Y.clone().applyQuaternion(world),length);parent=world;
  }
  return {bones,top,rotation:parent,angles:[pitch*1.33,yaw,roll*1.33]};
}

// Resolve spread around the support centre, not two independent ankle X
// clamps. Blend source contact ratios and leg reach. The result stays in
// actor metres. A swing foot, poor depth or absent chain gets no widening.
export function supportFit(row,yaw,profile,legs,gain){
  if(legs.length!==2||!profile.legToTorso||!row.observed(23,24,25,26,27,28))return null;
  const m=sample(row,[...leg(0),...leg(1)]);
  if(!m)return null;
  const [l,k,a,r,j,b]=m.other;
  const d=chainLength(l,k,a),e=chainLength(r,j,b);
  if(Math.min(d,e)<.1*m.h||Math.max(d,e)>1.7*Math.min(d,e))return null;
  const wide=a.clone().sub(b).applyAxisAngle(Y,-yaw).x/m.h;
  const pelvis=l.clone().sub(r).applyAxisAngle(Y,-yaw).x/m.h;
  const pelvisRatio=clamp(profile.hipsToTorso,.26,1);
  const shoulderRatio=clamp(profile.shouldersToTorso,.45,1.4);
  const lateralScale=.44*.11718/pelvisRatio+.34*.18750/shoulderRatio+.22*.20313;
  const planted=legs.every(f=>f.locked);
  const nearFloor=1-fade(.015,.065,Math.abs(legs[0].height-legs[1].height));
  const confidence=(planted?1:nearFloor)*fade(.02,.34,wide-pelvis);
  if(confidence<=0)return null;
  const width=clamp((wide-pelvis)*lateralScale*gain*.5,0,.143);
  const centre=clamp((legs[0].offset.x+legs[1].offset.x)*.5,-.024,.024);
  // Vertical support is expressed as the fraction of source leg length.
  // A deep squat stays deep on G4 without mapping an adult's leg length.
  const extension=Math.max((l.y-a.y)/d,(r.y-b.y)/e);
  const hipHeight=clamp(.08012+.03125+.23952*(1+(extension-1)*gain),.187,.354);
  return {planted,confidence,hipHeight,
    x:(sign,original)=>blend(original,clamp(centre+sign*width,-.15,.15),confidence)};
}

// Two-hand and hand-to-body constraints act in a torso-attached coordinate
// frame. Depth stays on the independent measured arm solution. In particular
// this function does NOT move a wrist away from clothes for a lower residual.
export function wristFit(row,yaw,profile,hip,fk){
  if(!profile.armToTorso)return null;
  const entries=[0,1].map(i=>{
    const m=sample(row,[15+i,23+i]);
    if(!m)return null;
    const normalize=p=>p.clone().sub(m.origin).applyAxisAngle(Y,-yaw).divideScalar(m.h);
    const p=normalize(m.other[0]),u=normalize(m.top),h=normalize(m.other[1]);
    const height=clamp(p.dot(u),-.28,1.5);
    const lateral=p.x-u.x*height;
    const nearHip=1-fade(.12,.36,p.distanceTo(h));
    const ratio=(.58*.1875/clamp(profile.shouldersToTorso,.45,1.4)+.42*.20313);
    // Side-specific anchoring matters on broad subjects. Normalizing wrist
    // offset by their hip span alone would stretch G4's forearm.
    const torso=hip.clone().lerp(fk.top,height);
    const x=torso.x+lateral*ratio;
    const hipX=hip.x+(i?-1:1)*.05859+(p.x-h.x)*ratio;
    return {p,height,lateral,x,hipX,y:torso.y,nearHip};
  });
  const [a,b]=entries;
  const gap=a&&b?a.p.distanceTo(b.p):Infinity;
  const signed=a&&b?a.lateral-b.lateral:Infinity;
  // Also accommodate crossed arms where hands finish far apart. Require
  // both wrists at a similar height and near the body's central corridor.
  const crossed=a&&b?(1-fade(.035,.44,signed))*(1-fade(.26,.63,Math.abs(a.height-b.height)))*
    (1-fade(.68,.99,Math.max(Math.abs(a.lateral),Math.abs(b.lateral)))):0;
  const pair=Math.max(crossed,(1-fade(.20,.50,gap))*(1-fade(.24,.58,signed)));
  return {crossed:pair>.5&&signed<0,apply:(i,end)=>{
    const e=entries[i];
    if(!e)return;
    const reach=Math.max(e.nearHip,pair);
    if(!reach)return;
    end.x=blend(end.x,blend(e.x,e.hipX,e.nearHip*(1-pair)),reach);
    end.y=blend(end.y,e.y,reach*.78);
  }};
}
