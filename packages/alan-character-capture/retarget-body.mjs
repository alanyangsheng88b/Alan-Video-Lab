// V11.3 G4 geometry measured in the one-metre SDK actor frame with the neutral
// "attention" posture. Coordinates are *not* claimed to be the source person's
// measurements. Transfer unit directions and dimensionless contact ratios.
import {Vector3, Euler, Quaternion} from 'three';
import {clampRotation} from '../alan-character-rig/index.mjs';
import {faceBones} from './face.mjs';
import {calibrate,supportFit,torsoFK,wristFit} from './retarget-proportions.mjs';
import {lockFootTargets} from './cleanup.mjs';

const Y=new Vector3(0,1,0), V=(x=0,y=0,z=0)=>new Vector3(x,y,z);
const BASE=V(.00195,.35089,-.04492), FLOOR=.08012;
const sideKeys=['Left','Right'];
const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
const marks=(a,i)=>a?.[i]&&a[i].visibility>=.3?a[i]:null;
const quant=(a,r,d)=>a.length?a.slice().sort((x,y)=>x-y)[Math.floor((a.length-1)*r)]:d;
const mean=(a,b)=>a&&b?a.clone().lerp(b,.5):null;
const arr=v=>v.toArray().map(x=>Math.round(x*1e6)/1e6||0);
const unit=(a,b)=>a&&b&&b.distanceToSquared(a)>1e-8?b.clone().sub(a).normalize():null;
const delta=(a,b)=>Math.atan2(Math.sin(a-b),Math.cos(a-b));
const wrap=(v,lim)=>clamp(Math.atan2(Math.sin(v),Math.cos(v)),-lim,lim);
const Q=(v)=>new Quaternion().setFromEuler(new Euler(...v,'XYZ'));
const binding={
  Spine:[0,-Math.SQRT1_2,0,Math.SQRT1_2],
  Spine1:[0,-Math.SQRT1_2,0,Math.SQRT1_2],
  Spine2:[-.0387,-.6684,.0349,.742],
  Neck:[.0575,-.7646,-.0689,.6382],
  Head:[.0571,-.7602,-.0693,.6434]
};
// XYZ requested in the actor frame, but G4 stores local incremental XYZ
// in a rolled Mixamo bind (heading near -90°, not the screen's XYZ).
function bindOffset(name,xyz){
  const q=new Quaternion(...binding[name]).normalize();
  const local=q.clone().invert().multiply(Q(xyz)).multiply(q);
  const euler=new Euler().setFromQuaternion(local,'XYZ');
  return clampRotation(name,[euler.x,euler.y,euler.z].map(x=>Math.round(x*1e6)/1e6||0));
}
export function compensateGaze(face,body){
  if(!body||!face?.angles)return face?.gaze;
  const [x,y,z]=face.angles,[pitch,twist,roll]=body.spine;
  const local=[clamp(x-pitch,-.66,.66),wrap(y-body.yaw-twist,.98),clamp(z-roll,-.6,.6)];
  return {...face.gaze,bones:faceBones(local)};
}
function points(f,{aspect=1,mirrored=false}){
  const reverse=i=>i>=11?(i%2?i+1:i-1):[0,4,5,6,1,2,3,8,7,10,9][i];
  const src=xs=>mirrored&&xs?.length?xs.map((_,i)=>xs[reverse(i)]):xs;
  const img=src(f.pose?.landmarks),world=src(f.pose?.worldLandmarks);
  const points=Array.from({length:33},(_,j)=>{
    const a=marks(img,j);
    if(!a)return null;
    return V((a.x-.5)*(mirrored?-1:1)*aspect,.5-a.y,-(a.z??0)*aspect);
  });
  // A whole chain uses one source frame only. Never subtract an image
  // landmark from a hip-relative estimate when a metric point is missing.
  const chain=(...ii)=>{
    const use=ii.every(j=>points[j]&&marks(world,j));
    return ii.map(j=>use?V(world[j].x*(mirrored?-1:1),-world[j].y,-world[j].z):points[j]);
  };
  const hips=mean(points[23],points[24]),shoulder=mean(points[11],points[12]);
  const torso=hips&&shoulder?Math.hypot(hips.x-shoulder.x,hips.y-shoulder.y):null;
  const ankle=[27,28].map(i=>points[i]?.y);
  // A hand close-up can produce high-scoring "people" on a tiny object.
  // Wrist-only transfer needs independent support in the image itself.
  const shoulderSpan=shoulder?Math.hypot(points[11].x-points[12].x,points[11].y-points[12].y):0;
  const neck=shoulder&&points[0]?Math.hypot(points[0].x-shoulder.x,points[0].y-shoulder.y):0;
  const torsoSupport=shoulderSpan>=.03&&((torso??0)>=.065||neck>=.035);
  const visibleArm=[0,1].map(i=>[11,13,15].every(j=>{
    const p=img?.[j+i];
    return p?.visibility>=.65&&p.x>=0&&p.x<=1&&p.y>=0&&p.y<=1;
  }));
  const observed=(...ids)=>ids.every(j=>img?.[j]?.visibility>=.5&&
    !f.quality?.interpolated?.includes(mirrored?reverse(j):j));
  return {t:f.t,torsoSupport,visibleArm,observed,contacts:mirrored?{left:f.contacts?.right,right:f.contacts?.left}:f.contacts,chain,hips,shoulder,torso,ankle};
}
function heading(left,right){
  if(!left||!right)return null;
  const v=left.clone().sub(right);
  return v.x*v.x+v.z*v.z<1e-6?null:Math.atan2(-v.z,v.x);
}
function compensateReach(target,start,min,max,detail){
  const d=target.clone().sub(start), n=d.length();
  if(n<min||n>max){
    if(n<1e-8)d.set(0,-1,0);
    target.copy(start).add(d.setLength(clamp(n,min,max)));detail.limited++;
  }
  return target;
}

