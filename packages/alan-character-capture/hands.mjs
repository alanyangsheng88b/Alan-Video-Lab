// Video clock is in seconds. All calibrations below are angular offsets in the
// canonical G4 local joint frames, not world XYZ mirrors or bone translations.
// No raw landmarks are stored in the resulting animation.
import {Euler, Matrix4, Quaternion, Vector3} from 'three';
import {gripPose} from '../alan-character-interaction/grip.mjs';
import {clampRotation} from '../alan-character-rig/index.mjs';

const sides=['Left','Right'], digits=['Thumb','Index','Middle','Ring','Pinky'];
const clamp=(n,a=0,b=1)=>Math.min(b,Math.max(a,n));
const lerp=(a,b,u)=>a+(b-a)*u;
const xyz=q=>new Euler().setFromQuaternion(q.normalize(),'XYZ').toArray().slice(0,3);
const quat=r=>new Quaternion().setFromEuler(new Euler(...r,'XYZ'));
const delta=(to,from)=>to.clone().sub(from);
const chinese=side=>side==='Left'?'左手':'右手';
const ok=p=>!!p&&Number.isFinite(p.x)&&Number.isFinite(p.y)&&Number.isFinite(p.z??0);
const visible=(p,hasScore=true)=>ok(p)&&(!hasScore||((p.visibility??1)>.32&&(p.presence??1)>.32));
const onImage=p=>ok(p)&&p.x>=0&&p.x<=1&&p.y>=0&&p.y<=1;
const image=(p,aspect)=>new Vector3(p.x,p.y/aspect,0);
const camera=(p,aspect,sign)=>new Vector3(sign*p.x,-p.y/aspect,-(p.z??0));
const palmFrame=(y,across)=>{
  const x=across.clone().addScaledVector(y,-across.dot(y)).normalize();
  if(x.lengthSq()<.5||y.lengthSq()<.5)return null;
  return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(x,y,x.clone().cross(y)));
};
// Q below = basis of [index - pinky, middle - wrist, cross] in wrist space.
// The last two entries give thumb CMC opposition and MCP splay axes/rest
// angles. Derived from G4 bind locals and verified identical across its LODs.
const bind={
  Left:{basis:[.055518,-.691619,-.055855,.717957],thumb:[-.871449,0,.490487],
    splay:[[.998,-.063,.010],[.998,-.065,-.070],[.997,-.071,-.167],[.998,-.055,-.258]]},
  Right:{basis:[.065222,-.812190,-.048639,.577692],thumb:[.901709,0,-.432344],
    splay:[[-.998,-.067,.004],[-.998,-.067,-.081],[.076,-.997,-.177],[-.763,.647,-.276]]}
};

