// Deterministic adaptation of Alan 3D Lab src/alan-motion.js (original same-model rig).
// Motion is sampled from clip time/phase rather than a frame-rate-dependent slerp.
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const smooth=x=>{x=clamp(x,0,1);return x*x*(3-2*x)};
export const HAND_POSES=Object.freeze(['relax','open','fist','run','point','number1','number2','number3','number4','number5','ok','pinch','grip','lift','explain','show','flip']);
export const HAND_LABELS=Object.freeze({relax:'自然放松',open:'张开手掌',fist:'握拳',run:'跑步轻握',point:'食指指向',number1:'数字 1',number2:'数字 2',number3:'数字 3',number4:'数字 4',number5:'数字 5',ok:'OK',pinch:'捏取',grip:'抓握',lift:'托举',explain:'讲解',show:'展示',flip:'翻掌'});
export const HAND_ACTIONS=Object.freeze(['number1','number2','number3','number4','number5','ok','pinch','grip','lift','flip']);
export function naturalMotion(mode,phase,t,actionTime=t,duration=Infinity){
 const moving=mode==='walk'||mode==='run',run=mode==='run',amp=run?1:.5,p=2*Math.PI*phase;
 const sides={};const wave=smooth(actionTime/.27)*smooth((1.9-actionTime)/.3),gestureWeight=mode==='wave'?wave:['point','explain','think','show',...HAND_ACTIONS].includes(mode)?smooth(t/.28)*smooth((duration-t)/.30):1;
 for(const side of ['Left','Right']){
  const sign=side==='Left'?1:-1,s=Math.sin(p+(side==='Left'?0:Math.PI)),opposite=-s;
  let lower=1.34,forward=moving?opposite*.65*amp:.035*Math.sin(t*2.2+sign),bend=run?1.25:mode==='walk'?.30:.16,spread=0,hand='relax';
  if(run){lower=1.28;forward+=.10;bend+=.15*s;hand='run'}
  if(mode==='wave'&&side==='Left'){lower=1.34-wave*1.82;forward=.16*wave;bend=.16+wave*.96;spread=.10*Math.sin(actionTime*12)*wave;hand='wave'}
  // A presenter lifts one arm into a phrase and lets the other support it.
  // The hands should not hang under the elbows or be mirrored metronomes.
  if(mode==='explain'||mode==='show'){
   const show=mode==='show',shift=Math.sin(t*1.67+sign*.71);
   lower=show?1.12+.035*shift:1.23-.07*sign+.035*shift;
   forward=(show?.50:.43)+.07*sign+.074*shift;
   bend=(show?1.14:1.07)+.065*sign+.12*Math.sin(t*2.06+sign*1.08);
   hand=mode;
  }
  if(mode==='think'&&side==='Right'){lower=1.34;forward=.46;bend=1.75;hand='think'}
  if(mode==='jump'){lower=1.06;forward=.38;bend=.45;hand='relax'}
  if(mode==='point'&&side==='Left'){hand='point';lower=1.22;forward=.33;bend=.45}
  if(HAND_ACTIONS.includes(mode)&&(side==='Left'||mode==='lift')){lower=1.16;forward=.34;bend=1.10;hand=mode;if(mode==='lift'){lower=1.02;bend=.78}}
  if(['point','explain','think','show',...HAND_ACTIONS].includes(mode)){lower=1.34+(lower-1.34)*gestureWeight;forward*=gestureWeight;bend=.16+(bend-.16)*gestureWeight}
  sides[side]={lower,forward,bend:clamp(bend,.08,2.2),spread,hand,sign,legPhase:s};
 }
 return {moving,run,gestureWeight,arms:sides,lean:moving?.085*amp:mode==='jump'?.06:0,torsoYaw:moving?Math.sin(p)*.055*amp:0,hipYaw:moving?Math.sin(p)*-.025*amp:0,headYaw:Math.sin(t*1.7)*.024,bob:moving?Math.abs(Math.sin(p))*.025*amp:.004*Math.sin(t*2.2),swingLift:run?.11:.055};
}
export function fingerCurl(hand,digit,joint){
 const extended={open:[.025,.035,.02],fist:[.86,1.34,.86],grip:[.64,1.04,.68],lift:[.08,.13,.08],flip:[.08,.13,.08]};
 const closed=[.78,1.15,.75],straight=[.025,.035,.02],i=joint-1;
 if(/^number[1-5]$/.test(hand)){const count=Number(hand.at(-1));const extendedDigits=['Index','Middle','Ring','Pinky','Thumb'].slice(0,count);return digit==='Thumb'?(count===5?.08:.42)*[1,.85,.65][i]:(extendedDigits.includes(digit)?straight:closed)[i]}
 if(hand==='ok'||hand==='pinch'){if(digit==='Thumb')return [ .46,.53,.36][i];if(digit==='Index')return (hand==='ok'?[.52,.78,.47]:[.32,.65,.48])[i];return (hand==='ok'?straight:[.30,.52,.32])[i]}
 if(extended[hand])return digit==='Thumb'?(hand==='fist'?.52:hand==='grip'?.42:.08)*[1,.85,.65][i]:extended[hand][i];
 const profiles={relax:[.16,.25,.16],run:[.48,.76,.55],wave:[.065,.09,.06],explain:[.13,.20,.12],show:[.12,.19,.10],think:[.38,.58,.40],point:[.43,.68,.46]};
 if(digit==='Thumb')return (hand==='run'?.28:hand==='point'?.23:.10)*[1,.85,.65][joint-1];
 if(hand==='point'&&digit==='Index')return [.03,.035,.025][joint-1];
 const amount=(profiles[hand]??profiles.relax)[joint-1],scale=digit==='Pinky'?1.08:digit==='Ring'?1.04:1;
 return amount*scale;
}