export function solveBody(frames,options){
  const rows=frames.map(f=>points(f,options));
  const profile={limited:0,estimatedDepth:true,space:'G4 actor metres; root motion is a monocular estimate'};
  const {upperBody=false,mode='natural',strengths={}}=options;
  const adapt=options.adaptiveRetarget!==false&&!options.wristOnly;
  const report=profile.retarget={
    profile:adapt?calibrate(rows):null,adaptiveFrames:0,groundedFrames:0,crossingFrames:0,lockLimited:0
  };
  const first=rows.find(a=>a.hips&&a.shoulder);
  const torso=quant(rows.map(p=>p.torso).filter(t=>t>.035),.5,.25);
  const scale=clamp(.235/torso,.15,3);

  let previous=null;
  const poses=rows.map(row=>{
    const {chain,hips,shoulder}=row;
    if(!shoulder||(options.wristOnly&&!row.torsoSupport))return null;
    const [ls,rs]=chain(11,12),[lh,rh]=chain(23,24);
    const sh=heading(ls,rs),hp=heading(lh,rh);
    let yaw=hp??sh??0;
    if(hp!=null&&sh!=null)yaw+=.35*delta(sh,hp);
    if(previous){
      const dt=row.t-previous.t;
      const dif=delta(yaw,previous.yaw);
      const step=mode==='faithful'?dif:dif*(1-Math.exp(-dt/.047));
      yaw=previous.yaw+clamp(step,-dt*4.75,dt*4.75);
    }
    // Euler authoring in this host allows a single continuous full turn.
    if(Math.abs(yaw)>Math.PI*2)profile.limited++;
    yaw=clamp(yaw,-2*Math.PI,2*Math.PI);
    const position=options.position?.slice()??[0,0,0];
    const gain=mode==='cartoon'?1+.11*clamp(strengths.body??1,0,1):1;
    if(hips&&first&&!upperBody){
      // Lateral trajectory and bounded weak-perspective depth from apparent
      // torso scale. Camera movement and changing posture bias this estimate.
      position[0]+=clamp((hips.x-first.hips.x)*scale,-1.8,1.8);
      position[2]+=clamp(.34*Math.log(Math.max(.04,row.torso)/Math.max(.04,first.torso)),-.2,.2);
    }
    const hip=BASE.clone();
    // A single image-space floor is invalid when a person walks away from
    // the lens. This is grounded locomotion (not aerial capture): measure
    // relative lift with respect to the lower visible ankle on *this* frame.
    // Recover crouching from leg extension, not vertical camera translation.
    const ankles=row.ankle.filter(Number.isFinite);
    const ground=ankles.length?Math.min(...ankles):null;
    const localScale=clamp(.235/(row.torso>.035?row.torso:torso),.15,3);
    const [a,b,c,d]=chain(11,12,23,24);
    const top=mean(a,b),bottom=mean(c,d);
    const tilted=top&&bottom?top.sub(bottom).applyAxisAngle(Y,-yaw):null;
    const adaptive=!!(adapt&&tilted&&report.profile.samples&&row.torsoSupport&&tilted.length()>.035&&tilted.y>.01);
    if(adaptive)report.adaptiveFrames++;
    const pitch=tilted?clamp(gain*Math.atan2(tilted.z,Math.max(.01,tilted.y))*(adaptive?1:.75),-.38,.51):0;
    const roll=tilted?clamp(-gain*Math.atan2(tilted.x,Math.max(.01,tilted.y))*(adaptive?1:.8),-.38,.38):0;
    const twist=sh==null?0:clamp(delta(sh,yaw)*gain,-.46,.46);
    let spine=[pitch,twist,roll];
    const body={position,rotation:[0,(options.rotation?.[1]??0)+yaw,0],motion:null,pose:'attention',bones:{Spine2:bindOffset('Spine2',spine)},targets:{}};
    body.rotation[1]=clamp(body.rotation[1],-2*Math.PI,2*Math.PI);
    const handTargets={}, feet={};
    for(const [i,side] of sideKeys.entries()){
      const sign=i?-1:1;
      const [root,knee,ankle]=chain(23+i,25+i,27+i);
      if(!upperBody&&hips&&root&&knee&&ankle&&ground!=null){
        const leg=unit(root,knee),shin=unit(knee,ankle);
        if(leg&&shin){
          const upper=leg.applyAxisAngle(Y,-yaw).multiplyScalar(.1254);
          const offset=upper.clone().add(shin.applyAxisAngle(Y,-yaw).multiplyScalar(.13696));
          const lift=clamp((row.ankle[i]-ground)*localScale*.73-.003,0,.155);
          const locked=row.contacts?.[side.toLowerCase()]?.locked;
          const height=FLOOR+(locked?0:lift);
          feet[side]={upper,offset,height,sign,locked};
        }
      }
    }
    const legs=Object.values(feet);
    if(legs.length){
      // Monocular z bias becomes a same-direction lateral kick on both
      // legs of a profile view. Preserve asymmetry about the stance centre
      // while keeping the pelvis over the support polygon of this short rig.
      const centre=legs.length===2?(legs[0].offset.x+legs[1].offset.x)/2:0;
      const drift=centre-clamp(centre,-.024,.024);
      const extension=Math.max(...legs.map(({height,offset})=>height-FLOOR-offset.y));
      hip.y+=clamp((extension-.252)*gain,-.109,.007);
      const fit=adaptive?supportFit(row,yaw,report.profile,legs,gain):null;
      if(fit){
        hip.y+=(fit.hipHeight-hip.y)*fit.confidence;
        if(fit.planted)report.groundedFrames++;
      }
      for(const leg of legs){
        const {offset,height,sign}=leg;
        const lateral=clamp((offset.x-drift)*gain,-.083,.083);
        const x=fit?fit.x(sign,lateral):lateral;
        const z=clamp(offset.z*gain,-.155,.155);
        const startX=BASE.x+sign*.05859;
        const point=leg.point=V(startX+x,height,BASE.z+z);
        if(point.x*sign<.018)point.x=sign*.018;
        const distance=Math.hypot(point.x-startX,z);
        hip.y=Math.min(hip.y,height+.03125+Math.sqrt(Math.max(0,.2595*.2595-distance*distance)));
      }
    }
    body.targets.Hips=arr(hip);
    const fk=adaptive?torsoFK(hip,spine,bindOffset):null;
    if(fk){body.bones=fk.bones;spine=fk.angles}
    const fitHands=fk?wristFit(row,yaw,report.profile,hip,fk):null;
    if(fitHands?.crossed)report.crossingFrames++;
    for(const [i,side] of sideKeys.entries()){
      const sign=i?-1:1;
      if(feet[side]){
        const {point,upper}=feet[side];
        body.targets[side+'Foot']=arr(point);
        body.targets[side+'LegPole']=arr(hip.clone().add(V(sign*.05859,-.03125,0)).addScaledVector(upper,1.45).add(V(.005*sign,0,.064)));
      }
      const [arm,elbow,wrist]=chain(11+i,13+i,15+i);
      const u=unit(arm,elbow),v=unit(elbow,wrist);
      if(u&&v&&(!options.wristOnly||row.visibleArm[i])){
        const origin=fk?fk.top.clone().add(V(sign*.09375).applyQuaternion(fk.rotation)):
          hip.clone().add(V(0,.14844,0)).add(V(sign*.09375,.05469,0).applyQuaternion(Q(spine)));
        const upper=u.applyAxisAngle(Y,-yaw).multiplyScalar(.12508);
        const fore=v.applyAxisAngle(Y,-yaw).multiplyScalar(.1056);
        const end=origin.clone().add(upper).add(fore);
        if(mode==='cartoon'){
          const power=.07*clamp(strengths[i?'rightArm':'leftArm']??1,0,1);
          end.x+=(end.x-sign*.145)*power;end.y+=(end.y-.334)*power;end.z+=Math.max(end.z,0)*power;
        }
        fitHands?.apply(i,end);
        // Do not put the wrist inside the abdomen when occluded depth is poor.
        if(end.y<.56&&end.y>.28&&Math.abs(end.x)<.117&&end.z>.002)end.z=Math.max(.071,end.z);
        compensateReach(end,origin,.058,.218,profile);
        handTargets[side+'Hand']=arr(end);
        handTargets[side+'ArmPole']=arr(origin.clone().addScaledVector(upper,1.25).add(V(.012*sign,-.008,-.013)));
      }
    }
    let gaze=null;
    const [nose,l,r]=chain(0,7,8);
    const ears=mean(l,r);
    if(ears&&nose){
      const direction=nose.clone().sub(ears).applyAxisAngle(Y,-yaw);
      if(direction.lengthSq()>1e-8){
        const ang=[clamp(-Math.atan2(direction.y,Math.hypot(direction.x,direction.z))-.09-spine[0],-.48,.48),
          clamp(Math.atan2(direction.x,direction.z)-twist,-.76,.76),-spine[2]*.5];
        gaze={bones:{Head:bindOffset('Head',ang.map(v=>v*.75)),Neck:bindOffset('Neck',ang.map(v=>v*.25))}};
      }
    }
    if(upperBody){delete body.targets.Hips;delete body.position;delete body.rotation;delete body.motion;delete body.pose}
    const result={t:row.t,yaw,spine,body,handTargets,gaze,adaptive};
    previous=result;return result;
  });
  const locked=lockFootTargets(rows.map((row,i)=>{
    const solved=poses[i],p={t:row.t,contacts:row.contacts};
    for(const side of sideKeys){
      const f=solved?.body.targets[side+'Foot'];
      p[side.toLowerCase()+'Foot']=f?V(...f).applyAxisAngle(Y,solved.body.rotation[1]).add(V(...solved.body.position)).toArray():null;
    }
    return p;
  }),{maxCorrection:.055});
  for(const [i,solved] of poses.entries())if(solved)for(const side of sideKeys){
    const f=locked.frames[i][side.toLowerCase()+'Foot'];
    if(!f)continue;
    const {body}=solved;
    const local=V(...f).sub(V(...body.position)).applyAxisAngle(Y,-body.rotation[1]);
    local.y=Math.max(FLOOR,local.y);
    body.targets[side+'Foot']=arr(local);
  }
  // The world-space ankle lock can lengthen one leg. Restore reach by
  // lowering the pelvis, not by moving the foot or scaling a G4 bone.
  for(const solved of poses){
    if(!solved?.adaptive||upperBody)continue;
    const t=solved.body.targets,h=t.Hips;
    let y=h[1];
    for(const [i,side] of sideKeys.entries()){
      const f=t[side+'Foot'];
      if(!f)continue;
      const d=Math.hypot(f[0]-h[0]-(i?-1:1)*.05859,f[2]-h[2]);
      if(d>.2595){report.lockLimited++;continue}
      y=Math.min(y,f[1]+.03125+Math.sqrt(.2595**2-d*d));
    }
    const correction=Math.max(y-h[1],-.04,.187-h[1]);
    if(correction<0){
      if(h[1]+correction>y+.00001)report.lockLimited++;
      for(const xyz of [h,t.LeftLegPole,t.RightLegPole,...Object.values(solved.handTargets)])
        if(xyz)xyz[1]=Math.round((xyz[1]+correction)*1e6)/1e6;
    }
  }
  return {poses,report:{...profile,footLock:locked.report}};
}