// Match both hands jointly. A handedness score classifies the side, NOT
// visibility of the 21 joints. The Pose wrist and predicted previous motion
// keep anatomical identities when wrists cross or detections change order.
function identify(frame,memory,aspect,mirrored) {
  const pose=frame.pose?.landmarks;
  const candidates=(frame.hands??[]).slice(0,2).flatMap((h,i)=>{
    const a=h?.landmarks;
    if(!Array.isArray(a)||a.length!==21||![0,5,9,17].every(j=>onImage(a[j])))return [];
    const wrist=image(a[0],aspect),size=Math.max(wrist.distanceTo(image(a[9],aspect)),
      image(a[5],aspect).distanceTo(image(a[17],aspect)));
    if(size<.007||size>1.1)return [];
    const label=sides.includes(h.handedness)?sides[sides.indexOf(h.handedness)^(mirrored?1:0)]:null;
    return [{i,h,wrist,size,label,score:clamp(Number.isFinite(h.score)?h.score:.5)}];
  });
  const choices=sides.map((side,k)=>{
    const anchor=pose?.[15+(k^(mirrored?1:0))];
    const trust=visible(anchor)?clamp(anchor.visibility??1):0;
    const opposite=pose?.[15+(k^1^(mirrored?1:0))];
    const prev=memory[side],dt=frame.t-prev?.t;
    const predicted=dt<=.32?prev.wrist.clone().addScaledVector(prev.v,Math.min(.13,dt)):null;
    const scores=[{cost:1}]; // no observation
    for(const c of candidates){
      const d=trust?image(anchor,aspect).distanceTo(c.wrist):0;
      const p=predicted?predicted.distanceTo(c.wrist):0;
      const reliable=trust>.57,sideWeight=c.label?clamp((c.score-.5)*2):0;
      const mismatch=c.label&&c.label!==side;
      const gate=clamp(1.55*c.size,.07,.24);
      if((reliable&&d>gate*1.55)||(!trust&&!predicted&&(!sideWeight||mismatch)))continue;
      // When only one wrist is tracked, absent pose evidence on the other
      // side must not act like a zero-distance match. Preserve a tracked
      // trajectory during crossings and leave distant detections alone.
      const competing=!reliable&&!predicted&&visible(opposite)&&(opposite.visibility??1)>.57?
        clamp(.57-image(opposite,aspect).distanceTo(c.wrist)/gate):0;
      const cost=competing+(trust?trust*d/gate:0)+(predicted?clamp(p/(.05+dt*1.55),0,1.25)*(reliable?.36:.67):0)+
        (mismatch?(reliable?.18:.53)*sideWeight:.1*(1-sideWeight));
      if(cost<1)scores.push({cost,c,trust,d,mismatch,sideWeight,predicted});
    }
    return scores;
  });
  const pairs=[];
  for(const l of choices[0])for(const r of choices[1]){
    if(l.c&&r.c===l.c)continue;
    pairs.push({cost:l.cost+r.cost,pair:[l,r]});
  }
  pairs.sort((a,b)=>a.cost-b.cost);
  const best=pairs[0];
  return best.pair.map((match,i)=>{
    if(!match.c)return null;
    const alt=pairs.find(s=>s.pair[i].c!==match.c),margin=alt.cost-best.cost;
    if(margin<.025)return null; // unresolved crossing: prefer a short gap to a swap
    const {c,cost,trust,mismatch,sideWeight}=match,side=sides[i],prev=memory[side];
    const dt=frame.t-prev?.t;
    const v=dt<.32?delta(c.wrist,prev.wrist).divideScalar(dt).clampLength(0,2.2):new Vector3();
    memory[side]={wrist:c.wrist,v,t:frame.t};
    const confidence=clamp((.44+.34*trust+.13*sideWeight-.25*cost-(mismatch?.15:0))*
      clamp(.46+margin*2,.46,1),0,mismatch?.49:.91);
    return {...c,confidence};
  });
}

function wrist(side,forward,across,pose,aspect,mirror,prior,yaw) {
  const index=15+((side==='Left'?0:1)^(mirror?1:0)),sign=mirror?-1:1;
  const hasArm=visible(pose?.landmarks?.[index])&&visible(pose?.landmarks?.[index-2]);
  const metric=hasArm&&[index,index-2].every(k=>ok(pose?.worldLandmarks?.[k]));
  const coords=metric?pose.worldLandmarks:pose?.landmarks;
  const toActor=new Quaternion().setFromAxisAngle(new Vector3(0,1,0),-yaw);
  const vec=p=>camera(p,metric?1:aspect,sign).applyQuaternion(toActor);
  let neutral;
  if(hasArm) {
    const fore=delta(vec(coords[index]),vec(coords[index-2])).normalize();
    // Same neutral thumb reference as presenter.poseHand(relax).
    if(Math.abs(fore.z)<.98)neutral=palmFrame(fore,new Vector3(0,0,1));
  }
  const observed=palmFrame(forward.clone().applyQuaternion(toActor),across.clone().applyQuaternion(toActor));
  if(!observed)return null;
  // Hand-only footage has no reliable forearm. Use its first palm orientation
  // as relative reference; don't interpret it as absolute body orientation.
  if(!prior.reference)prior.reference=observed.clone();
  neutral??=prior.reference;
  const relative=neutral.clone().invert().multiply(observed);
  // Decompose neutral-local Y twist and wrist swing before installation on G4.
  // This bounds underconstrained monocular pronation rather than rotating an
  // authored wrist by a half-turn when projected palm normals reverse.
  const twist=new Quaternion(0,relative.y,0,relative.w).normalize();
  const swing=relative.multiply(twist.clone().invert());
  swing.rotateTowards(new Quaternion(),Math.max(0,swing.angleTo(new Quaternion())-.82));
  let angle=2*Math.atan2(twist.y,twist.w);
  angle=Math.atan2(Math.sin(angle),Math.cos(angle));
  if(Math.abs(angle)>2.7&&prior.twist!=null)angle=Math.sign(prior.twist||1)*Math.abs(angle);
  prior.twist=clamp(angle,-.99,.99);
  const basis=new Quaternion(...bind[side].basis).normalize();
  const q=basis.clone().multiply(swing).multiply(twist.setFromAxisAngle(new Vector3(0,1,0),prior.twist)).multiply(basis.invert());
  return clampRotation(side+'Hand',xyz(q));
}