export const HAND_DIGITS=Object.freeze(['Thumb','Index','Middle','Ring','Pinky']);
export function customFingerCurl(style,digit,joint,weights){
 const v=weights?.[HAND_DIGITS.indexOf(digit)];
 return Number.isFinite(v)?fingerCurl('open',digit,joint)+(fingerCurl('fist',digit,joint)-fingerCurl('open',digit,joint))*clamp(v,0,1):fingerCurl(style,digit,joint);
}
// Project a point outside a spherical collision proxy, with a deterministic fallback.
export function sphereCorrection(point,center,radius,fallback=[0,0,1]){
 const delta=point.map((v,i)=>v-center[i]),d=Math.hypot(...delta);
 if(d>=radius)return point.slice();
 const axis=d>1e-8?delta.map(v=>v/d):fallback.map(v=>v/(Math.hypot(...fallback)||1));
 return center.map((v,i)=>v+axis[i]*radius);
}

 // A hand channel consists of five anatomical curl weights and a layer weight.
 export function handChannel(style,weight=1,digits=null){
  return [...HAND_DIGITS.map((digit,i)=>digits?.[i]??clamp((fingerCurl(style,digit,2)-fingerCurl('open',digit,2))/Math.max(.001,fingerCurl('fist',digit,2)-fingerCurl('open',digit,2)),0,1)),clamp(weight,0,1)];
 }
 // Closest point on a capsule axis; used for bounded, allocation-light proxy contacts.
 export function capsuleCorrection(point,a,b,radius,fallback=[0,0,1]){
  const ab=b.map((v,i)=>v-a[i]),len=ab.reduce((sum,v)=>sum+v*v,0);
  const u=len>1e-12?clamp(ab.reduce((sum,v,i)=>sum+v*(point[i]-a[i]),0)/len,0,1):0;
  return sphereCorrection(point,a.map((v,i)=>v+u*ab[i]),radius,fallback);
 }
 export function gazeWeight(mode,t,speech=0){
  const base=mode==='point'||mode==='pinch'?.82:mode==='lift'||mode==='show'?.58:mode==='think'?.28:.13;
  return clamp(base+.10*Math.sin(t*1.2)-.08*speech,0,1);
 }

// Only speech-accented, stationary takes use these extra offsets. Smooth
// over the narration gates (often only 10 ms across), not rendered frames.
export function speakerBeat(keys,t,duration,strength){
 const calm=smooth(t/.72)*smooth((duration-t)/.8)*strength;
 const pulse=(dt)=>smooth((dt+.34)/.42)*smooth((.63-dt)/.55);
 let onset=0,settle=0;
 for(let i=1;i<keys.length;i++){
  const rise=keys[i].value-keys[i-1].value;
  if(rise<=0)continue;
  const dt=t-keys[i].time;
  onset=Math.max(onset,rise*pulse(dt));
  settle=Math.max(settle,rise*pulse(dt-.18));
 }
 // Shift over one planted foot, follow through at the shoulders, nod last.
 return {load:calm*(.72*Math.sin(t*1.23-.74)+.28*onset),
  stroke:calm*onset,nod:calm*settle};
}