function observe(c,side,pose,settings,prior) {
  const {aspect,mirrored}=settings,sign=mirrored?-1:1;
  const a=c.h.landmarks,b=c.h.worldLandmarks;
  // Tasks may supply all-zero default visibility fields when the hand graph
  // has no visibility head. Do not reinterpret those as measured confidence.
  const vis=a.some(p=>p?.visibility>0||p?.presence>0);
  const metric=Array.isArray(b)&&b.length===21&&[0,5,9,17].every(i=>ok(b[i]))&&
    delta(camera(b[9],1,sign),camera(b[0],1,sign)).length()>.001;
  const p=Array.from({length:21},(_,i)=>{
    const q=metric?b[i]:a[i];
    return onImage(a[i])&&visible(a[i],vis)&&ok(q)?camera(q,metric?1:aspect,sign):null;
  });
  if(![0,5,9,17].every(i=>p[i]))return null;
  const forward=delta(p[9],p[0]),size=forward.length();
  if(!(size>1e-5))return null;
  forward.normalize();
  const across=delta(p[5],p[17]);
  across.addScaledVector(forward,-across.dot(forward));
  if(across.length()<.19*size||across.length()>2*size)return null;
  across.normalize();
  const palm=forward.clone().cross(across).multiplyScalar(side==='Left'?1:-1);
  const bends={},splay={},occluded=[];
  let opposition=null;
  for(const [d,name] of digits.entries()){
    const start=1+4*d,line=p.slice(start,start+4);
    // If a finger projects onto essentially one point, its three hinge
    // angles are not supported by this view, even with plausible model Z.
    if(line.some(pt=>!pt)||!line.some((_,j)=>image(a[start],aspect).distanceTo(image(a[start+j],aspect))>.065*c.size)){
      occluded.push(name);continue;
    }
    const links=line.slice(1).map((pt,j)=>delta(pt,line[j]));
    if(links.some(v=>v.length()<size*.04||v.length()>size*1.6)){occluded.push(name);continue}
    links.forEach(v=>v.normalize());
    if(d===0){
      // Opposition is the thumb-tip sweep across the palm, not its bend.
      const sweep=delta(line[3],p[9]).dot(across)/size;
      opposition=clamp((.64-sweep)/.77);
      const mcp=links[0].angleTo(links[1]),ip=links[1].angleTo(links[2]);
      bends[name]=[clamp(.36*opposition+.36*clamp(links[0].dot(palm))),clamp(mcp/1.1),clamp(ip/1.18)];
    }else{
      const u=links[0],plane=u.clone().addScaledVector(palm,-u.dot(palm));
      // Measure three separate hinges. PIP/DIP are signed around each
      // finger's own transverse axis, ignoring lateral splay as flexion.
      const axis=(plane.lengthSq()<.05?forward:plane).clone().normalize().cross(palm);
      const turn=(v,w)=>Math.atan2(v.clone().cross(w).dot(axis),clamp(v.dot(w),-1,1));
      const angles=[Math.asin(clamp(u.dot(palm),-1,1)),turn(u,links[1]),turn(links[1],links[2])];
      if(angles.some(x=>x<-.84||x>2.55)){occluded.push(name);continue}
      bends[name]=angles.map((x,i)=>clamp((x-.035)/[1.22,1.53,1.12][i]));
      const rest=bind[side].splay[d-1][2];
      splay[name]=clamp(Math.atan2(u.dot(across),u.dot(forward))-rest,-.27,.27)*
        (1-bends[name][0])*.78;
    }
  }
  const rotation=wrist(side,forward,across,pose,aspect,mirrored,prior,settings.yaw);
  const quality=Math.min(c.confidence,metric?.91:.52,occluded.length?.45:1);
  return {source:'observed',confidence:quality,handIndex:c.i,bends,splay,opposition,
    occluded,rotation,coordinates:metric?'relative-3d':'image-estimate'};
}

function interpolate(a,b,u) {
  const bends={},splay={};
  for(const key of digits)if(a.bends[key]&&b.bends[key]){
    bends[key]=a.bends[key].map((v,j)=>lerp(v,b.bends[key][j],u));
    if(key!=='Thumb')splay[key]=lerp(a.splay[key],b.splay[key],u);
  }
  return {source:'interpolated',handIndex:null,confidence:Math.min(.33,a.confidence,b.confidence),
    occluded:digits.slice(),bends,splay,coordinates:'estimated',
    opposition:bends.Thumb?lerp(a.opposition,b.opposition,u):null,
    rotation:a.rotation&&b.rotation?xyz(quat(a.rotation).slerp(quat(b.rotation),u)):null};
}

// A bracketed dropout uses real evidence from both endpoints above. At an
// unbracketed edge, permit a *kinematic estimate*, never a new observation.
// Both elbow and pose wrist must remain independently observed on every
// intervening sample. No extrapolating through wrist swaps, large jumps,
// rejected hand candidates or a prior inferred/interpolated endpoint.
function inferTail(rows,frames,side,settings,maxGap){
  const {mode,mirrored,aspect,strength}=settings;
  if(mode==='faithful'||!strength||!maxGap)return;
  const k=side==='Left'?0:1,id=15+(k^(mirrored?1:0)),name=side.toLowerCase(),horizon=Math.min(.1,maxGap);
  const point=(frame,j)=>{
    const p=frame.pose?.landmarks?.[j];
    return onImage(p)&&Math.min(p.visibility??0,p.presence??1)>=.68&&
      !frame.quality?.interpolated?.includes(j)&&!frame.pose?.occluded?.includes(j)?image(p,aspect):null;
  };
  let last=null,prior=null;
  for(const [i,row] of rows.entries()){
    const f=frames[i],w=point(f,id),elbow=point(f,id-2),opposite=point(f,id===15?16:15);
    const data=row[name],dt=f.t-last?.t;
    if(!w||!elbow||w.distanceTo(elbow)<.012||(opposite&&w.distanceTo(opposite)<.04)){
      last=prior=null;continue;
    }
    if(data){
      if(data.source==='observed'&&data.confidence>=.55&&!data.occluded.length){
        prior=dt<=.14?last:null;last={t:f.t,w,elbow,data};
      }else last=prior=null;
      continue;
    }
    if(!last)continue;
    const support=last.w.distanceTo(last.elbow);
    const ambiguous=(f.hands??[]).some(h=>onImage(h?.landmarks?.[0])&&
      w.distanceTo(image(h.landmarks[0],aspect))<Math.max(.045,support*.5));
    if(ambiguous||dt>horizon+1e-8||w.distanceTo(last.w)>.015+dt*1.15||
        Math.abs(w.distanceTo(elbow)-support)>.34*support||
        delta(w,elbow).angleTo(delta(last.w,last.elbow))>.5){
      last=prior=null;continue;
    }
    const a=last.data,b=prior?.data,bends={};
    for(const digit of digits)bends[digit]=a.bends[digit].map((value,j)=>{
      const v=b?clamp((value-b.bends[digit][j])/(last.t-prior.t),-3,3):0;
      return clamp(value+v*.04*(1-Math.exp(-dt/.04)));
    });
    row[name]={source:'inferred',method:'damped-kinematics',handIndex:null,occluded:digits.slice(),
      confidence:Math.min(.31,a.confidence)*Math.exp(-dt/.08),bends,splay:{...a.splay},
      coordinates:'estimated',opposition:a.opposition,rotation:a.rotation?.slice()??null};
  }
}

function toBones(side,data,settings) {
  const bones={},curls={};
  const gain=settings.mode==='cartoon'?1+.11*settings.strength:1;
  for(const [digit,values] of Object.entries(data.bends)){
    curls[digit]=values.reduce((a,b)=>a+b,0)/3;
    const id=side+'Hand'+digit;
    for(let j=0;j<3;j++){
      // Use the actual G4 joint axis and rest delta of each phalanx, not a
      // whole-hand grip preset. Distinct right-hand joint rolls matter here.
      const name=id+(j+1),r=gripPose(side,clamp(values[j]*gain),digit)[name];
      if(j===0){
        const [x,y,z]=digit==='Thumb'?bind[side].thumb:[bind[side].splay[digits.indexOf(digit)-1][0],0,bind[side].splay[digits.indexOf(digit)-1][1]];
        const amount=digit==='Thumb'?data.opposition*.51:data.splay[digit];
        const q=new Quaternion().setFromAxisAngle(new Vector3(x,y,z).normalize(),amount);
        bones[name]=clampRotation(name,xyz(q.multiply(quat(r))));
      }else bones[name]=clampRotation(name,r);
    }
  }
  if(data.rotation)bones[side+'Hand']=clampRotation(side+'Hand',data.rotation);
  data.curls=curls;
  return bones;
}

export function solveHands(frames,options={}) {
  const {mode='natural',strength=.72,aspect=1,mirrored=false,maxGap=.2}=options;
  if(!Array.isArray(frames)||!(Number.isFinite(aspect)&&aspect>0)||!Number.isFinite(maxGap)||
      maxGap<0||maxGap>.4||!Number.isFinite(strength))throw TypeError('手部捕捉参数无效');
  const settings={mode,strength:clamp(strength),aspect,mirrored};
  const memory={},wristState=[{},{}];
  const rows=frames.map((f,i)=>{
    if(!Number.isFinite(f.t)||f.t<0||i&&f.t<=frames[i-1].t)throw TypeError('手部视频时间必须单调递增');
    settings.yaw=Number.isFinite(options.bodyYaw?.[i])?options.bodyYaw[i]:0;
    const matches=identify(f,memory,aspect,mirrored);
    const row={t:f.t,bones:{},warnings:[]};
    for(const [i,side] of sides.entries()){
      if(wristState[i].t!=null&&f.t-wristState[i].t>.34)wristState[i]={};
      const data=matches[i]&&observe(matches[i],side,f.pose,settings,wristState[i]);
      if(data)wristState[i].t=f.t;
      row[side.toLowerCase()]=data||null;
    }
    return row;
  });
  for(const side of sides){
    const name=side.toLowerCase();
    let previous=-1;
    for(const [i,row] of rows.entries())if(row[name]){
      if(previous>=0&&i>previous+1&&row.t-rows[previous].t<=maxGap+1e-8){
        for(let j=previous+1;j<i;j++)rows[j][name]=interpolate(rows[previous][name],row[name],
          (rows[j].t-rows[previous].t)/(row.t-rows[previous].t));
      }
      previous=i;
    }
    // A blocked or clipped digit is separate from a whole-hand dropout.
    // Interpolate only from real endpoints within the time budget; expose
    // uncertainty and never use a synthetic endpoint to extend a gap.
    for(const digit of digits){
      let left=-1;
      for(const [i,row] of rows.entries()){
        const data=row[name];
        if(data?.source!=='observed'||!data.bends[digit])continue;
        if(left>=0&&i>left+1&&row.t-rows[left].t<=maxGap+1e-8){
          for(let k=left+1;k<i;k++){
            const gap=rows[k][name];
            if(!gap||gap.bends[digit])continue;
            const patch=interpolate(rows[left][name],data,(rows[k].t-rows[left].t)/(row.t-rows[left].t));
            gap.bends[digit]=patch.bends[digit];
            if(digit==='Thumb')gap.opposition=patch.opposition;
            else gap.splay[digit]=patch.splay[digit];
            (gap.interpolatedDigits??=[]).push(digit);
            gap.confidence=Math.min(gap.confidence,patch.confidence);
          }
        }
        left=i;
      }
    }
    inferTail(rows,frames,side,settings,maxGap);
    let last=null;
    for(const row of rows){
      const data=row[name],label=chinese(side);
      if(!data){
        row[name]={source:'missing',confidence:0,handIndex:null,occluded:digits.slice(),curls:{},opposition:null};
        row.warnings.push(label+'未检出或身份不确定，未生成指关节');last=null;continue;
      }
      if(data.source==='inferred')row.warnings.push(label+'短暂遮挡，指关节按腕部轨迹和历史姿态推算，不是实测');
      else if(data.source==='interpolated')row.warnings.push(label+'短暂丢失，低置信插值');
      else if(data.interpolatedDigits)row.warnings.push(label+'局部手指短暂遮挡，低置信插值');
      else if(data.occluded.length)row.warnings.push(label+'部分手指不可见或角度异常，需复核');
      else if(data.confidence<.55)row.warnings.push(label+'身份或单目深度不确定，需复核');
      const bones=toBones(side,data,settings);
      if(last&&row.t-last.t<=.25){
        const dt=row.t-last.t;
        const a=mode==='faithful'?1:1-clamp(strength)*Math.exp(-dt/.06);
        for(const [bone,r] of Object.entries(bones)){
          if(!last.bones[bone])continue;
          const q=quat(last.bones[bone]),goal=quat(r);
          const cap=dt*(bone.endsWith('Hand')?7:14);
          bones[bone]=clampRotation(bone,xyz(q.rotateTowards(goal,Math.min(cap,q.angleTo(goal)*a))));
        }
      }
      Object.assign(row.bones,bones);
      last={t:row.t,bones};
    }
  }
  return rows;
}
